// The address after the # says which screen is open, so the phone's Back button
// and a bookmark both do what people expect.

import { useSyncExternalStore } from 'react';

export type Route =
  | { screen: 'home' }
  | { screen: 'recipe'; id: string }
  | { screen: 'cook'; id: string; by: number }
  | { screen: 'edit'; id: string }
  | { screen: 'new' }
  | { screen: 'paste' }
  | { screen: 'photo' }
  | { screen: 'shopping' }
  | { screen: 'backup' }
  | { screen: 'shared' }
  | { screen: 'get'; data: string };

function parse(hash: string): Route {
  const [screen = '', rest = '', more = ''] = hash.replace(/^#\/?/, '').split('/');
  switch (screen) {
    case 'recipe':
    case 'edit':
      return { screen, id: rest };
    case 'cook':
      return { screen, id: rest, by: Math.min(20, Math.max(0.05, Number(more) || 1)) };
    case 'get':
      return { screen, data: rest };
    case 'new':
    case 'paste':
    case 'photo':
    case 'shopping':
    case 'backup':
    case 'shared':
      return { screen };
    default:
      return { screen: 'home' };
  }
}

let route = parse(window.location.hash);
const listeners = new Set<() => void>();
function look(): void {
  route = parse(window.location.hash);
  listeners.forEach((l) => l());
}
window.addEventListener('popstate', look);
window.addEventListener('hashchange', look);
export const useRoute = (): Route =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => route
  );

/** Marks a screen that was opened from within the app, so Back has somewhere to go. */
const INSIDE = 'inside';

export function go(to: string, replace = false): void {
  const next = `#/${to}`;
  if (next === window.location.hash) return;
  if (replace) window.history.replaceState(window.history.state, '', next);
  else window.history.pushState(INSIDE, '', next);
  look();
}
export function goBack(otherwise = ''): void {
  if (window.history.state === INSIDE) window.history.back();
  else go(otherwise, true);
}
