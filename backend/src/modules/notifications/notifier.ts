import type { Env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import type { ContactMessage } from '../contact/contact.schema.js';
import type { Booking } from '../events/booking.schema.js';
import type { EventRecord } from '../events/event.schema.js';
import type { PaymentAccounts } from '../payments/payment.schema.js';
import { DEPOSIT_PERCENT, REFUND_DAYS_BEFORE } from '../shared/rules.js';
import type { VisitRequest } from '../visits/visit.schema.js';
import type { Email, Mailer } from './mailer.js';
import {
  type BookingFacts,
  bookingConfirmed,
  bookingReceived,
  contactReceived,
  langOf,
  paymentNotFound,
  staffNewBooking,
  staffNewMessage,
  staffNewVisit,
  staffPaymentSent,
  visitReceived,
} from './templates/messages.js';

/**
 * Decides who is told what, and when. Sending happens in the background: a slow
 * or broken mail server never holds up, or undoes, a booking or a message.
 */
export function notifier(mailer: Mailer, env: Env) {
  function deliver(email: Email) {
    void mailer.send(email).catch((error: unknown) => {
      logger.error('mail: could not send', { kind: email.kind, to: email.to, error: String(error) });
    });
  }

  // everyone in STAFF_EMAIL (several addresses separated by commas), each sent their own copy
  const staffAddresses = env.STAFF_EMAIL.split(/[,;]/)
    .map((address) => address.trim())
    .filter(Boolean);
  const toStaff = (email: Omit<Email, 'to'>) => {
    for (const to of staffAddresses) deliver({ ...email, to });
  };

  const bookingFacts = (booking: Booking, event: EventRecord): BookingFacts => {
    const lang = langOf(booking.language);
    return {
      reference: booking.reference,
      name: booking.name,
      phone: booking.phone,
      guests: booking.guests,
      eventName: event.translations[lang]?.name || event.translations.en.name,
      eventDate: event.date,
      eventTime: event.time,
      partner: event.partner,
      lang,
    };
  };

  /** The deposit still to pay, with where to send it */
  const depositOf = (booking: Booking, accounts: PaymentAccounts | null) =>
    booking.amountDue !== null && accounts
      ? { amount: booking.amountDue, percent: DEPOSIT_PERCENT, payBy: booking.payBy, accounts, refundDaysBefore: REFUND_DAYS_BEFORE }
      : null;

  return {
    /**
     * A guest reserved places: they get their booking number (and, for a paid
     * event, what to pay, where and by when), staff get the details
     */
    bookingReceived(booking: Booking, event: EventRecord, placesLeft: number | null, accounts: PaymentAccounts | null = null) {
      const facts = { ...bookingFacts(booking, event), deposit: depositOf(booking, accounts) };
      if (booking.email) deliver({ ...bookingReceived(facts, env.SITE_URL), to: booking.email, kind: 'booking-received' });
      toStaff({
        ...staffNewBooking({ ...facts, lang: 'en', eventName: event.translations.en.name, email: booking.email, message: booking.message, placesLeft }, env.SITE_URL),
        kind: 'staff-new-booking',
      });
    },

    /** Staff confirmed a booking: the guest hears it, with directions (and the deposit they paid) */
    bookingConfirmed(booking: Booking, event: EventRecord, pricePerGuest: number | null = null) {
      if (!booking.email) return;
      const paid = booking.amountDue !== null ? { pricePerGuest, amount: booking.amountDue } : null;
      deliver({ ...bookingConfirmed({ ...bookingFacts(booking, event), paid }, env.SITE_URL), to: booking.email, kind: 'booking-confirmed' });
    },

    /** The guest says they paid: staff are asked to check the account */
    paymentSent(booking: Booking, event: EventRecord) {
      toStaff({
        ...staffPaymentSent(
          {
            ...bookingFacts(booking, event),
            lang: 'en',
            eventName: event.translations.en.name,
            email: booking.email,
            amount: booking.amountDue ?? 0,
            method: booking.paymentMethod,
            transactionRef: booking.paymentRef,
          },
          env.SITE_URL,
        ),
        kind: 'staff-payment-sent',
      });
    },

    /** Staff did not find the payment: the guest is told what they found, and until when the places are held */
    paymentNotFound(booking: Booking, event: EventRecord, accounts: PaymentAccounts) {
      if (!booking.email) return;
      const facts = { ...bookingFacts(booking, event), deposit: depositOf(booking, accounts), note: booking.paymentNote ?? '' };
      deliver({ ...paymentNotFound(facts, env.SITE_URL), to: booking.email, kind: 'payment-not-found' });
    },

    visitReceived(visit: VisitRequest) {
      const facts = { name: visit.name, date: visit.date, visitors: visit.visitors, experiences: visit.experiences, lang: langOf(visit.language) };
      if (visit.email) deliver({ ...visitReceived(facts, env.SITE_URL), to: visit.email, kind: 'visit-received' });
      toStaff({ ...staffNewVisit({ ...facts, phone: visit.phone, email: visit.email, message: visit.message }, env.SITE_URL), kind: 'staff-new-visit' });
    },

    messageReceived(message: ContactMessage) {
      const facts = { name: message.name, message: message.message, lang: langOf(message.language) };
      deliver({ ...contactReceived(facts, env.SITE_URL), to: message.email, kind: 'message-received' });
      toStaff({ ...staffNewMessage({ ...facts, email: message.email, phone: message.phone }, env.SITE_URL), kind: 'staff-new-message' });
    },
  };
}

export type Notifier = ReturnType<typeof notifier>;
