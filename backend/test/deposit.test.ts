import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import type { Database } from '../src/db/database.js';
import { memoryMailer } from '../src/modules/notifications/mailer.js';
import { openTestDatabase } from './helpers/database.js';

process.env.NODE_ENV = 'test'; // keeps the logger quiet

const OWNER_EMAIL = 'owner@bushaashegaruwa.test';
const OWNER_PASSWORD = 'a-test-password-only';
const inTwoWeeks = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
// test accounts only: not anyone's real account
const TEST_CBE = { name: 'Bushaashe Garuwa (test)', number: '1000 1234 56789' };
const TEST_TELEBIRR = { name: 'Bushaashe Garuwa (test)', number: '0911 000 111' };

let base = '';
let token = '';
let db: Database;
const outbox = memoryMailer();
let close: () => Promise<void>;

before(async () => {
  const env = loadEnv({ NODE_ENV: 'test', ADMIN_EMAIL: OWNER_EMAIL, ADMIN_PASSWORD: OWNER_PASSWORD, FORM_RATE_LIMIT: '200', STAFF_EMAIL: 'staff@bushaashegaruwa.test' });
  db = await openTestDatabase();
  const app = createApp(env, db, { mailer: outbox });
  await app.prepare();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const signIn = await fetch(base + '/v1/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD }),
  });
  token = ((await signIn.json()) as { data: { token: string } }).data.token;
  close = async () => {
    server.close();
    await db.close();
  };
});
after(() => close());

const read = (res: Response): Promise<any> => res.json();
const staff = (path: string, init: RequestInit = {}) =>
  fetch(base + path, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } });
const post = (path: string, body: unknown) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
/** waits for the emails sent in the background */
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const paidEvening = {
  date: inTwoWeeks,
  time: '17:00 – 21:00',
  category: 'food',
  availability: 'open',
  featured: false,
  published: true,
  bookable: true,
  capacity: 10,
  price: 500,
  translations: { en: { name: 'Paid Cultural Food Evening' } },
};

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a10000000049454e44ae426082', 'hex');

