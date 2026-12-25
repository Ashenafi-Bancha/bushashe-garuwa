import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { useBackCloses } from './usePhone';

/**
 * A panel that slides up from the bottom of a phone, like the sheets of a
 * phone app, and opens as a window in the middle of a computer screen.
 * Closes with its button, a tap outside it, the phone's Back or the Escape key,
 * and on a phone by pulling it down.
 */
export default function Sheet({
  open,
  onClose,
  title,
  label,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** what screen readers hear when no title is shown */
  label?: string;
  /** a wider window on computers */
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackCloses(open, onClose);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      // back to the button that opened it
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Pulling it down (phones). Listened to on the panel itself, so the browser can be told to leave the
  // finger alone once the sheet follows it; a long sheet still scrolls, as pulling starts only at its top.
  useEffect(() => {
    const box = panel.current;
    if (!open || !box) return;
    let from: { x: number; y: number; at: number } | null = null;
    let by = 0;
    const start = (e: TouchEvent) => {
      const touch = e.touches[0]!;
      const writing = (e.target as HTMLElement).closest('input, textarea, select') !== null;
      from = window.innerWidth < 640 && box.scrollTop <= 0 && e.touches.length === 1 && !writing ? { x: touch.clientX, y: touch.clientY, at: Date.now() } : null;
      by = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const touch = e.touches[0]!;
      const y = touch.clientY - from.y;
      // up, or sideways: that is scrolling, not pulling
      if (by === 0 && (y <= 0 || Math.abs(touch.clientX - from.x) > y)) {
        from = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      by = Math.max(1, y);
      box.style.animation = 'none';
      box.style.transition = 'none';
      box.style.transform = `translateY(${by}px)`;
    };
    const end = () => {
      if (!from || by === 0) return;
      const quick = by / Math.max(1, Date.now() - from.at) > 0.6;
      const far = by > 110 || (quick && by > 40);
      from = null;
      by = 0;
      box.style.transition = 'transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)';
      box.style.transform = far ? 'translateY(100%)' : '';
      if (far) window.setTimeout(() => closeRef.current(), 180);
    };
    box.addEventListener('touchstart', start, { passive: true });
    box.addEventListener('touchmove', move, { passive: false });
    box.addEventListener('touchend', end);
    box.addEventListener('touchcancel', end);
    return () => {
      box.removeEventListener('touchstart', start);
      box.removeEventListener('touchmove', move);
      box.removeEventListener('touchend', end);
      box.removeEventListener('touchcancel', end);
    };
  }, [open]);

  if (!open) return null;

  // drawn at the top of the staff area, over the header and the tab bar, wherever it was opened from
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={title ?? label}>
      <button type="button" tabIndex={-1} aria-label="Close" onClick={onClose} className="admin-backdrop absolute inset-0 bg-[#121915]/50" />
      <div
        ref={panel}
        tabIndex={-1}
        className={`admin-sheet relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[92svh] overflow-y-auto overscroll-contain bg-[var(--a-bg)] rounded-t-[26px] sm:rounded-2xl shadow-[0_-20px_60px_-20px_rgba(18,25,21,0.45)] outline-none`}
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}
      >
        <div className="sticky top-0 z-10 bg-[var(--a-bg)]">
          {/* the grip a phone sheet is pulled by */}
          <div className="sm:hidden flex justify-center pt-2.5 pb-1">
            <span className="w-10 h-[5px] rounded-full bg-[#18201B]/18" />
          </div>
          {title && (
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-1.5 sm:pt-5 pb-3">
              <h2 className="text-[19px] font-bold text-[var(--a-ink)] tracking-[-0.01em] min-w-0 truncate">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Close" className="admin-close">
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        <div className="px-5 sm:px-6 pb-2">{children}</div>
      </div>
    </div>,
    document.querySelector('.admin-root, .admin-signin') ?? document.body,
  );
}
