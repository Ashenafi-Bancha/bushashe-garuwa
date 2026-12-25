import { useState } from 'react';
import { CAPACITY_MAX, DEPOSIT_PERCENT, LIMITS, PRICE_MAX, checkEventDate, checkEventTime, checkLine, checkText, checkWholeNumber, todayInEthiopia } from '../../lib/rules';
import { ApiError } from '../../lib/api';
import type { SaveEventInput } from '../api/types';
import { Notice, Panel, firstProblem } from './ui';

const CATEGORIES: SaveEventInput['category'][] = ['food', 'culture', 'education', 'music', 'community'];
const AVAILABILITY: SaveEventInput['availability'][] = ['open', 'limited', 'full'];

/** A new event, ready to fill in: the cultural food evening is the usual one */
export const emptyEvent = (): SaveEventInput => ({
  date: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
  time: '17:00 – 21:00',
  category: 'food',
  availability: 'open',
  featured: true,
  published: true,
  photo: 'food',
  partner: 'Lidya Cultural Food',
  bookable: true,
  capacity: 40,
  price: null,
  translations: { en: { name: '', desc: '' }, am: { name: '', desc: '' }, wol: { name: '', desc: '' } },
});

const field = 'admin-field';
const label = 'block text-[13px] font-semibold text-[var(--a-muted)] mb-1.5';

