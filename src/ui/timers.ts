// Kitchen timers. They hold the moment they ring, not a count, so they are
// right again after the phone was locked or the page was reloaded.

import { useSyncExternalStore } from 'react';

export interface Timer {
  id: number;
  label: string;
  recipe: string;
  end: number;
  ringing: boolean;
}

const KEY = 'recipe-drawer-timers';
let timers: Timer[] = [];
try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (Array.isArray(saved)) timers = (saved as Timer[]).filter((t) => typeof t.end === 'number' && t.end > Date.now() - 600_000);
} catch {
  // No storage: timers last as long as the page.
}
let now = Date.now();
let view = { timers, now };
const listeners = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;
let audio: AudioContext | null = null;

function tell(): void {
  view = { timers, now };
  listeners.forEach((l) => l());
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(timers));
  } catch {
    // Nothing to do about it.
  }
}

function beep(): void {
  if (!audio || audio.state !== 'running') return;
  for (const [i, tone] of [880, 1108, 1318].entries()) {
    const at = audio.currentTime + i * 0.18;
    const sound = audio.createOscillator();
    const volume = audio.createGain();
    sound.frequency.value = tone;
    sound.type = 'triangle';
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.17);
    sound.connect(volume).connect(audio.destination);
    sound.start(at);
    sound.stop(at + 0.18);
  }
}

let lastBeep = 0;
function tick(): void {
  now = Date.now();
  if (timers.some((t) => !t.ringing && t.end <= now)) {
    timers = timers.map((t) => (t.end <= now ? { ...t, ringing: true } : t));
    save();
  }
  // Rings for two minutes, then only shows.
  if (timers.some((t) => t.ringing && now - t.end < 120_000) && now - lastBeep > 1600) {
    lastBeep = now;
    beep();
    navigator.vibrate?.([250, 120, 250]);
  }
  if (!timers.length) {
    clearInterval(clock);
    clock = undefined;
  }
  tell();
}
function wind(): void {
  if (timers.length) clock ??= setInterval(tick, 250);
}
wind();

export function startTimer(label: string, seconds: number, recipe: string): void {
  // Browsers allow sound only after a tap, and this is one.
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // It still shows and shakes.
  }
  now = Date.now();
  timers = [...timers, { id: now, label, recipe, end: now + seconds * 1000, ringing: false }];
  save();
  wind();
  tell();
}
export function stopTimer(id: number): void {
  timers = timers.filter((t) => t.id !== id);
  save();
  tell();
}
export const useTimers = (): { timers: Timer[]; now: number } =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => view
  );
