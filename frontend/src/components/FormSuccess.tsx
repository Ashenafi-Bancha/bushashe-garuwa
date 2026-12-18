import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { scrollToElement } from '../lib/motion';

/** A tick that draws itself inside a gold ring */
export function SuccessMark() {
  return (
    <svg viewBox="0 0 72 72" className="success-mark" fill="none" aria-hidden="true">
      <circle cx="36" cy="36" r="33" stroke="#C9973A" strokeWidth="1.5" pathLength="1" className="success-ring" />
      <circle cx="36" cy="36" r="26" fill="#24603B" className="success-disc" />
      <path d="m25 37 8 8 15-17" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="success-tick" />
    </svg>
  );
}

/** The ways on from a finished form: the home page, the visitor's own choice, or another form */
export function SuccessWays({ children, another, onAnother }: { children?: ReactNode; another?: string; onAnother?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mt-8">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-center gap-3">
        <Link to="/" className="btn-primary">{t.common.success.home}</Link>
        {children}
      </div>
      {onAnother && (
        <button type="button" onClick={onAnother} className="mt-4 px-3 text-sm font-semibold text-[#18201B] underline underline-offset-4 decoration-[#C9973A] hover:text-[#1B4A2D]">
          {another}
        </button>
      )}
    </div>
  );
}

/**
 * What every public form shows once it has been sent: that it arrived, what
 * was sent, what happens next, and the ways to leave or to send another. It
 * takes the form's place, so it brings itself into view and takes the focus:
 * without that, a visitor who pressed a button low on a long form would be
 * left looking at another part of the page.
 */
export default function FormSuccess({
  title,
  text,
  reference,
  facts = [],
  another,
  onAnother,
  children,
}: {
  title: string;
  text: string;
  /** a booking number to keep */
  reference?: { label: string; value: string; note?: string };
  /** what was sent, in a line or two */
  facts?: { label: string; value: string }[];
  another?: string;
  onAnother?: () => void;
  /** further ways on, beside "Back to the home page" */
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    scrollToElement(box.current);
  }, []);

  return (
    <div ref={box} role="status" className="form-success text-center py-4 sm:py-8">
      <SuccessMark />
      <h3 ref={heading} tabIndex={-1} className="font-display text-3xl sm:text-4xl text-[#18201B] mt-6 mb-3 outline-none">{title}</h3>
      <p className="text-[#18201B]/75 text-base leading-relaxed max-w-md mx-auto">{text}</p>
      {reference && (
        <div className="mt-6 inline-block rounded-2xl bg-[#F6EBD3] px-8 py-5">
          <div className="text-[#7A5210] text-xs font-bold tracking-[0.14em] uppercase mb-1">{reference.label}</div>
          <div className="font-mono text-2xl font-bold text-[#18201B] tracking-wider select-all">{reference.value}</div>
          {reference.note && <p className="text-[#18201B]/70 text-sm mt-2 max-w-xs">{reference.note}</p>}
        </div>
      )}
      {facts.length > 0 && (
        <dl className="mt-7 mx-auto max-w-sm border-y border-[#18201B]/10 divide-y divide-[#18201B]/10 text-left">
          {facts.map((fact) => (
            <div key={fact.label} className="flex items-baseline justify-between gap-6 py-3">
              <dt className="text-sm text-[#18201B]/70">{fact.label}</dt>
              <dd className="text-[15px] font-semibold text-[#18201B] text-right">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <SuccessWays another={another} onAnother={onAnother}>{children}</SuccessWays>
    </div>
  );
}