describe('a deposit for paid events', () => {
  let eventId = 0;
  const guest = { name: 'Abebe Kebede', phone: '0912 345 678', email: 'abebe@example.test', guests: 3, language: 'en' };
  let reference = '';
  let bookingId = 0;

  before(async () => {
    eventId = (await read(await staff('/v1/events/admin', { method: 'POST', body: JSON.stringify(paidEvening) }))).data.id;
  });

  it('keeps the price on the event, and refuses a price that is not a whole number of birr', async () => {
    const event = (await read(await fetch(base + '/v1/events'))).data.items.find((e: any) => e.id === eventId);
    assert.equal(event.price, 500);
    const bad = await staff('/v1/events/admin', { method: 'POST', body: JSON.stringify({ ...paidEvening, price: 12.5 }) });
    assert.equal(bad.status, 400);
    assert.equal((await read(bad)).error.details[0].field, 'price');
  });

  it('asks for no deposit while no account to pay into is written in', async () => {
    const res = await post(`/v1/events/${eventId}/bookings`, { ...guest, phone: '0933 000 001', name: 'Before Accounts' });
    const body = await read(res);
    assert.equal(res.status, 201);
    assert.equal(body.data.booking.status, 'pending');
    assert.equal(body.data.booking.payment, null);
  });

  it('lets an owner write in the CBE account and the telebirr number, each complete or empty', async () => {
    const half = await staff('/v1/settings/admin/payment', { method: 'PUT', body: JSON.stringify({ cbe: { name: 'Only a name', number: '' }, telebirr: { name: '', number: '' } }) });
    assert.equal(half.status, 400);
    assert.equal((await read(half)).error.details[0].field, 'cbe.number');

    const letters = await staff('/v1/settings/admin/payment', { method: 'PUT', body: JSON.stringify({ cbe: { name: 'X Y', number: 'abc' }, telebirr: { name: '', number: '' } }) });
    assert.equal(letters.status, 400);

    const saved = await read(await staff('/v1/settings/admin/payment', { method: 'PUT', body: JSON.stringify({ cbe: TEST_CBE, telebirr: TEST_TELEBIRR }) }));
    assert.equal(saved.data.cbe.number, '1000123456789', 'kept without spaces');
    assert.equal(saved.data.telebirr.number, '+251911000111', 'kept in one form');
    assert.equal((await fetch(base + '/v1/settings/admin/payment')).status, 401, 'not for the public');
  });

  it('holds the places, asks for 30% of the price and emails where to pay', async () => {
    outbox.sent.length = 0;
    const res = await post(`/v1/events/${eventId}/bookings`, guest);
    const body = await read(res);
    assert.equal(res.status, 201);
    reference = body.data.reference;
    const { booking } = body.data;
    assert.equal(booking.status, 'awaiting_payment');
    assert.equal(booking.payment.amount, 450, '30% of 3 × 500 birr');
    assert.equal(booking.payment.percent, 30);
    assert.equal(booking.payment.accounts.cbe.number, '1000123456789');
    const hours = (Date.parse(booking.payment.payBy) - Date.now()) / 3_600_000;
    assert.ok(hours > 47.9 && hours <= 48, 'held for 48 hours');
    assert.equal(body.data.placesLeft, 10 - 3 - 3, 'the places are held meanwhile');

    await settle();
    const email = outbox.sent.find((m) => m.kind === 'booking-received');
    assert.ok(email, 'the guest is emailed');
    assert.match(email.text, /450 birr/);
    assert.match(email.text, /1000123456789/);
    assert.match(email.text, new RegExp(`/booking\\?ref=${reference}`));
    assert.match(email.text, /2 days before/);
    const alert = outbox.sent.find((m) => m.kind === 'staff-new-booking');
    assert.match(alert!.subject, /Waiting for 450 birr Deposit/);
  });

  it('shows the booking only with its own phone number', async () => {
    const wrong = await post('/v1/events/bookings/find', { reference, phone: '0999 999 999' });
    assert.equal(wrong.status, 404);
    const unknown = await post('/v1/events/bookings/find', { reference: 'BG-2222', phone: guest.phone });
    assert.equal(unknown.status, 404);
    const right = await read(await post('/v1/events/bookings/find', { reference: reference.toLowerCase(), phone: '+251912345678' }));
    assert.equal(right.data.status, 'awaiting_payment');
    assert.equal(right.data.payment.amount, 450);
    assert.equal(right.data.event.translations.en.name, 'Paid Cultural Food Evening');
  });

  it('takes the transaction number, then the receipt, and alerts staff', async () => {
    const bad = await post('/v1/events/bookings/payment', { reference, phone: guest.phone, method: 'cbe', transactionRef: 'FT 12' });
    assert.equal(bad.status, 400);
    assert.equal((await read(bad)).error.details[0].field, 'transactionRef');

    outbox.sent.length = 0;
    const res = await post('/v1/events/bookings/payment', { reference, phone: guest.phone, method: 'cbe', transactionRef: 'ft24351-abc12', withReceipt: true });
    const body = await read(res);
    assert.equal(res.status, 200);
    assert.equal(body.data.guest.status, 'payment_sent');
    assert.equal(body.data.guest.payment.transactionRef, 'FT24351ABC12', 'kept in capitals, without dashes');
    const key = body.data.receiptKey;
    assert.ok(key);

    const notAnImage = await fetch(`${base}/v1/events/bookings/receipt?key=${key}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: Buffer.from('<html>not a picture</html>') });
    assert.equal(notAnImage.status, 415);
    const ok = await fetch(`${base}/v1/events/bookings/receipt?key=${key}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: PNG });
    assert.equal(ok.status, 201);
    const again = await fetch(`${base}/v1/events/bookings/receipt?key=${key}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: PNG });
    assert.equal(again.status, 404, 'the key works once');

    await settle();
    const alert = outbox.sent.find((m) => m.kind === 'staff-payment-sent');
    assert.match(alert!.subject, /Payment to Check — 450 birr/);
    assert.match(alert!.text, /FT24351ABC12/);

    const list = await read(await staff(`/v1/events/admin/bookings?status=payment_sent`));
    const row = list.data.items.find((b: any) => b.reference === reference);
    bookingId = row.id;
    assert.equal(row.hasReceipt, true);
    assert.equal(row.paymentMethod, 'cbe');
    const receipt = await staff(`/v1/events/admin/bookings/${bookingId}/receipt`);
    assert.equal(receipt.status, 200);
    assert.equal(receipt.headers.get('content-type'), 'image/png');
    assert.equal((await fetch(`${base}/v1/events/admin/bookings/${bookingId}/receipt`)).status, 401);

    const summary = await read(await staff('/v1/admin/summary'));
    assert.equal(summary.data.bookings.paymentsToCheck, 1);
  });

  it('refuses one transaction number for two bookings', async () => {
    const other = await read(await post(`/v1/events/${eventId}/bookings`, { ...guest, name: 'Second Guest', phone: '0911 222 333', guests: 1 }));
    const res = await post('/v1/events/bookings/payment', { reference: other.data.reference, phone: '0911222333', method: 'telebirr', transactionRef: 'FT24351ABC12' });
    assert.equal(res.status, 409);
    assert.equal((await read(res)).error.code, 'transaction_used');
  });

  it('tells the guest when staff did not find the payment, and confirms once they do', async () => {
    outbox.sent.length = 0;
    const noNote = await staff(`/v1/events/admin/bookings/${bookingId}/payment`, { method: 'POST', body: JSON.stringify({ decision: 'reject', note: ' ' }) });
    assert.equal(noNote.status, 400);
    const rejected = await read(
      await staff(`/v1/events/admin/bookings/${bookingId}/payment`, { method: 'POST', body: JSON.stringify({ decision: 'reject', note: 'No payment with this number reached our account.' }) }),
    );
    assert.equal(rejected.data.status, 'awaiting_payment');
    assert.equal(rejected.data.paymentRef, null);
    assert.equal(rejected.data.hasReceipt, false);
    await settle();
    const notFound = outbox.sent.find((m) => m.kind === 'payment-not-found');
    assert.match(notFound!.text, /No payment with this number reached our account/);

    await post('/v1/events/bookings/payment', { reference, phone: guest.phone, method: 'telebirr', transactionRef: 'CHK7Q2X9LM' });
    outbox.sent.length = 0;
    const accepted = await read(await staff(`/v1/events/admin/bookings/${bookingId}/payment`, { method: 'POST', body: JSON.stringify({ decision: 'accept' }) }));
    assert.equal(accepted.data.status, 'confirmed');
    await settle();
    const confirmed = outbox.sent.find((m) => m.kind === 'booking-confirmed');
    assert.match(confirmed!.text, /Deposit paid: 450 birr/);
    assert.match(confirmed!.text, /To pay when you arrive: 1,050 birr/);

    const late = await post('/v1/events/bookings/payment', { reference, phone: guest.phone, method: 'cbe', transactionRef: 'FT99999ZZZ1' });
    assert.equal((await read(late)).error.code, 'already_confirmed');
  });

  it('gives the places back when the deposit is not paid in time', async () => {
    const res = await read(await post(`/v1/events/${eventId}/bookings`, { ...guest, name: 'Late Payer', phone: '0944 555 666', guests: 2 }));
    const before = res.data.placesLeft;
    await db.query(`UPDATE event_bookings SET pay_by = now() - interval '1 minute' WHERE reference = $1`, [res.data.reference]);

    const event = (await read(await fetch(base + '/v1/events'))).data.items.find((e: any) => e.id === eventId);
    assert.equal(event.placesLeft, before + 2);

    const pay = await post('/v1/events/bookings/payment', { reference: res.data.reference, phone: '0944555666', method: 'cbe', transactionRef: 'FT11111AAA1' });
    assert.equal((await read(pay)).error.code, 'booking_cancelled');
    const row = (await read(await staff(`/v1/events/admin/bookings?q=${res.data.reference}`))).data.items[0];
    assert.equal(row.status, 'cancelled');
    assert.match(row.paymentNote, /not paid in time/);
  });

  it('lets only an owner change where the money goes', async () => {
    const add = await read(await staff('/v1/admin/staff', { method: 'POST', body: JSON.stringify({ email: 'helper@bushaashegaruwa.test', name: 'Helper', role: 'staff' }) }));
    const signIn = await read(await post('/v1/admin/login', { email: 'helper@bushaashegaruwa.test', password: add.data.temporaryPassword }));
    const helper = signIn.data.token;
    const headers = { authorization: `Bearer ${helper}`, 'content-type': 'application/json' };
    assert.equal((await fetch(base + '/v1/settings/admin/payment', { headers })).status, 200, 'staff can read it');
    const change = await fetch(base + '/v1/settings/admin/payment', { method: 'PUT', headers, body: JSON.stringify({ cbe: TEST_CBE, telebirr: { name: '', number: '' } }) });
    assert.equal(change.status, 403);
  });
});
