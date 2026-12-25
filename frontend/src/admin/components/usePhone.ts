import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(max-width: 639px)');

/** Is the staff area on a phone? There, lists are rows that open a sheet, as in a phone's own apps. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    (tell) => {
      const media = query();
      media.addEventListener('change', tell);
      return () => media.removeEventListener('change', tell);
    },
    () => query().matches,
  );
}

type CloseWatcher = { onclose: (() => void) | null; destroy: () => void };

/**
 * While `open`, the phone's own Back (and the Escape key) closes what is open
 * instead of leaving the screen. Browsers without CloseWatcher keep Escape only.
 */
export function useBackCloses(open: boolean, close: () => void) {
  // the latest `close`, so the watcher is made only when something opens
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const Watcher = (window as unknown as { CloseWatcher?: new () => CloseWatcher }).CloseWatcher;
    if (Watcher) {
      const watcher = new Watcher();
      watcher.onclose = () => latest.current();
      return () => watcher.destroy();
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && latest.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
}

const forms: (() => void)[] = [];

/** Closes the form that fills the section, if one is open (the arrow in the phone's header); true when it did */
export function closeForm(): boolean {
  const close = forms.at(-1);
  close?.();
  return close !== undefined;
}

/**
 * A form that takes the place of its section's list (an event, a photo): it opens
 * at its top, the phone's Back and the header's arrow close it, and the list
 * comes back where it was left.
 */
export function useFormScreen(open: boolean, close: () => void) {
  useBackCloses(open, close);
  const latest = useRef(close);
  latest.current = close;
  // where the list stood, read while it is still on the page
  const at = useRef(0);
  const was = useRef(false);
  if (open && !was.current) at.current = window.scrollY;
  was.current = open;
  useLayoutEffect(() => {
    if (!open) return;
    const back = at.current;
    const mine = () => latest.current();
    forms.push(mine);
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => {
      forms.splice(forms.indexOf(mine), 1);
      requestAnimationFrame(() => window.scrollTo({ top: back, behavior: 'instant' }));
    };
  }, [open]);
}

const REFRESH = 'bg-admin-refresh';

/** Ask the screen that is open to load its list again (pulling the page down on a phone) */
export const askRefresh = () => window.dispatchEvent(new Event(REFRESH));

/** Runs `load` whenever staff pull the page down */
export function useRefresh(load: () => unknown) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    const run = () => void latest.current();
    window.addEventListener(REFRESH, run);
    return () => window.removeEventListener(REFRESH, run);
  }, []);
}
