import { useSyncExternalStore } from 'react';

export interface Toast {
  text: string;
  action?: { label: string; run: () => void };
}
let toast: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export function showToast(text: string, action?: Toast['action']): void {
  toast = action ? { text, action } : { text };
  clearTimeout(timer);
  timer = setTimeout(hideToast, action ? 9000 : 4000);
  tell();
}
export function hideToast(): void {
  toast = null;
  tell();
}
export const useToast = (): Toast | null =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toast
  );
