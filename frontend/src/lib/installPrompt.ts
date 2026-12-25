/**
 * The browser says once, early, that the staff area can be installed
 * (`beforeinstallprompt`). The staff code is loaded after the page, so main.tsx
 * starts listening here at once and `admin/pwa.ts` picks the offer up.
 */
export type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();

export const installOffer = () => offer;

export function setInstallOffer(next: InstallPrompt | null) {
  offer = next;
  listeners.forEach((tell) => tell());
}

export function onInstallOffer(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Only the staff area is an app to install; the public website's visitors are not asked */
export function listenForInstallOffer() {
  if (!window.location.pathname.startsWith('/admin')) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    setInstallOffer(event as InstallPrompt);
  });
}
