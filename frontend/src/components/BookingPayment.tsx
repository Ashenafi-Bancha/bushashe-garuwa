import { useState } from 'react';
import { Link } from 'react-router-dom';
import { prepareImage } from '../admin/media/prepareImage';
import { fmt, useI18n } from '../i18n/I18nProvider';
import { ApiError } from '../lib/api';
import { type GuestBooking, type PaymentMethod, reportPayment, sendReceipt } from '../lib/events';
import { FieldError, useFormCheck } from '../lib/formCheck';
import { LIMITS, checkTransactionRef } from '../lib/rules';

/** The receipt must stay under what the API takes (RECEIPT_MAX_BYTES) */
const RECEIPT_MAX = 900 * 1024;

/** +251912345678 → 0912 345 678, the way people dial it in Ethiopia */
const localPhone = (phone: string) => {
  const found = /^\+251(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return found ? `0${found[1]} ${found[2]} ${found[3]}` : phone;
};

const birr = (amount: number) => amount.toLocaleString('en-US');

/** A value with a button that copies it, for account numbers and the booking number */
function Copyable({ value, shown, label }: { value: string; shown?: string; label: string }) {
  const { t } = useI18n();
  const p = t.events.payment;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the number stays on screen to copy by hand */
    }
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#18201B]/50">{label}</div>
        <div className="font-mono text-lg sm:text-xl font-bold text-[#18201B] tracking-wide break-all">{shown ?? value}</div>
      </div>
      <button
        type="button"
        onClick={copy}
        className="flex-shrink-0 rounded-full border border-[#24603B]/30 px-3.5 py-1.5 text-xs font-bold text-[#24603B] hover:bg-[#E9F0EA] transition-colors"
      >
        {copied ? p.copied : p.copy}
      </button>
    </div>
  );
}

/**
 * After booking a paid event: what to pay, where and by when, and the form to
 * send the transaction number (and a photo of the receipt) once paid. Also
 * shows where the booking stands later: payment sent, confirmed, cancelled.
 */
