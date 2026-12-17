import { z } from 'zod';
import { GUESTS_MAX, LIMITS } from '../shared/rules.js';
import { Honeypot, Language, OptionalEmail, Phone, PersonName, optionalText } from '../shared/schemas.js';

/** How many guests one booking is for */
const Guests = z.coerce
  .number({ error: 'Please write a whole number' })
  .int('Please write a whole number')
  .min(1, 'Please write at least 1')
  .max(GUESTS_MAX, `For more than ${GUESTS_MAX} guests, please call us`);

/**
 * A booking's life:
 *   pending           the guest asked for places at a free event, staff have not called yet
 *   awaiting_payment  a paid event: the places are held while the guest pays the deposit
 *                     (rules.ts PAY_WITHIN_HOURS); after that they go back to the event
 *   payment_sent      the guest sent the transaction number: staff check it reached the account
 *   confirmed         staff called, or found the payment, and the places are theirs
 *   attended          they came
 *   cancelled         they called it off, or staff did, or the deposit never came; the places go back
 *
 * Every status except `cancelled` holds the places (an unpaid booking only until its time runs out).
 */
export const BookingStatus = z.enum(['pending', 'awaiting_payment', 'payment_sent', 'confirmed', 'attended', 'cancelled']);
export type BookingStatus = z.infer<typeof BookingStatus>;

/** Body of POST /api/v1/events/:id/bookings: reserving places at an event */
export const CreateBooking = z.object({
  name: PersonName(LIMITS.name),
  phone: Phone,
  email: OptionalEmail,
  guests: Guests,
  message: optionalText(LIMITS.bookingMessage),
  language: Language,
  website: Honeypot,
});
export type CreateBooking = z.infer<typeof CreateBooking>;

export const UpdateBookingStatus = z.object({ status: BookingStatus });

/** Body of PUT /api/v1/events/admin/bookings/:id: staff correcting a booking after a phone call */
export const UpdateBooking = z.object({
  name: PersonName(LIMITS.name),
  phone: Phone,
  email: OptionalEmail,
  guests: Guests,
  message: optionalText(LIMITS.bookingMessage),
});
export type UpdateBooking = z.infer<typeof UpdateBooking>;

export type Booking = {
  id: number;
  eventId: number;
  /** short code the guest can quote, e.g. BG-7K3Q */
  reference: string;
  /** filled in when the staff page lists bookings across events */
  eventDate?: string;
  eventName?: string;
  name: string;
  phone: string;
  email: string | null;
  guests: number;
  message: string | null;
  language: string;
  status: BookingStatus;
  /** the deposit asked for, in birr; null for a free event */
  amountDue: number | null;
  /** until when the places are held without the deposit */
  payBy: string | null;
  /** what the guest reported paying with, and the transaction number */
  paymentMethod: 'cbe' | 'telebirr' | null;
  paymentRef: string | null;
  paymentSentAt: string | null;
  /** staff's words when the payment was not found, or why the booking was released */
  paymentNote: string | null;
  /** a photo or PDF of the receipt was sent */
  hasReceipt: boolean;
  createdAt: string;
};
