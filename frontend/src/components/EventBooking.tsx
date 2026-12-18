import { useEffect, useRef, useState } from 'react';
import { fmt, useI18n } from '../i18n/I18nProvider';
import { ApiError } from '../lib/api';
import { bookEvent, eventText, type GuestBooking, type SiteEvent } from '../lib/events';
import BookingPayment from './BookingPayment';
import { Link } from 'react-router-dom';
import FormSuccess, { SuccessMark, SuccessWays } from './FormSuccess';
import NumberField from './NumberField';
import { scrollToElement } from '../lib/motion';
import { FieldError, useFormCheck } from '../lib/formCheck';
import { GUESTS_MAX, LIMITS, depositFor, checkEmail, checkName, checkPhone, checkText, checkWholeNumber } from '../lib/rules';

/** Reserve places at an event, for example the cultural food evening. */
export default function EventBooking({
  event,
  onClose,
  onBooked,
  onDone,
}: {
  event: SiteEvent;
  onClose?: () => void;
  /** lets the page show the new number of places left */
  onBooked?: () => void;
  /** a booking was made: the next press of a reserve button starts a new form */
  onDone?: () => void;
}) {
  const { t, lang } = useI18n();
  const b = t.events.booking;
  const [form, setForm] = useState({ name: '', phone: '', email: '', guests: '1', message: '' });
  const [done, setDone] = useState<{ reference: string | null; booking: GuestBooking | null; phone: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState('');
  const honeypot = useRef<HTMLInputElement>(null);
  // the form is replaced by shorter text after each step: keep it in view
  const box = useRef<HTMLDivElement>(null);
  const step = done?.booking?.status;
  useEffect(() => {
    if (step) scrollToElement(box.current);
  }, [step]);

  // at most the places left (and never more than one booking may hold)
  const most = Math.min(GUESTS_MAX, event.placesLeft ?? GUESTS_MAX);
  // the same rules as the API (src/lib/rules.ts)
  const check = useFormCheck('booking', {
    name: () => checkName(form.name),
    phone: () => checkPhone(form.phone),
    email: () => checkEmail(form.email, false),
    guests: () => {
      const problem = checkWholeNumber(form.guests, 1, most);
      return problem && { problem, min: 1, max: most };
    },
    message: () => {
      const problem = checkText(form.message, LIMITS.bookingMessage, false);
      return problem && { problem, max: LIMITS.bookingMessage };
    },
  });
  const change = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((current) => ({ ...current, [name]: e.target.value }));
    check.changed(name);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailed('');
    if (!check.all()) return;
    setSending(true);
    try {
      const result = await bookEvent(event.id, {
        name: form.name,
        phone: form.phone,
        email: form.email || undefined,
        guests: Number(form.guests),
        message: form.message || undefined,
        language: lang,
        website: honeypot.current?.value,
      });
      setDone({ reference: result?.reference ?? null, booking: result?.booking ?? null, phone: form.phone });
      onDone?.();
      onBooked?.();
    } catch (err) {
      if (check.fromServer(err)) return;
      // the API's answers, in the visitor's language
      const left = err instanceof ApiError ? Number(err.details.placesLeft) : NaN;
      if (err instanceof ApiError && err.code === 'event_full') setFailed(b.noPlaces);
      else if (err instanceof ApiError && err.code === 'not_enough_places' && left > 0) setFailed(left === 1 ? b.onePlaceLeft : fmt(b.placesLeft, { count: left }));
      else setFailed(t.common.formError);
      onBooked?.(); // the places left have changed: show the new number
    } finally {
      setSending(false);
    }
  };

  const field = 'w-full rounded-xl border border-[#18201B]/20 focus:border-[#18201B] px-4 py-3 font-sans text-sm text-[#18201B] outline-none transition-colors bg-[#FAF7F0]';
  const label = 'block text-xs font-sans font-semibold text-[#18201B]/70 tracking-wider uppercase mb-2';

  // a paid event: the places are held while the guest pays the deposit
  if (done?.booking?.payment && done.reference) {
    return (
      <div ref={box} className="bg-white rounded-3xl p-6 sm:p-8 scroll-mt-28">
        <div className="text-center mb-6">
          {done.booking.status === 'awaiting_payment' ? <div className="w-12 h-1 rounded-full bg-[#C9973A] mx-auto mb-5" /> : <SuccessMark />}
          <h3 className="font-display text-3xl text-[#18201B] mt-5 mb-2">
            {done.booking.status === 'awaiting_payment' ? t.events.payment.title : t.events.myBooking.statuses[done.booking.status]}
          </h3>
          <div className="inline-block rounded-2xl bg-[#FAF7F0] px-5 py-3 mt-2">
            <div className="text-[#9C6B17] text-[11px] font-semibold tracking-[0.16em] uppercase mb-1">{b.referenceLabel}</div>
            <div className="font-display text-2xl text-[#18201B] tracking-wide">{done.reference}</div>
          </div>
        </div>
        <BookingPayment booking={done.booking} phone={done.phone} onChange={(booking) => setDone({ ...done, booking })} />
        {/* the places are held and the page can be left at any time: the deposit can be paid later at /booking */}
        <div className="text-center">
          <SuccessWays another={b.close} onAnother={onClose}>
            <Link to={`/booking?ref=${done.reference}`} className="btn-outline text-[#18201B]">{t.common.success.myBooking}</Link>
          </SuccessWays>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8">
        <FormSuccess
          title={b.thanksTitle}
          text={b.thanksText}
          reference={done.reference ? { label: b.referenceLabel, value: done.reference, note: b.referenceNote } : undefined}
          facts={[
            { label: t.events.hero.eyebrow, value: eventText(event, lang).name },
            { label: b.guests.replace(/\s*\*$/, ''), value: String(Number(form.guests)) },
          ]}
          another={t.common.success.anotherBooking}
          onAnother={() => {
            setDone(null);
            setForm((current) => ({ ...current, guests: '1', message: '' }));
          }}
        >
          {onClose && (
            <button type="button" onClick={onClose} className="btn-outline text-[#18201B]">{t.common.success.events}</button>
          )}
        </FormSuccess>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="bg-white rounded-3xl p-6 sm:p-8 space-y-4">
      <div>
        <h3 className="font-display text-2xl text-[#18201B]">{b.title}</h3>
        <p className="text-[#18201B]/55 font-sans text-sm mt-1">{eventText(event, lang).name}</p>
        {event.placesLeft !== null && (
          <p className="text-[#18201B] font-sans text-sm mt-2">
            {event.placesLeft === 0
              ? b.noPlaces
              : event.placesLeft === 1
                ? b.onePlaceLeft
                : fmt(b.placesLeft, { count: event.placesLeft })}
          </p>
        )}
        {event.price ? (
          <div className="mt-3 rounded-2xl bg-[#F6EBD3] px-4 py-3 text-sm text-[#18201B]">
            <div className="font-bold">{fmt(t.events.ad.price, { price: event.price.toLocaleString('en-US') })}</div>
            {event.depositPercent && (
              <div className="mt-0.5 text-[#18201B]/75">
                {fmt(t.events.payment.before, {
                  percent: event.depositPercent,
                  amount: depositFor(event.price, Math.max(1, Math.min(most, Number(form.guests) || 1))).toLocaleString('en-US'),
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <input type="text" name="website" ref={honeypot} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className={label} htmlFor="booking-name">{b.name}</label>
          <input {...check.field('name')} required type="text" autoComplete="name" maxLength={LIMITS.name} value={form.name} onChange={change('name')} className={field} />
          <FieldError check={check} name="name" />
        </div>
        <div>
          <label className={label} htmlFor="booking-phone">{b.phone}</label>
          <input {...check.field('phone')} required type="tel" inputMode="tel" autoComplete="tel" maxLength={LIMITS.phone} value={form.phone} onChange={change('phone')} className={field} placeholder="0912 345 678" />
          <FieldError check={check} name="phone" />
        </div>
        <div>
          <label className={label} htmlFor="booking-email">{b.email}</label>
          <input {...check.field('email')} type="email" inputMode="email" autoComplete="email" maxLength={LIMITS.email} value={form.email} onChange={change('email')} className={field} />
          <FieldError check={check} name="email" />
        </div>
        <div>
          <label className={label} htmlFor="booking-guests">{b.guests}</label>
          <NumberField
            {...check.field('guests')}
            max={Math.max(1, most)}
            value={form.guests}
            onChange={(guests) => {
              setForm((current) => ({ ...current, guests }));
              check.changed('guests');
            }}
          />
          <FieldError check={check} name="guests" />
        </div>
      </div>

      <div>
        <label className={label} htmlFor="booking-message">{b.message}</label>
        <textarea {...check.field('message')} rows={3} maxLength={LIMITS.bookingMessage} value={form.message} onChange={change('message')} className={`${field} resize-none`} placeholder={b.messagePlaceholder} />
        <FieldError check={check} name="message" />
      </div>

      {check.hasErrors && <p className="text-sm font-sans font-semibold text-[#B42318]">{t.common.problems.fixFields}</p>}
      {failed && <p role="alert" className="text-sm font-sans text-[#18201B]">{failed}</p>}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={sending || event.placesLeft === 0}
          className="btn-primary flex-1 min-w-[12rem]"
        >
          {sending ? b.sending : b.submit}
        </button>
        {onClose && (
          <button type="button" onClick={onClose} className="btn-outline text-[#18201B]">
            {b.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
