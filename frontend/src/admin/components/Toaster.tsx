import { useEffect, useState } from 'react';
import { Icon } from './icons';

export const DONE = 'bg-admin-done';

/** Tell the person, in a few words, that what they just did went through: `done('Booking deleted')` */
export const done = (text: string) => window.dispatchEvent(new CustomEvent<string>(DONE, { detail: text }));

/** Shows the last of those messages for a few seconds: under the header on a phone, at the foot of the screen on a computer (mounted once, in Dashboard) */
export default function Toaster() {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);

  useEffect(() => {
    let timer = 0;
    const show = (event: Event) => {
      setMessage({ text: (event as CustomEvent<string>).detail, id: Date.now() });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(null), 4000);
    };
    window.addEventListener(DONE, show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DONE, show);
    };
  }, []);

  return (
    // the box itself is always there, so screen readers hear each message as it comes
    <div role="status" className="fixed inset-x-0 z-[70] max-lg:top-[calc(66px+env(safe-area-inset-top))] lg:bottom-8 flex justify-center px-4 pointer-events-none">
      {message && (
        <div key={message.id} className="admin-toast pointer-events-auto inline-flex items-center gap-3 rounded-full bg-[#18201B] text-white pl-2.5 pr-5 py-2.5 text-[14px] font-semibold shadow-[0_18px_40px_-14px_rgba(18,25,21,0.6)]">
          <span className="grid place-items-center w-7 h-7 rounded-full bg-[#24603B]">
            <Icon name="check" className="w-4 h-4" />
          </span>
          {message.text}
        </div>
      )}
    </div>
  );
}
