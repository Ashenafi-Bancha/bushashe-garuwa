import type { FocusEventHandler } from 'react';
import { useI18n } from '../i18n/I18nProvider';

/**
 * How many people are coming: the number is typed, or set with the − and +
 * buttons. It is a plain text box with the number keys on phones, not a
 * `type="number"` one, which changes its value when the page is scrolled over it.
 * Pass what `check.field(...)` gives; what may be written is checked there.
 */
export default function NumberField({
  value,
  onChange,
  min = 1,
  max,
  ...field
}: {
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max: number;
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
  onBlur?: FocusEventHandler<HTMLInputElement>;
}) {
  const { t } = useI18n();
  const number = /^\d+$/.test(value.trim()) ? Number(value) : null;
  const step = (by: number) => onChange(String(number === null ? min : Math.min(max, Math.max(min, number + by))));
  const button = 'hit-slim number-step';

  return (
    <div className="number-field">
      <button type="button" className={button} onClick={() => step(-1)} disabled={number !== null && number <= min} aria-label={t.common.fewer} aria-controls={field.id}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12" /></svg>
      </button>
      <input
        {...field}
        required
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          step(e.key === 'ArrowUp' ? 1 : -1);
        }}
      />
      <button type="button" className={button} onClick={() => step(1)} disabled={number !== null && number >= max} aria-label={t.common.more} aria-controls={field.id}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12M12 6v12" /></svg>
      </button>
    </div>
  );
}
