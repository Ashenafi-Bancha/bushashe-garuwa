import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { withRetries, type Email, type Mailer } from '../src/modules/notifications/mailer.js';

const email: Email = { to: 'guest@example.com', subject: 's', html: '', text: '', kind: 'test' };

/** Fails with each of these in turn, then delivers */
const failing = (...errors: object[]): Mailer & { tries: number } => ({
  tries: 0,
  async send() {
    const error = errors[this.tries];
    this.tries += 1;
    if (error) throw Object.assign(new Error('mail'), error);
  },
});

describe('sending an email again', () => {
  // the waiting time does not keep the server open, so the test does while it runs
  const run = async (work: () => Promise<void>) => {
    const open = setInterval(() => undefined, 1000);
    try {
      await work();
    } finally {
      clearInterval(open);
    }
  };

  it('tries again after a lost connection', () =>
    run(async () => {
      const mailer = failing({ code: 'ETIMEDOUT' }, { responseCode: 451 });
      await withRetries(mailer, [1, 1, 1]).send(email);
      assert.equal(mailer.tries, 3);
    }));

  it('gives up after the last try', () =>
    run(async () => {
      const lost = { code: 'ETIMEDOUT' };
      const mailer = failing(lost, lost, lost, lost);
      await assert.rejects(withRetries(mailer, [1, 1]).send(email));
      assert.equal(mailer.tries, 3);
    }));

  it('does not repeat an address the mail server refused', () =>
    run(async () => {
      const mailer = failing({ code: 'EENVELOPE', responseCode: 550 });
      await assert.rejects(withRetries(mailer, [1, 1]).send(email));
      assert.equal(mailer.tries, 1);
    }));
});
