import { useEffect, useState } from 'react';
import { Icon } from './icons';
import Sheet from './Sheet';

/**
 * Asks before something is deleted, in the staff app's own sheet instead of the
 * browser's grey box: `if (!(await ask({ title: 'Delete this message?' }))) return;`
 */
type Question = { title: string; text?: string; action?: string };
const EVENT = 'bg-admin-ask';
type Asked = Question & { answer: (yes: boolean) => void };

export const ask = (question: Question) =>
  new Promise<boolean>((answer) => window.dispatchEvent(new CustomEvent<Asked>(EVENT, { detail: { ...question, answer } })));

/** Shows the question (mounted once, in Dashboard) */
export default function Confirm() {
  const [asked, setAsked] = useState<Asked | null>(null);
  useEffect(() => {
    const show = (event: Event) => setAsked((event as CustomEvent<Asked>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);

  const reply = (yes: boolean) => {
    asked?.answer(yes);
    setAsked(null);
  };

  return (
    <Sheet open={asked !== null} onClose={() => reply(false)} label={asked?.title}>
      {asked && (
        <div className="pt-3 sm:pt-7 pb-2 text-center">
          <span className="inline-grid place-items-center w-14 h-14 rounded-full bg-[#FCEDEC] text-[#C62828]">
            <Icon name="trash" className="w-6 h-6" />
          </span>
          <h2 className="mt-4 text-[19px] font-bold tracking-[-0.01em] text-[var(--a-ink)] leading-snug">{asked.title}</h2>
          <p className="mt-1.5 text-[14.5px] text-[var(--a-muted)] leading-relaxed max-w-[300px] mx-auto">{asked.text ?? 'This cannot be undone.'}</p>
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            <button type="button" onClick={() => reply(true)} className="flex admin-btn admin-btn-danger sm:order-2">
              {asked.action ?? 'Delete'}
            </button>
            <button type="button" onClick={() => reply(false)} className="flex admin-btn-quiet !min-h-[46px] sm:!min-h-[40px]">
              Keep it
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
