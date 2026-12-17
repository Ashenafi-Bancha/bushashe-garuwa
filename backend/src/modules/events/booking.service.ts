import { randomBytes } from 'node:crypto';
import { isUniqueViolation, todayInEthiopia } from '../../db/sql.js';
import { HttpError } from '../../http/http-error.js';
import type { Pagination } from '../../http/pagination.js';
import { logger } from '../../lib/logger.js';
import type { Notifier } from '../notifications/notifier.js';
import { type PaymentAccounts, RECEIPT_MAX_BYTES, RECEIPT_TYPES, type ReportPayment, canTakePayments } from '../payments/payment.schema.js';
import type { SettingsRepository } from '../payments/settings.repository.js';
import { DEPOSIT_PERCENT, PAY_WITHIN_HOURS, REFUND_DAYS_BEFORE, depositFor } from '../shared/rules.js';
import { type BookingRepository, normalizePhone } from './booking.repository.js';
import type { Booking, BookingStatus, CreateBooking, UpdateBooking } from './booking.schema.js';
import type { EventRepository } from './event.repository.js';
import type { EventRecord } from './event.schema.js';

/** A second request from the same phone within this many hours is the same booking, not a new one */
const REPEAT_WINDOW_HOURS = 24;

/**
 * What a guest is shown about their booking: on the website after booking, and
 * when they look it up with its number and their phone. Never the other guests'
 * details, never the receipt.
 */
export type GuestBooking = {
  reference: string;
  status: BookingStatus;
  name: string;
  guests: number;
  event: { id: number; date: string; time: string | null; translations: EventRecord['translations'] } | null;
  /** null for a free event */
  payment: {
    amount: number;
    percent: number;
    pricePerGuest: number | null;
    payBy: string | null;
    method: Booking['paymentMethod'];
    transactionRef: string | null;
    sentAt: string | null;
    /** staff's words when the payment was not found */
    note: string | null;
    refundDaysBefore: number;
    /** where to pay; only while the deposit is still to be paid or checked */
    accounts: PaymentAccounts | null;
  } | null;
};

