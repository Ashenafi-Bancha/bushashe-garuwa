import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import BookingPayment from '../components/BookingPayment';
import ContactButtons from '../components/ContactButtons';
import { fmt, useI18n } from '../i18n/I18nProvider';
import { ApiError, apiEnabled } from '../lib/api';
import { type GuestBooking, findBooking } from '../lib/events';
import { FieldError, useFormCheck } from '../lib/formCheck';
import { LIMITS, checkPhone, clean } from '../lib/rules';

const REFERENCE = /^BG-[0-9A-Z]{4}$/;

/** "bg 7k3q", "BG7K3Q" → "BG-7K3Q" */
const tidyReference = (value: string) => {
  const text = clean(value).toUpperCase().replace(/\s+/g, '');
  return /^BG[0-9A-Z]{4}$/.test(text) ? `BG-${text.slice(2)}` : text;
};

/**
 * A guest finds their booking with its number and the phone they booked with:
 * to pay the deposit of a paid event later, to send the transaction number, or
 * to see where the booking stands. The email's "Send payment details" button
 * opens this page with the number filled in (?ref=BG-7K3Q); the phone is never
 * put in the address.
 */
export default function MyBooking() {
  const { t, lang } = useI18n();
  const m = t.events.myBooking;
  const [params] = useSearchParams();
  const [reference, setReference] = useState(() => tidyReference(params.get('ref') ?? ''));
  const [phone, setPhone] = useState('');
  const [found, setFound] = useState<GuestBooking | null>(null);
  const [looking, setLooking] = useState(false);
  const [failed, setFailed] = useState('');

  const check = useFormCheck('my-booking', {
    reference: () => (clean(reference) === '' ? 'required' : null),
    phone: () => checkPhone(phone),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailed('');
    if (!check.all()) return;
    if (!REFERENCE.test(tidyReference(reference))) {
      setFailed(m.badReference);
      return;
    }
    setLooking(true);
    try {
      setFound(await findBooking(tidyReference(reference), phone));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setFailed(m.notFound);
      else if (!check.fromServer(err)) setFailed(t.common.formError);
    } finally {
      setLooking(false);
    }
  };

  const label = 'block text-xs font-sans font-semibold text-[#18201B]/70 tracking-wider uppercase mb-2';
  const field = 'w-full rounded-xl border border-[#18201B]/20 focus:border-[#18201B] px-4 py-3 font-sans text-sm text-[#18201B] outline-none transition-colors bg-[#FAF7F0]';
  const name = found?.event ? (found.event.translations[lang]?.name?.trim() || found.event.translations.en?.name || '') : '';
  const date = found?.event
    ? new Date(`${found.event.date}T12:00:00+03:00`).toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Addis_Ababa' })
    : '';

  return (
    <main className="pt-28 sm:pt-32 pb-16 sm:pb-24 min-h-screen bg-[#FAF7F0]">
      <div className="max-w-2xl mx-auto px-5 sm:px-8">
        <span className="eyebrow">{m.eyebrow}</span>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#18201B] leading-tight mt-3">{m.title}</h1>
        <p className="text-[#18201B]/70 text-base sm:text-lg leading-relaxed mt-3">{m.desc}</p>

        {!found ? (
          <form onSubmit={submit} noValidate className="mt-8 bg-white rounded-3xl p-6 sm:p-8 space-y-4 elev-1">
            <div>
              <label className={label} htmlFor="my-booking-reference">{m.reference}</label>
              <input
                {...check.field('reference')}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={12}
                value={reference}
                onChange={(e) => {
                  setReference(e.target.value);
                  check.changed('reference');
                }}
                className={`${field} font-mono uppercase tracking-wider`}
                placeholder="BG-7K3Q"
              />
              <p className="text-xs text-[#18201B]/55 mt-1.5">{m.referenceHint}</p>
              <FieldError check={check} name="reference" />
            </div>
            <div>
              <label className={label} htmlFor="my-booking-phone">{m.phone}</label>
              <input
                {...check.field('phone')}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={LIMITS.phone}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  check.changed('phone');
                }}
                className={field}
                placeholder="0912 345 678"
              />
              <FieldError check={check} name="phone" />
            </div>
            {failed && <p role="alert" className="text-sm font-semibold text-[#B42318]">{failed}</p>}
            <button type="submit" disabled={looking || !apiEnabled} className="btn-primary w-full">
              {looking ? m.finding : m.find}
            </button>
          </form>
        ) : (
          <div className="mt-8 bg-white rounded-3xl p-6 sm:p-8 elev-1">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div>
                <div className="text-[#9C6B17] text-[11px] font-semibold tracking-[0.16em] uppercase">{t.events.booking.referenceLabel}</div>
                <div className="font-display text-3xl text-[#18201B] tracking-wide">{found.reference}</div>
              </div>
              <span className="rounded-full bg-[#E9F0EA] text-[#1B4A2D] px-3.5 py-1.5 text-xs font-bold">{m.statuses[found.status]}</span>
            </div>
            {found.event && (
              <div className="rounded-2xl bg-[#FAF7F0] px-4 py-3 mb-5 text-sm text-[#18201B]">
                <div className="font-bold">{name}</div>
                <div className="text-[#18201B]/70">
                  {date}
                  {found.event.time ? ` · ${found.event.time}` : ''} · {found.guests === 1 ? m.oneGuest : fmt(m.guests, { count: found.guests })}
                </div>
              </div>
            )}
            {found.payment ? (
              <BookingPayment booking={found} phone={phone} onChange={setFound} />
            ) : (
              <p className="text-sm text-[#18201B]/75">{t.events.booking.thanksText}</p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setFound(null);
                  setFailed('');
                }}
                className="text-sm font-semibold underline text-[#18201B]"
              >
                {m.another}
              </button>
              <Link to="/events" className="text-sm font-semibold underline text-[#18201B]">{t.events.ad.seeAll}</Link>
              <Link to="/" className="text-sm font-semibold underline text-[#18201B]">{t.common.success.home}</Link>
            </div>
          </div>
        )}

        <div className="mt-8">
          <ContactButtons />
        </div>
      </div>
    </main>
  );
}
