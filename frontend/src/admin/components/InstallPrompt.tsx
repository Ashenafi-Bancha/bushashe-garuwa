import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStaffApp, type StaffApp } from '../pwa';
import { Icon } from './icons';
import Sheet from './Sheet';

const LATER = 'bg-staff-install-later';
/** "Not now" is respected for a week */
const QUIET_DAYS = 7;

const askedLately = () => {
  try {
    return Date.now() - Number(localStorage.getItem(LATER) ?? 0) < QUIET_DAYS * 86_400_000;
  } catch {
    return false;
  }
};
const remember = () => {
  try {
    localStorage.setItem(LATER, String(Date.now()));
  } catch {
    /* a private window: it may ask again next time */
  }
};

/** The share arrow of an iPhone, so staff know what to look for */
const ShareIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="w-5 h-5">
    <path d="M12 15V3.5M8 7l4-3.8L16 7" />
    <path d="M7.5 10.5H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" />
  </svg>
);

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5">
      <span className="grid place-items-center w-10 h-10 rounded-xl bg-[var(--a-brand-soft)] text-[var(--a-brand)] flex-shrink-0">{icon}</span>
      <span className="text-[15px] text-[var(--a-ink)] leading-snug">
        <span className="sr-only">Step {n}: </span>
        {children}
      </span>
    </li>
  );
}

/** iPhone and iPad have no install button: the three taps, with their icons */
export function AppleSteps({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Put the app on your iPhone">
      <ol className="rounded-2xl bg-white border border-[var(--a-border)] divide-y divide-[var(--a-border)]">
        <Step n={1} icon={<ShareIcon />}>
          Tap <strong>Share</strong> in the browser's bar
        </Step>
        <Step n={2} icon={<Icon name="plusSquare" />}>
          Scroll down and tap <strong>Add to Home Screen</strong>
        </Step>
        <Step n={3} icon={<Icon name="check" />}>
          Tap <strong>Add</strong>. The app opens from its own icon
        </Step>
      </ol>
      <button type="button" onClick={onClose} className="mt-4 mb-1 flex w-full admin-btn">
        Got it
      </button>
    </Sheet>
  );
}

/** How to install, on every device: the browser's own question, or the steps on an iPhone */
export function useInstall(app: StaffApp) {
  const [steps, setSteps] = useState(false);
  return {
    possible: app.canInstall || app.appleHint,
    start: () => (app.canInstall ? void app.install() : setSteps(true)),
    sheet: <AppleSteps open={steps} onClose={() => setSteps(false)} />,
  };
}

/**
 * The invitation to install the staff app, arriving like a phone notification at
 * the top of the screen (at the lower right on a computer). Shown wherever staff
 * are, a moment after the screen has settled; "Not now", or pushing it up, puts
 * it away for a week. It stays available under More and My account.
 */
export default function InstallPrompt() {
  const app = useStaffApp();
  const install = useInstall(app);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(askedLately);
  const card = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  const later = () => {
    remember();
    setClosed(true);
  };

  return (
    <>
      {ready && !closed && install.possible && (
        <div className="admin-install" role="region" aria-label="Install the staff app">
          <div
            ref={card}
            onTouchStart={(e) => (from.current = e.touches[0]!.clientY)}
            onTouchMove={(e) => {
              const by = Math.min(0, e.touches[0]!.clientY - (from.current ?? 0));
              if (card.current) card.current.style.transform = `translateY(${by}px)`;
            }}
            onTouchEnd={(e) => {
              if (e.changedTouches[0]!.clientY - (from.current ?? 0) < -40) later();
              else if (card.current) card.current.style.transform = '';
            }}
            className="admin-install-card"
          >
            <div className="flex items-start gap-3">
              <img src="/staff/icon-192.png" alt="" className="w-12 h-12 rounded-[13px] flex-shrink-0 shadow-[0_2px_8px_rgba(18,25,21,0.18)]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-[12px] text-[var(--a-muted)]">
                  <span className="font-semibold truncate">Bushaashe Garuwa Staff</span>
                  <span>now</span>
                </div>
                <div className="text-[15.5px] font-bold text-[var(--a-ink)] leading-tight mt-0.5">Install the staff app</div>
                <p className="text-[13.5px] text-[var(--a-muted)] leading-snug mt-1">Open visits, bookings and messages from your home screen, in one tap.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3.5">
              <button type="button" onClick={later} className="flex admin-btn-quiet !min-h-[44px]">
                Not now
              </button>
              <button
                type="button"
                onClick={() => {
                  if (app.appleHint) remember();
                  install.start();
                  setClosed(true);
                }}
                className="flex admin-btn !min-h-[44px]"
              >
                <Icon name="download" className="w-4 h-4" />
                {app.canInstall ? 'Install' : 'Show me how'}
              </button>
            </div>
          </div>
        </div>
      )}
      {install.sheet}
    </>
  );
}

/** The same invitation as a card, always there under My account */
export function InstallCard({ app }: { app: StaffApp }) {
  const install = useInstall(app);
  if (!install.possible) return null;
  return (
    <div className="admin-card !p-4 sm:!p-5 flex items-center gap-3.5">
      <img src="/staff/icon-192.png" alt="" className="w-12 h-12 rounded-[13px] flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-[15px] text-[var(--a-ink)]">Get the staff app</div>
        <p className="text-[var(--a-muted)] text-[13px] leading-snug mt-0.5">On your home screen, full screen, one tap away.</p>
      </div>
      <button type="button" onClick={install.start} className="inline-flex admin-btn !px-4 flex-shrink-0">
        {app.canInstall ? 'Install' : 'How'}
      </button>
      {install.sheet}
    </div>
  );
}
