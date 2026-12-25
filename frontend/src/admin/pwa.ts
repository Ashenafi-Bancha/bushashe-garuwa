import { useEffect, useState, useSyncExternalStore } from 'react';
import { installOffer, onInstallOffer, setInstallOffer } from '../lib/installPrompt';

/**
 * The staff area as an app staff can install on their phone or computer: its own
 * manifest, icon and colour, a service worker for /admin only (public/admin-sw.js),
 * the browser's offer to install it (kept in lib/installPrompt.ts, so every screen
 * sees the same one), and whether there is a connection.
 */

/** Points a <link> or <meta> in the head at a new value, making it if it is not there */
function setHead(selector: string, make: () => HTMLElement, attr: string, value: string) {
  let tag = document.head.querySelector<HTMLElement>(selector);
  if (!tag) {
    tag = make();
    document.head.appendChild(tag);
  }
  tag.setAttribute(attr, value);
}

const link = (rel: string) => () => Object.assign(document.createElement('link'), { rel });
const meta = (name: string) => () => Object.assign(document.createElement('meta'), { name });

/** Is the staff area running as the installed app? */
const runningInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhones and iPads install from the browser's Share menu instead of a button */
const isAppleMobile = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** The staff app's own identity, in place of the public website's; called once, from AdminApp */
export function useStaffIdentity() {
  useEffect(() => {
    setHead('link[rel="manifest"]', link('manifest'), 'href', '/admin.webmanifest');
    setHead('meta[name="theme-color"]', meta('theme-color'), 'content', '#24603B');
    setHead('link[rel="apple-touch-icon"]', link('apple-touch-icon'), 'href', '/staff/apple-touch-icon.png');
    setHead('meta[name="apple-mobile-web-app-capable"]', meta('apple-mobile-web-app-capable'), 'content', 'yes');
    setHead('meta[name="mobile-web-app-capable"]', meta('mobile-web-app-capable'), 'content', 'yes');
    setHead('meta[name="apple-mobile-web-app-title"]', meta('apple-mobile-web-app-title'), 'content', 'BG Staff');
    // the green header reaches up behind the phone's clock, like an app's
    setHead('meta[name="apple-mobile-web-app-status-bar-style"]', meta('apple-mobile-web-app-status-bar-style'), 'content', 'black-translucent');
    setHead('meta[name="viewport"]', meta('viewport'), 'content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');

    // only in the built site: while developing, a service worker would keep old code around
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' }).catch(() => {
        // the staff area works the same without it
      });
    }
  }, []);
}

export function useStaffApp() {
  const offer = useSyncExternalStore(onInstallOffer, installOffer);
  const [installed, setInstalled] = useState(runningInstalled);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const onInstalled = () => {
      setInstalled(true);
      setInstallOffer(null);
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  /** Opens the browser's own install question; true when it was accepted */
  const install = async (): Promise<boolean> => {
    if (!offer) return false;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // an offer can be used only once
    setInstallOffer(null);
    if (outcome === 'accepted') setInstalled(true);
    return outcome === 'accepted';
  };

  return {
    online,
    installed,
    /** the browser offers a one-tap install */
    canInstall: !installed && offer !== null,
    /** on iPhone and iPad: explain the Share menu instead */
    appleHint: !installed && offer === null && isAppleMobile(),
    install,
  };
}

export type StaffApp = ReturnType<typeof useStaffApp>;

/** The number on the installed app's icon: how many things wait for an answer */
export function setAppBadge(count: number) {
  const badge = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  void (count > 0 ? badge.setAppBadge?.(count) : badge.clearAppBadge?.())?.catch(() => undefined);
}
