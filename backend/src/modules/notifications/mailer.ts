import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import type { Env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** a label for the logs and the outbox file name, e.g. "booking-received" */
  kind: string;
};

/** Anything that can deliver an email. */
export type Mailer = { send(email: Email): Promise<void> };

/** Sends through the mail server in the settings. */
export function smtpMailer(env: Env): Mailer {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    // give up on a silent line sooner, so the next try can begin
    connectionTimeout: 20_000,
  });
  return {
    async send(email) {
      await transport.sendMail({
        from: env.MAIL_FROM,
        replyTo: env.MAIL_REPLY_TO || undefined,
        to: email.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });
      logger.info('mail: sent', { kind: email.kind, to: email.to });
    },
  };
}

/** The line was the trouble, or the mail server asked to come back later: worth another try */
function passing(err: unknown): boolean {
  const { code, responseCode } = (err ?? {}) as { code?: string; responseCode?: number };
  if (responseCode !== undefined) return responseCode >= 400 && responseCode < 500;
  return ['ETIMEDOUT', 'ECONNECTION', 'ECONNRESET', 'ECONNREFUSED', 'ESOCKET', 'EDNS', 'ENOTFOUND', 'EAI_AGAIN'].includes(code ?? '');
}

/**
 * Tries an email again when the connection to the mail server failed, so a guest's
 * confirmation is not lost to a bad moment: after 15 seconds, a minute and five
 * minutes. A refusal (a wrong address, a wrong password) is not repeated.
 */
export function withRetries(mailer: Mailer, waits: number[] = [15_000, 60_000, 300_000]): Mailer {
  return {
    async send(email) {
      for (let tries = 0; ; tries += 1) {
        try {
          return await mailer.send(email);
        } catch (err) {
          const wait = waits[tries];
          if (wait === undefined || !passing(err)) throw err;
          logger.warn('mail: trying again soon', { kind: email.kind, tries: tries + 1, error: String(err) });
          await new Promise((resolve) => setTimeout(resolve, wait).unref());
        }
      }
    },
  };
}

/**
 * While there is no mail server, every email is saved as an .html file so it can
 * be opened in a browser and checked, instead of going nowhere.
 */
export function outboxMailer(folder: string): Mailer {
  return {
    async send(email) {
      mkdirSync(folder, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const file = join(folder, `${stamp}-${email.kind}.html`);
      writeFileSync(file, email.html, 'utf-8');
      logger.info(`mail: saved to the outbox instead of sending (no SMTP_HOST)`, { to: email.to, subject: email.subject, file });
    },
  };
}

/** Keeps emails in memory: used by the tests to see what would have been sent. */
export function memoryMailer(): Mailer & { sent: Email[] } {
  const sent: Email[] = [];
  return {
    sent,
    async send(email) {
      sent.push(email);
    },
  };
}

export function mailerFor(env: Env): Mailer {
  logger.info(env.SMTP_HOST ? `mail: sending through ${env.SMTP_HOST} as ${env.MAIL_FROM}` : 'mail: no SMTP_HOST, so emails are saved to the outbox');
  return env.SMTP_HOST ? withRetries(smtpMailer(env)) : outboxMailer(env.MAIL_OUTBOX);
}
