// The offline copy, newer versions of the app, and installing it.

import { useSyncExternalStore } from 'react';

interface State {
  /** Set when a newer version is ready and waiting. */
  update: (() => void) | null;
  /** Set when the browser offers to put the app on the home screen. */
  install: (() => Promise<void>) | null;
}
let state: State = { update: null, install: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useOffline = (): State => useSyncExternalStore(subscribe, () => state);

/**
 * For its first few minutes the site was at /mealApp/. A browser that opened it
 * there still has that offline copy, which would never get another update. The
 * recipes need no moving: both addresses share one drawer.
 */
async function letGoOfOldAddress(): Promise<void> {
  const old = new URL('../mealApp/', window.location.href.split('#')[0]).href;
  const copy = await navigator.serviceWorker.getRegistration(old);
  if (copy?.scope === old) await copy.unregister();
}

export function keepOfflineCopy(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void letGoOfOldAddress().catch(() => undefined);
  const openedAt = Date.now();
  let touched = false;
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (touched = true), { capture: true, once: true });

  const ready = (worker: ServiceWorker) => {
    const apply = () => {
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
      worker.postMessage('use-new-version');
    };
    // Just opened and not touched yet: nobody notices a reload.
    if (!touched && Date.now() - openedAt < 4000) apply();
    else set({ update: apply });
  };
  const follow = (worker: ServiceWorker | null, registration: ServiceWorkerRegistration) => {
    worker?.addEventListener('statechange', () => {
      // The very first copy takes over by itself, and may have done so by now.
      // A later one waits behind the copy that is in use.
      const { active } = registration;
      if (worker.state === 'installed' && active && active !== worker) ready(worker);
    });
  };
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      if (registration.waiting && registration.active) ready(registration.waiting);
      follow(registration.installing, registration);
      registration.addEventListener('updatefound', () => follow(registration.installing, registration));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
      });
    })
    .catch(() => undefined); // No signal, or a browser that doesn't allow it.
}

interface InstallEvent extends Event {
  prompt(): Promise<void>;
}
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  set({
    install: async () => {
      set({ install: null });
      await (event as InstallEvent).prompt();
    },
  });
});

export const isInstalled = (): boolean => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isApple = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** DuckDuckGo's flame button clears what sites keep, recipes included. */
export const isDuck = (): boolean => /\b(?:DuckDuckGo|Ddg)\//i.test(navigator.userAgent);
