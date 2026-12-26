import express, { Router } from 'express';
import { z } from 'zod';
import type { Guards } from '../../http/guards.js';
import { PaginationQuery, SearchQuery } from '../../http/pagination.js';
import { sendData } from '../../http/respond.js';
import { validateBody, validateQuery } from '../../http/validate.js';
import { CheckPayment, FindBooking, RECEIPT_MAX_BYTES, RECEIPT_TYPES, ReceiptQuery, ReportPayment } from '../payments/payment.schema.js';
import { parseId } from '../shared/params.js';
import { BookingStatus, CreateBooking, UpdateBooking, UpdateBookingStatus } from './booking.schema.js';
import type { BookingService } from './booking.service.js';
import { CreateEvent, SaveEvent } from './event.schema.js';
import type { EventService } from './event.service.js';

/**
 * GET    /events          public: published events that are still to come
 * GET    /events/admin    staff: every event, including drafts and past ones
 * POST   /events/admin    staff: add an event
 * PUT    /events/admin/:id    staff: change an event
 * DELETE /events/admin/:id    staff: remove an event
 *
 * POST   /events/:id/bookings         public: reserve places at an event (answers with its reference)
 * GET    /events/admin/bookings       staff: every booking (?eventId, ?page)
 * PATCH  /events/admin/bookings/:id/status   staff: change a booking's status
 *
 * Paying a deposit (paid events):
 * POST   /events/bookings/find        public: a guest's booking, by its number and their phone
 * POST   /events/bookings/payment     public: the guest paid; the method and the transaction number
 * POST   /events/bookings/receipt?key public: the photo or PDF of the receipt; the body is the file
 * GET    /events/admin/bookings/:id/receipt   staff: that receipt
 * POST   /events/admin/bookings/:id/payment   staff: the payment is in the account (accept), or not (reject, with a note)
 */
const BookingListQuery = PaginationQuery.extend({
  eventId: z.coerce.number().int().min(1).optional(),
  status: BookingStatus.optional(),
  q: SearchQuery,
});

export function eventRoutes(service: EventService, bookings: BookingService, guards: Guards) {
  const router = Router();

  // bookings are listed before /admin/:id so "bookings" is not read as an id
  router.get('/admin/bookings', ...guards.admin, validateQuery(BookingListQuery), async (_req, res) => {
    const { eventId, status, q, ...pagination } = res.locals.query as z.infer<typeof BookingListQuery>;
    sendData(res, await bookings.list(pagination, { eventId, status, search: q }));
  });

  router.patch('/admin/bookings/:id/status', ...guards.admin, validateBody(UpdateBookingStatus), async (req, res) => {
    sendData(res, await bookings.setStatus(parseId(req.params.id), req.body.status));
  });

  router.get('/admin/bookings/:id/receipt', ...guards.admin, async (req, res) => {
    const file = await bookings.receipt(parseId(req.params.id));
    res.setHeader('Cache-Control', 'private, no-store');
    // shown in the staff area, never run as a page
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    res.type(file.mime).send(file.bytes);
  });

  router.post('/admin/bookings/:id/payment', ...guards.admin, validateBody(CheckPayment), async (req, res) => {
    sendData(res, await bookings.checkPayment(parseId(req.params.id), req.body));
  });

  router.post('/bookings/find', ...guards.lookup, validateBody(FindBooking), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    sendData(res, await bookings.findForGuest(req.body.reference, req.body.phone));
  });

  router.post('/bookings/payment', ...guards.lookup, validateBody(ReportPayment), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    sendData(res, await bookings.reportPayment(req.body));
  });

  router.post(
    '/bookings/receipt',
    ...guards.lookup,
    express.raw({ type: Object.keys(RECEIPT_TYPES), limit: RECEIPT_MAX_BYTES + 1024 }),
    validateQuery(ReceiptQuery),
    async (req, res) => {
      const { key } = res.locals.query as { key: string };
      sendData(res, await bookings.saveReceipt(key, (req.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase(), req.body), 201);
    },
  );

  router.put('/admin/bookings/:id', ...guards.admin, validateBody(UpdateBooking), async (req, res) => {
    sendData(res, await bookings.update(parseId(req.params.id), req.body));
  });

  router.delete('/admin/bookings/:id', ...guards.admin, async (req, res) => {
    await bookings.remove(parseId(req.params.id));
    sendData(res, { removed: true });
  });

  router.post('/:id/bookings', ...guards.form, validateBody(CreateBooking), async (req, res) => {
    const eventId = parseId(req.params.id);
    const result = await bookings.book(eventId, req.body);
    // the reference is what the guest quotes when they call us; `booking` says what to pay, for a paid event
    sendData(
      res,
      {
        id: result?.booking.id ?? null,
        reference: result?.booking.reference ?? null,
        received: true,
        placesLeft: await bookings.placesLeftFor(eventId),
        booking: result?.guest ?? null,
      },
      201,
    );
  });

  router.get('/', async (_req, res) => {
    // short: the places left change as people book
    res.setHeader('Cache-Control', 'public, max-age=15');
    // a paid event says what part of its price is paid when booking
    const [items, percent] = await Promise.all([service.published(), bookings.depositPercent()]);
    sendData(res, { items: items.map((event) => ({ ...event, depositPercent: event.price !== null ? percent : null })) });
  });

  router.get('/admin', ...guards.admin, async (_req, res) => {
    sendData(res, { items: await service.all() });
  });

  router.post('/admin', ...guards.admin, validateBody(CreateEvent), async (req, res) => {
    sendData(res, await service.create(req.body), 201);
  });

  router.put('/admin/:id', ...guards.admin, validateBody(SaveEvent), async (req, res) => {
    sendData(res, await service.update(parseId(req.params.id), req.body));
  });

  router.delete('/admin/:id', ...guards.admin, async (req, res) => {
    await service.remove(parseId(req.params.id));
    sendData(res, { removed: true });
  });

  return router;
}
