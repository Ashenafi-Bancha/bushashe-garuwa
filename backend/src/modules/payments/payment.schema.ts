import { z } from 'zod';
import { LIMITS, checkAccountNumber, checkTransactionRef, clean, englishProblem, transactionRef } from '../shared/rules.js';
import { OptionalPhone, Phone, optionalLine } from '../shared/schemas.js';

/** The ways a guest may pay a deposit */
export const PaymentMethod = z.enum(['cbe', 'telebirr']);
export type PaymentMethod = z.infer<typeof PaymentMethod>;

/** Where guests send a deposit: shown to them after they book a paid event */
export type PaymentAccounts = {
  /** the Commercial Bank of Ethiopia account */
  cbe: { name: string; number: string } | null;
  /** the telebirr number, and the name telebirr shows for it */
  telebirr: { name: string; number: string } | null;
};

export const NO_ACCOUNTS: PaymentAccounts = { cbe: null, telebirr: null };

/** Guests can pay only when at least one account is written in */
export const canTakePayments = (accounts: PaymentAccounts) => Boolean(accounts.cbe || accounts.telebirr);

/** An account number: digits, kept without spaces */
const OptionalAccountNumber = z
  .union([z.null(), z.string()])
  .optional()
  .transform((value) => clean(value ?? ''))
  .superRefine((value, ctx) => {
    const problem = checkAccountNumber(value, false);
    if (problem) ctx.addIssue({ code: 'custom', message: englishProblem(problem, { max: LIMITS.accountNumber }) });
  })
  .transform((value) => value.replace(/[\s-]/g, '') || undefined);

/**
 * Body of PUT /settings/admin/payment (owners): each account is either filled in
 * completely (a name and a number) or left empty, which stops that way of paying.
 */
export const SavePaymentAccounts = z
  .object({
    cbe: z.object({ name: optionalLine(LIMITS.accountName), number: OptionalAccountNumber }),
    telebirr: z.object({ name: optionalLine(LIMITS.accountName), number: OptionalPhone }),
  })
  .superRefine((value, ctx) => {
    for (const key of ['cbe', 'telebirr'] as const) {
      const { name, number } = value[key];
      if (name && !number) ctx.addIssue({ code: 'custom', path: [key, 'number'], message: 'Please write the number too, or clear the name' });
      if (number && !name) ctx.addIssue({ code: 'custom', path: [key, 'name'], message: 'Please write the name the account is in' });
    }
  })
  .transform(
    (value): PaymentAccounts => ({
      cbe: value.cbe.name && value.cbe.number ? { name: value.cbe.name, number: value.cbe.number } : null,
      telebirr: value.telebirr.name && value.telebirr.number ? { name: value.telebirr.name, number: value.telebirr.number } : null,
    }),
  );

/** A transaction number from a CBE receipt or a telebirr SMS, kept in capitals without spaces */
const TransactionRef = z
  .string({ error: 'Please fill this in' })
  .superRefine((value, ctx) => {
    const problem = checkTransactionRef(value);
    if (problem) ctx.addIssue({ code: 'custom', message: englishProblem(problem, { max: LIMITS.transactionRef }) });
  })
  .transform(transactionRef);

/** The booking number a guest was given, BG-7K3Q; written in any case */
const Reference = z
  .string({ error: 'Please fill this in' })
  .transform((value) => clean(value).toUpperCase())
  .refine((value) => /^BG-[0-9A-Z]{4}$/.test(value), 'Please write the booking number, like BG-7K3Q');

/** Body of POST /events/bookings/find: a guest looking up their booking */
export const FindBooking = z.object({ reference: Reference, phone: Phone });

/** Body of POST /events/bookings/payment: a guest reporting that they paid */
export const ReportPayment = z.object({
  reference: Reference,
  phone: Phone,
  method: PaymentMethod,
  transactionRef: TransactionRef,
  /** they will send a photo of the receipt next */
  withReceipt: z.boolean().default(false),
});
export type ReportPayment = z.infer<typeof ReportPayment>;

/** Body of POST /events/admin/bookings/:id/payment: staff checked the payment */
export const CheckPayment = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('accept') }),
  z.object({
    decision: z.literal('reject'),
    /** why, in words the guest will read; for example "No payment with this number reached our account" */
    note: z
      .string({ error: 'Please write what was wrong, for the guest' })
      .transform(clean)
      .refine((value) => value.length > 0, 'Please write what was wrong, for the guest')
      .refine((value) => [...value].length <= LIMITS.paymentNote, `Please keep it to ${LIMITS.paymentNote} characters or fewer`),
  }),
]);
export type CheckPayment = z.infer<typeof CheckPayment>;

/** The kinds of receipt a guest may send, and the first bytes each kind starts with */
export const RECEIPT_TYPES: Record<string, (bytes: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
};
/** The website shrinks a photo first; a PDF from the bank's app is small */
export const RECEIPT_MAX_BYTES = 900 * 1024;

/** Query of POST /events/bookings/receipt: the key the payment report answered with */
export const ReceiptQuery = z.object({ key: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/) });