/** Rules for reserving a place at an event, and for paying its deposit. */
export function bookingService(bookings: BookingRepository, events: EventRepository, settings: SettingsRepository, notify?: Notifier) {
  /** Places still free, or null when the event has no limit */
  async function placesLeft(event: EventRecord): Promise<number | null> {
    if (event.capacity === null) return null;
    return Math.max(0, event.capacity - (await bookings.guestsForEvent(event.id)));
  }

  /** The event must exist, be open to the public, still be ahead of us, and take bookings */
  async function bookableEvent(eventId: number): Promise<EventRecord> {
    const event = await events.find(eventId);
    if (!event || !event.published) throw HttpError.notFound('That event was not found');
    if (!event.bookable) throw HttpError.badRequest('This event does not take bookings');
    if (event.date < todayInEthiopia()) throw HttpError.badRequest('That event has already passed');
    return event;
  }

  const waitingForMoney = (status: BookingStatus) => status === 'awaiting_payment' || status === 'payment_sent';

  async function guestView(booking: Booking, event?: EventRecord | null): Promise<GuestBooking> {
    const found = event === undefined ? await events.find(booking.eventId) : event;
    const accounts = waitingForMoney(booking.status) ? await settings.paymentAccounts() : null;
    return {
      reference: booking.reference,
      status: booking.status,
      name: booking.name,
      guests: booking.guests,
      event: found ? { id: found.id, date: found.date, time: found.time, translations: found.translations } : null,
      payment:
        booking.amountDue === null
          ? null
          : {
              amount: booking.amountDue,
              percent: DEPOSIT_PERCENT,
              pricePerGuest: found?.price ?? null,
              payBy: booking.payBy,
              method: booking.paymentMethod,
              transactionRef: booking.paymentRef,
              sentAt: booking.paymentSentAt,
              note: booking.paymentNote,
              refundDaysBefore: REFUND_DAYS_BEFORE,
              accounts,
            },
    };
  }

  /** The guest's own booking: the number and the phone must belong together */
  async function guestsBooking(reference: string, phone: string): Promise<Booking> {
    const booking = await bookings.findByReference(reference);
    // the same answer for a wrong number and a wrong phone, so neither can be guessed
    if (!booking || normalizePhone(booking.phone) !== normalizePhone(phone)) {
      throw new HttpError(404, 'booking_not_found', 'No booking with this number and phone was found');
    }
    return booking;
  }

  /** The time to pay has passed: the booking is let go first, so its places are free */
  async function releaseIfLate(booking: Booking): Promise<Booking> {
    if (booking.status === 'awaiting_payment' && booking.payBy && Date.parse(booking.payBy) < Date.now()) {
      await bookings.releaseUnpaid();
      return (await bookings.findById(booking.id)) ?? booking;
    }
    return booking;
  }

  return {
    /**
     * Reserving places.
     * Returns null for spam caught by the hidden field: nothing is saved, but the sender sees success.
     * Asking again from the same phone within a day returns the booking already made, so a
     * double tap or a re-sent form never books the places twice. The check for room and the
     * saving happen together in the database, so the last places cannot be given out twice.
     * A paid event (with somewhere to pay written in) asks for a deposit: the places are held
     * for PAY_WITHIN_HOURS while the guest pays.
     */
    async book(eventId: number, { website, ...input }: CreateBooking): Promise<{ booking: Booking; guest: GuestBooking } | null> {
      const event = await bookableEvent(eventId);

      if (website) {
        logger.warn('bookings: spam submission ignored');
        return null;
      }

      const accounts = await settings.paymentAccounts();
      const takesDeposit = event.price !== null && canTakePayments(accounts);
      const result = await bookings.reserve(eventId, input, {
        repeatWindowHours: REPEAT_WINDOW_HOURS,
        // an event without a limit that staff marked full takes no new bookings
        closed: event.capacity === null && event.availability === 'full',
        deposit: takesDeposit ? (guests) => ({ amount: depositFor(event.price!, guests), hours: PAY_WITHIN_HOURS }) : undefined,
      });

      switch (result.kind) {
        case 'gone':
          throw HttpError.notFound('That event was not found');
        case 'repeat':
          logger.info('bookings: repeat request, returning the booking already made', { id: result.booking.id, eventId });
          return { booking: result.booking, guest: await guestView(result.booking, event) };
        case 'no_room': {
          const left = result.placesLeft;
          if (left === 0) throw new HttpError(409, 'event_full', 'This event is fully booked');
          throw new HttpError(409, 'not_enough_places', `Only ${left} ${left === 1 ? 'place is' : 'places are'} left for this event`, {
            placesLeft: left,
          });
        }
        case 'created': {
          const { booking } = result;
          logger.info('bookings: new booking', { id: booking.id, reference: booking.reference, eventId, guests: booking.guests, deposit: booking.amountDue });
          notify?.bookingReceived(booking, event, await placesLeft(event), booking.amountDue === null ? null : accounts);
          return { booking, guest: await guestView(booking, event) };
        }
      }
    },

    /** The part of the price paid when booking a paid event, or null while there is nowhere to pay */
    async depositPercent(): Promise<number | null> {
      return canTakePayments(await settings.paymentAccounts()) ? DEPOSIT_PERCENT : null;
    },

    /** A guest looking up their booking, to pay or to see where it stands */
    async findForGuest(reference: string, phone: string): Promise<GuestBooking> {
      return guestView(await releaseIfLate(await guestsBooking(reference, phone)));
    },

    /**
     * A guest reports the deposit they paid. Answers with their booking and, when
     * they said a receipt follows, the one-time key to send it with.
     */
    async reportPayment(input: ReportPayment): Promise<{ guest: GuestBooking; receiptKey: string | null }> {
      const booking = await releaseIfLate(await guestsBooking(input.reference, input.phone));
      if (booking.amountDue === null) throw new HttpError(409, 'no_payment_needed', 'This booking has no deposit to pay');
      if (booking.status === 'cancelled') throw new HttpError(409, 'booking_cancelled', 'This booking was cancelled: the time to pay has passed, or it was called off');
      if (!waitingForMoney(booking.status)) throw new HttpError(409, 'already_confirmed', 'This booking is already confirmed');

      const receiptKey = input.withReceipt ? randomBytes(24).toString('base64url') : null;
      let updated: Booking | undefined;
      try {
        updated = await bookings.reportPayment(booking.id, { method: input.method, ref: input.transactionRef, receiptKey });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        throw new HttpError(409, 'transaction_used', 'This transaction number was already sent for another booking', [
          { field: 'transactionRef', message: 'This transaction number was already sent for another booking' },
        ]);
      }
      if (!updated) throw new HttpError(409, 'already_confirmed', 'This booking is no longer waiting for a payment');

      logger.info('bookings: payment reported', { id: updated.id, reference: updated.reference, method: input.method });
      const event = await events.find(updated.eventId);
      if (event) notify?.paymentSent(updated, event);
      return { guest: await guestView(updated, event), receiptKey };
    },

    /** The photo or PDF of the receipt, sent right after the payment report */
    async saveReceipt(receiptKey: string, mime: string, bytes: unknown) {
      const looksRight = RECEIPT_TYPES[mime];
      if (!looksRight || !Buffer.isBuffer(bytes) || bytes.length === 0) {
        throw new HttpError(415, 'unsupported_receipt', 'Send the receipt as a photo (JPEG, PNG, WebP) or a PDF');
      }
      if (bytes.length > RECEIPT_MAX_BYTES) throw new HttpError(413, 'receipt_too_large', 'The receipt is too large: send a smaller photo or PDF (under 900 KB)');
      if (!looksRight(bytes)) throw new HttpError(415, 'unsupported_receipt', 'This file is not the photo or PDF it says it is');
      const booking = await bookings.saveReceipt(receiptKey, { mime, bytes });
      if (!booking) throw new HttpError(404, 'receipt_key_used', 'This receipt link has been used or has run out; send the payment again');
      logger.info('bookings: receipt received', { id: booking.id, reference: booking.reference, mime, size: bytes.length });
      return { received: true as const };
    },

    receipt: async (id: number) => {
      const file = await bookings.receipt(id);
      if (!file) throw HttpError.notFound('No receipt was sent for this booking');
      return file;
    },

    /** Staff checked the account: the deposit is there (the guest is emailed), or it is not (the guest is told why) */
    async checkPayment(id: number, check: { decision: 'accept' } | { decision: 'reject'; note: string }) {
      const before = await bookings.findById(id);
      if (!before) throw HttpError.notFound('Booking not found');
      const updated = check.decision === 'accept' ? await bookings.acceptPayment(id) : await bookings.rejectPayment(id, check.note, PAY_WITHIN_HOURS);
      if (!updated) {
        throw new HttpError(409, 'not_waiting_for_payment', check.decision === 'accept' ? 'This booking is not waiting for a payment' : 'The guest has not sent a payment to check');
      }
      logger.info('bookings: payment checked', { id, reference: updated.reference, decision: check.decision });
      const event = await events.find(updated.eventId);
      if (event) {
        if (check.decision === 'accept') notify?.bookingConfirmed(updated, event, event.price);
        else notify?.paymentNotFound(updated, event, await settings.paymentAccounts());
      }
      return (await bookings.findById(id)) ?? updated;
    },

    async list(pagination: Pagination, filter?: { eventId?: number; status?: BookingStatus; search?: string }) {
      await bookings.releaseUnpaid();
      return bookings.list(pagination, filter);
    },

    async placesLeftFor(eventId: number) {
      const event = await events.find(eventId);
      return event ? placesLeft(event) : null;
    },

    /**
     * Staff move a booking along. Cancelling gives the places back to the event,
     * so the next guest can take them; the booking itself is kept for the record.
     */
    async setStatus(id: number, status: BookingStatus) {
      const before = await bookings.findById(id);
      const updated = await bookings.updateStatus(id, status);
      if (!updated) throw HttpError.notFound('Booking not found');
      logger.info('bookings: status changed', { id, status, reference: updated.reference });

      // the guest hears once, when the booking first becomes confirmed
      if (status === 'confirmed' && before?.status !== 'confirmed') {
        const event = await events.find(updated.eventId);
        if (event) notify?.bookingConfirmed(updated, event, updated.amountDue === null ? null : event.price);
      }
      return (await bookings.findById(id)) ?? updated;
    },

    /** Staff correct a booking; more guests only while the event has room */
    async update(id: number, input: UpdateBooking) {
      const result = await bookings.update(id, input);
      if (result.kind === 'gone') throw HttpError.notFound('Booking not found');
      if (result.kind === 'no_room') {
        const left = result.placesLeft;
        throw new HttpError(409, 'not_enough_places', `This event has room for ${left} ${left === 1 ? 'guest' : 'guests'} in this booking at most`, {
          placesLeft: left,
        });
      }
      logger.info('bookings: edited by staff', { id, reference: result.booking.reference });
      // still waiting for the deposit: it follows the new number of guests
      const { booking } = result;
      if (booking.status === 'awaiting_payment' && booking.amountDue !== null) {
        const event = await events.find(booking.eventId);
        if (event?.price) return (await bookings.setAmountDue(id, depositFor(event.price, booking.guests))) ?? booking;
      }
      return booking;
    },

    async remove(id: number) {
      if (!(await bookings.remove(id))) throw HttpError.notFound('Booking not found');
      logger.info('bookings: deleted by staff', { id });
    },

    findByReference: (reference: string) => bookings.findByReference(reference.trim().toUpperCase()),

    async stats() {
      await bookings.releaseUnpaid();
      return bookings.stats();
    },
  };
}
export type BookingService = ReturnType<typeof bookingService>;