export default function BookingPayment({
  booking,
  phone,
  onChange,
}: {
  booking: GuestBooking;
  /** the phone the booking was made with: it proves the booking is the guest's own */
  phone: string;
  onChange: (booking: GuestBooking) => void;
}) {
  const { t, lang } = useI18n();
  const p = t.events.payment;
  const pay = booking.payment;
  const accounts = pay?.accounts;
  const methods = (['cbe', 'telebirr'] as const).filter((m) => accounts?.[m]);
  const [method, setMethod] = useState<PaymentMethod | ''>(methods.length === 1 ? methods[0]! : '');
  const [transaction, setTransaction] = useState('');
  const [receipt, setReceipt] = useState<{ blob: Blob; name: string } | null>(null);
  const [receiptProblem, setReceiptProblem] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState('');
  const [receiptFailed, setReceiptFailed] = useState(false);

  const check = useFormCheck('payment', {
    method: () => (method ? null : 'required'),
    transactionRef: () => {
      const problem = checkTransactionRef(transaction);
      return problem && { problem, max: LIMITS.transactionRef };
    },
  });

  if (!pay) return null;

  const locale = lang === 'am' ? 'am-ET' : 'en-GB';
  const payBy = pay.payBy
    ? new Date(pay.payBy).toLocaleString(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Addis_Ababa' })
    : '';

  const chooseReceipt = async (file: File | undefined) => {
    setReceiptProblem('');
    setReceipt(null);
    if (!file) return;
    if (file.type === 'application/pdf') {
      if (file.size > RECEIPT_MAX) return setReceiptProblem(p.receiptTooBig);
      return setReceipt({ blob: file, name: file.name });
    }
    if (!file.type.startsWith('image/')) return setReceiptProblem(p.receiptWrong);
    try {
      // photos straight from a phone are shrunk to a few hundred kilobytes first
      const prepared = await prepareImage(file);
      URL.revokeObjectURL(prepared.previewUrl);
      if (prepared.blob.size > RECEIPT_MAX) return setReceiptProblem(p.receiptTooBig);
      setReceipt({ blob: prepared.blob, name: file.name });
    } catch {
      setReceiptProblem(p.receiptWrong);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailed('');
    if (!check.all() || !method) return;
    setSending(true);
    try {
      const result = await reportPayment({ reference: booking.reference, phone, method, transactionRef: transaction, withReceipt: Boolean(receipt) });
      if (receipt && result.receiptKey) {
        try {
          await sendReceipt(result.receiptKey, receipt.blob);
        } catch {
          setReceiptFailed(true);
        }
      }
      onChange(result.guest);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'transaction_used') setFailed(p.transactionUsed);
      else if (check.fromServer(err)) return;
      else if (err instanceof ApiError && err.code === 'booking_cancelled') setFailed(p.cancelled);
      else if (err instanceof ApiError && err.code === 'already_confirmed') setFailed(p.confirmed);
      else setFailed(t.common.formError);
    } finally {
      setSending(false);
    }
  };

  const card = 'rounded-2xl bg-[#FAF7F0] border border-[#18201B]/10 p-4 sm:p-5';
  const label = 'block text-xs font-sans font-semibold text-[#18201B]/70 tracking-wider uppercase mb-2';
  const field = 'w-full rounded-xl border border-[#18201B]/20 focus:border-[#18201B] px-4 py-3 font-sans text-sm text-[#18201B] outline-none transition-colors bg-white';

  if (booking.status === 'payment_sent') {
    return (
      <div className="space-y-3 text-left">
        <div className={card}>
          <h4 className="font-display text-xl text-[#18201B]">{p.sentTitle}</h4>
          <p className="text-[#18201B]/65 text-sm mt-1.5 leading-relaxed">{p.sentText}</p>
          {pay.transactionRef && <p className="font-mono text-sm font-bold text-[#18201B] mt-3">{pay.transactionRef}</p>}
        </div>
        {receiptFailed && <p className="text-sm text-[#7A5210]">{p.receiptFailed}</p>}
      </div>
    );
  }
  if (booking.status === 'confirmed' || booking.status === 'attended') {
    return <p className={`${card} text-sm font-semibold text-[#1B4A2D] text-left`}>{p.confirmed}</p>;
  }
  if (booking.status === 'cancelled') {
    return <p className={`${card} text-sm text-[#18201B] text-left`}>{p.cancelled}</p>;
  }

  return (
    <div className="space-y-4 text-left">
      {pay.note && (
        <div className="rounded-2xl border border-[#B42318]/25 bg-[#FDF3F2] p-4">
          <div className="font-semibold text-sm text-[#B42318]">{p.notFoundTitle}</div>
          <p className="text-sm text-[#18201B] mt-1">
            {p.notFoundIntro} <span className="italic">“{pay.note}”</span>
          </p>
        </div>
      )}

      {/* the amount, and until when the places are held */}
      <div className="rounded-2xl bg-[#24603B] text-white p-5 sm:p-6">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F0CC7A]">{p.amountLabel}</div>
        <div className="font-display text-4xl sm:text-5xl font-bold mt-1 tabular-nums">
          {birr(pay.amount)} <span className="text-2xl sm:text-3xl">{lang === 'am' ? 'ብር' : 'birr'}</span>
        </div>
        {pay.pricePerGuest !== null && (
          <div className="text-sm text-white/75 mt-1">{fmt(p.amountNote, { percent: pay.percent, price: birr(pay.pricePerGuest), guests: booking.guests })}</div>
        )}
        {payBy && <p className="text-sm font-semibold mt-3">{fmt(p.held, { time: payBy })}</p>}
        <p className="text-xs text-white/70 mt-1">{p.unpaid}</p>
      </div>

      {/* where to pay */}
      <p className="text-sm text-[#18201B]/75 leading-relaxed">{fmt(p.how, { reference: booking.reference })}</p>
      <div className="grid gap-3">
        {accounts?.cbe && (
          <div className={card}>
            <div className="font-bold text-[#18201B] mb-3">{p.cbe}</div>
            <Copyable label={p.accountNumber} value={accounts.cbe.number} />
            <div className="text-sm text-[#18201B]/70 mt-2">
              {p.accountName}: <strong className="text-[#18201B]">{accounts.cbe.name}</strong>
            </div>
          </div>
        )}
        {accounts?.telebirr && (
          <div className={card}>
            <div className="font-bold text-[#18201B] mb-3">{p.telebirr}</div>
            <Copyable label={p.telebirrNumber} value={localPhone(accounts.telebirr.number).replace(/\s/g, '')} shown={localPhone(accounts.telebirr.number)} />
            <div className="text-sm text-[#18201B]/70 mt-2">
              {p.accountName}: <strong className="text-[#18201B]">{accounts.telebirr.name}</strong>
            </div>
          </div>
        )}
        <div className={`${card} !bg-[#F6EBD3] !border-[#C9973A]/30`}>
          <Copyable label={t.events.booking.referenceLabel} value={booking.reference} />
        </div>
      </div>
      <p className="text-xs text-[#18201B]/60">{fmt(p.refund, { days: pay.refundDaysBefore })}</p>

      {/* after paying */}
      <form onSubmit={submit} noValidate className="rounded-2xl border border-[#18201B]/12 bg-white p-4 sm:p-5 space-y-4">
        <h4 className="font-display text-xl text-[#18201B]">{p.formTitle}</h4>

        <fieldset>
          <legend className={label}>{p.method}</legend>
          <div {...check.field('method')} tabIndex={-1} className="flex flex-wrap gap-2 outline-none">
            {methods.map((m) => (
              <label
                key={m}
                className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${method === m ? 'border-[#24603B] bg-[#E9F0EA] text-[#1B4A2D]' : 'border-[#18201B]/20 text-[#18201B]'}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={m}
                  checked={method === m}
                  onChange={() => {
                    setMethod(m);
                    check.changed('method');
                  }}
                  className="sr-only"
                />
                {m === 'cbe' ? p.cbe : p.telebirr}
              </label>
            ))}
          </div>
          <FieldError check={check} name="method" />
        </fieldset>

        <div>
          <label className={label} htmlFor="payment-transactionRef">{p.ref}</label>
          <input
            {...check.field('transactionRef')}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={LIMITS.transactionRef}
            value={transaction}
            onChange={(e) => {
              setTransaction(e.target.value);
              check.changed('transactionRef');
            }}
            className={`${field} font-mono uppercase`}
            placeholder="FT24351ABC12"
          />
          <p className="text-xs text-[#18201B]/55 mt-1.5">{p.refHelp}</p>
          <FieldError check={check} name="transactionRef" />
        </div>

        <div>
          <span className={label}>{p.receipt}</span>
          {receipt ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="truncate text-[#18201B]">{receipt.name}</span>
              <button type="button" onClick={() => setReceipt(null)} className="text-[#18201B] font-semibold underline">{p.receiptRemove}</button>
            </div>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#18201B]/20 px-4 py-2 text-sm font-semibold text-[#18201B] hover:border-[#18201B]">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="sr-only" onChange={(e) => void chooseReceipt(e.target.files?.[0])} />
              {p.receiptChoose}
            </label>
          )}
          <p className="text-xs text-[#18201B]/55 mt-1.5">{p.receiptHelp}</p>
          {receiptProblem && <p role="alert" className="field-error">{receiptProblem}</p>}
        </div>

        {failed && <p role="alert" className="text-sm font-semibold text-[#B42318]">{failed}</p>}
        <button type="submit" disabled={sending} className="btn-primary w-full">
          {sending ? p.sending : p.submit}
        </button>
      </form>

      <p className="text-xs text-[#18201B]/60">
        {(() => {
          const [before, after] = p.later.split('{link}');
          return (
            <>
              {before}
              <Link to={`/booking?ref=${booking.reference}`} className="font-semibold underline text-[#18201B]">bushaashegaruwa.com/booking</Link>
              {after}
            </>
          );
        })()}
      </p>
    </div>
  );
}
