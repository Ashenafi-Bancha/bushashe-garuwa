import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

const ENOUGH = 72;

/**
 * Phones: pulling the page down from its top loads the numbers and the list again,
 * as in any phone app. (The browser's own pull, which reloads everything, is off
 * in the staff area; see `.admin-root` in index.css.)
 */
export default function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [by, setBy] = useState(0);
  const [busy, setBusy] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const pulled = useRef(0);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;

  useEffect(() => {
    const start = (e: TouchEvent) => {
      // not while a sheet or a form is open over the page, and only from the very top
      const covered = document.querySelector('.admin-sheet, .admin-install') !== null;
      from.current = window.scrollY <= 0 && !covered && e.touches.length === 1 ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null;
      pulled.current = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from.current) return;
      const y = e.touches[0]!.clientY - from.current.y;
      const x = Math.abs(e.touches[0]!.clientX - from.current.x);
      if (window.scrollY > 0 || (pulled.current === 0 && (y < 0 || x > y))) {
        from.current = null;
        pulled.current = 0;
        return setBy(0);
      }
      if (y > 0 && e.cancelable) e.preventDefault();
      pulled.current = Math.max(0, Math.min(110, y * 0.5));
      setBy(pulled.current);
    };
    const end = () => {
      const far = from.current !== null && pulled.current >= ENOUGH;
      from.current = null;
      pulled.current = 0;
      setBy(0);
      if (!far) return;
      setBusy(true);
      // long enough to be seen, even on a fast line
      void Promise.all([latest.current(), new Promise((r) => setTimeout(r, 600))]).finally(() => setBusy(false));
    };
    window.addEventListener('touchstart', start, { passive: true });
    // not passive: the browser leaves the finger to us while the page is pulled
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, []);

  if (!busy && by < 6) return null;
  return (
    <div className="lg:hidden fixed inset-x-0 z-[29] flex justify-center pointer-events-none" style={{ top: 'calc(56px + env(safe-area-inset-top))', transform: `translateY(${busy ? 16 : by - 34}px)` }} role={busy ? 'status' : undefined}>
      <span className="grid place-items-center w-10 h-10 rounded-full bg-white text-[var(--a-brand)] shadow-[0_6px_18px_-6px_rgba(18,25,21,0.45)]" style={{ opacity: busy ? 1 : Math.min(1, by / ENOUGH) }}>
        <span className={busy ? 'animate-spin' : ''} style={busy ? undefined : { transform: `rotate(${by * 3}deg)` }}>
          <Icon name="refresh" className="w-[18px] h-[18px]" />
        </span>
        {busy && <span className="sr-only">Loading</span>}
      </span>
    </div>
  );
}