/** Add or change one event, with its words in each language. */
export default function EventForm({
  initial,
  heading,
  isNew = false,
  onSave,
  onCancel,
}: {
  initial: SaveEventInput;
  heading: string;
  /** a new event may not be in the past; an existing one can still be put right */
  isNew?: boolean;
  onSave: (values: SaveEventInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<SaveEventInput>(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (change: Partial<SaveEventInput>) => setValues((current) => ({ ...current, ...change }));
  const setText = (lang: 'en' | 'am' | 'wol', part: 'name' | 'desc', value: string) =>
    setValues((current) => ({
      ...current,
      translations: { ...current.translations, [lang]: { ...current.translations[lang], [part]: value } },
    }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // the same rules as the API (src/lib/rules.ts)
    const words = values.translations;
    const line = (value: string | undefined, max: number, required: boolean) => {
      const problem = checkLine(value ?? '', max, required);
      return problem && { problem, max };
    };
    const capacity = values.capacity === null ? null : checkWholeNumber(String(values.capacity), 1, CAPACITY_MAX);
    const price = values.price === null ? null : checkWholeNumber(String(values.price), 1, PRICE_MAX);
    const problem = firstProblem([
      ['Date', checkEventDate(values.date, isNew)],
      ['Price per guest', price && { problem: price, min: 1, max: PRICE_MAX }],
      ['Time', checkEventTime(values.time ?? '') && { problem: checkEventTime(values.time ?? '')!, max: LIMITS.eventTime }],
      ['Partner', line(values.partner ?? '', LIMITS.partner, false)],
      ['How many guests fit', capacity && { problem: capacity, min: 1, max: CAPACITY_MAX }],
      ['Name (English)', line(words.en.name, LIMITS.eventName, true)],
      ['Description (English)', checkText(words.en.desc ?? '', LIMITS.eventDesc, false) && { problem: 'tooLong', max: LIMITS.eventDesc }],
      ['Name (Amharic)', line(words.am?.name, LIMITS.eventName, false)],
      ['Description (Amharic)', checkText(words.am?.desc ?? '', LIMITS.eventDesc, false) && { problem: 'tooLong', max: LIMITS.eventDesc }],
      ['Name (Wolaytta)', line(words.wol?.name, LIMITS.eventName, false)],
      ['Description (Wolaytta)', checkText(words.wol?.desc ?? '', LIMITS.eventDesc, false) && { problem: 'tooLong', max: LIMITS.eventDesc }],
    ]);
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      await onSave(values);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the event');
      setSaving(false);
    }
  };

  return (
    <Panel>
      <form onSubmit={submit} noValidate className="space-y-6">
        <h2 className="font-display text-2xl text-[var(--a-ink)]">{heading}</h2>
        {error && <Notice kind="error">{error}</Notice>}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={label} htmlFor="event-date">Date</label>
            <input id="event-date" type="date" required min={isNew ? todayInEthiopia() : undefined} value={values.date} onChange={(e) => set({ date: e.target.value })} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="event-time">Time</label>
            <input id="event-time" type="text" maxLength={LIMITS.eventTime} value={values.time ?? ''} onChange={(e) => set({ time: e.target.value })} className={field} placeholder="17:00 – 21:00" aria-describedby="event-time-hint" />
            <p id="event-time-hint" className="text-[var(--a-faint)] text-xs mt-1.5">Like 17:00 – 21:00 or 8:00 AM - 2:00 PM. The website's countdown starts from the first time.</p>
          </div>
          <div>
            <label className={label} htmlFor="event-category">Kind of event</label>
            <select id="event-category" value={values.category} onChange={(e) => set({ category: e.target.value as SaveEventInput['category'] })} className={field}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="event-availability">Places</label>
            <select id="event-availability" value={values.availability} onChange={(e) => set({ availability: e.target.value as SaveEventInput['availability'] })} className={field}>
              {AVAILABILITY.map((a) => (
                <option key={a} value={a}>{a === 'open' ? 'Places available' : a === 'limited' ? 'Limited places' : 'Fully booked'}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className={label} htmlFor="event-partner">Partner (optional)</label>
            <input id="event-partner" type="text" maxLength={LIMITS.partner} value={values.partner ?? ''} onChange={(e) => set({ partner: e.target.value })} className={field} placeholder="Lidya Cultural Food" />
          </div>
          <div>
            <label className={label} htmlFor="event-capacity">How many guests fit</label>
            <input
              id="event-capacity"
              type="number"
              min={1}
              max={CAPACITY_MAX}
              step={1}
              value={values.capacity ?? ''}
              onChange={(e) => set({ capacity: e.target.value === '' ? null : Number(e.target.value) })}
              className={field}
              placeholder="Leave empty for no limit"
            />
            <p className="text-[var(--a-faint)] text-xs mt-1.5">
              The website counts the places left and stops taking bookings when the event is full.
            </p>
          </div>
          <div>
            <label className={label} htmlFor="event-photo">Photo</label>
            <select id="event-photo" value={values.photo ?? ''} onChange={(e) => set({ photo: e.target.value || null })} className={field}>
              <option value="">No photo</option>
              {['food', 'home', 'house', 'pavilions', 'gardens', 'lawn', 'gifaataa1', 'gifaataa2', 'gifaataa3', 'enset', 'zigba'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--a-border)] p-4 grid sm:grid-cols-[minmax(0,14rem)_1fr] gap-4 items-start">
          <div>
            <label className={label} htmlFor="event-price">Price per guest (birr)</label>
            <input
              id="event-price"
              type="number"
              inputMode="numeric"
              min={1}
              max={PRICE_MAX}
              step={1}
              value={values.price ?? ''}
              onChange={(e) => set({ price: e.target.value === '' ? null : Number(e.target.value) })}
              className={field}
              placeholder="Empty: a free event"
            />
          </div>
          <p className="text-[var(--a-muted)] text-[13px] leading-relaxed sm:pt-6">
            {values.price
              ? `Guests pay a deposit of ${DEPOSIT_PERCENT}% when they book (${Math.ceil((values.price * DEPOSIT_PERCENT) / 100).toLocaleString('en-US')} birr a guest), by CBE or telebirr, and send the transaction number. You check it under Event bookings. The rest is paid on the day. (No deposit is asked until the CBE account or the telebirr number is written in under Payment accounts.)`
              : 'Leave empty for a free event: guests book, and you call them to confirm. With a price, guests pay a deposit when they book.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-5">
          {([
            ['published', 'Show on the website'],
            ['featured', 'Show on the home page'],
            ['bookable', 'People can reserve a place'],
          ] as const).map(([name, text]) => (
            <label key={name} className="inline-flex items-center gap-2 text-sm text-[var(--a-ink)] cursor-pointer">
              <input type="checkbox" checked={values[name]} onChange={(e) => set({ [name]: e.target.checked })} className="w-4 h-4 accent-[#18201B]" />
              {text}
            </label>
          ))}
        </div>

        <div className="space-y-5">
          {(['en', 'am', 'wol'] as const).map((lang) => (
            <div key={lang} className="rounded-2xl border border-[var(--a-border)] p-4">
              <div className="text-[#9C6B17] text-[11px] font-semibold tracking-[0.16em] uppercase mb-3">
                {lang === 'en' ? 'English (required)' : lang === 'am' ? 'Amharic' : 'Wolayttatto doonaa'}
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  required={lang === 'en'}
                  maxLength={LIMITS.eventName}
                  value={values.translations[lang]?.name ?? ''}
                  onChange={(e) => setText(lang, 'name', e.target.value)}
                  className={field}
                  placeholder="Name of the event"
                />
                <textarea
                  rows={2}
                  maxLength={LIMITS.eventDesc}
                  value={values.translations[lang]?.desc ?? ''}
                  onChange={(e) => setText(lang, 'desc', e.target.value)}
                  className={`${field} resize-none`}
                  placeholder="Short description"
                />
              </div>
            </div>
          ))}
          <p className="text-[var(--a-faint)] text-xs">Left empty, Amharic and Wolaytta show the English words.</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={saving} className="inline-flex admin-btn">
            {saving ? 'Saving…' : 'Save event'}
          </button>
          <button type="button" onClick={onCancel} className="inline-flex admin-btn-quiet">Cancel</button>
        </div>
      </form>
    </Panel>
  );
}
