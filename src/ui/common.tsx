import { type ReactNode, useEffect, useRef, useState } from 'react';
import { splitLine } from '../core/amounts.ts';
import { clock } from '../core/timers.ts';
import type { Recipe } from '../core/types.ts';
import { usePhoto } from '../store/photos.ts';
import { Drawing, Icon } from './icons.tsx';
import { goBack } from './route.ts';
import { stopTimer, useTimers } from './timers.ts';
import { hideToast, useToast } from './toast.ts';

export function TopBar({ title, back = '', children }: { title: string; back?: string; children?: ReactNode }) {
  return (
    <header className="bar">
      <button className="round" onClick={() => goBack(back)} aria-label="Back">
        <Icon name="back" />
      </button>
      <h1 className="bar-title">{title}</h1>
      <div className="bar-end">{children}</div>
    </header>
  );
}

/** A panel that slides up from the bottom. The phone's Back button closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="round" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Photo({ id, small = false, alt, className = '' }: { id: string; small?: boolean; alt: string; className?: string }) {
  const url = usePhoto(id, small);
  return url ? <img className={className} src={url} alt={alt} /> : <span className={`photo-wait ${className}`} aria-hidden="true" />;
}

/** The front of a recipe: its photo, or a card in the color of its kind. */
export function Face({ recipe }: { recipe: Recipe }) {
  if (recipe.dish) return <Photo id={recipe.dish} small alt="" className="face" />;
  if (recipe.pages[0] && !recipe.ingredients.trim()) return <Photo id={recipe.pages[0]} small alt="" className="face face-page" />;
  return (
    <span className="face face-card" data-kind={recipe.kind ?? 'Any'}>
      <Drawing kind={recipe.kind} />
    </span>
  );
}

/** An ingredient with its amount in bold. */
export function Ingredient({ line }: { line: string }) {
  const { amount, rest } = splitLine(line);
  return amount ? (
    <span>
      <b>{amount}</b>
      {/^[a-z]/i.test(line.slice(amount.length)) ? '' : ' '}
      {rest}
    </span>
  ) : (
    <span>{line}</span>
  );
}

/** A photo at full size. A tap makes it bigger, two fingers do too. */
export function PhotoView({ ids, start = 0, alt, onClose }: { ids: string[]; start?: number; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(start);
  const [big, setBig] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="viewer"
      aria-label={alt}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className={`viewer-scroll${big ? ' is-big' : ''}`}>
        <button className="viewer-photo" onClick={() => setBig(!big)} aria-label={big ? 'Make the photo smaller' : 'Make the photo bigger'}>
          <Photo key={ids[at]} id={ids[at]!} alt={alt} />
        </button>
      </div>
      <button className="round viewer-close" onClick={onClose} aria-label="Close">
        <Icon name="close" />
      </button>
      {ids.length > 1 && (
        <div className="viewer-turns">
          <button className="round" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label="Previous photo">
            <Icon name="back" />
          </button>
          <span>
            {at + 1} of {ids.length}
          </span>
          <button className="round" disabled={at === ids.length - 1} onClick={() => setAt(at + 1)} aria-label="Next photo">
            <Icon name="next" />
          </button>
        </div>
      )}
    </dialog>
  );
}

export function Toasts() {
  const toast = useToast();
  return (
    <div className="toasts" role="status">
      {toast && (
        <div className="toast">
          <span>{toast.text}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action!.run();
                hideToast();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TimerStrip() {
  const { timers, now } = useTimers();
  if (!timers.length) return null;
  return (
    <ul className="timers" aria-label="Timers">
      {timers.map((t) => (
        <li key={t.id} className={t.ringing ? 'timer is-ringing' : 'timer'} role={t.ringing ? 'alert' : undefined}>
          <Icon name="timer" />
          <b>{t.ringing ? 'Time’s up' : clock((t.end - now) / 1000)}</b>
          <span className="timer-label">{t.label}</span>
          <button onClick={() => stopTimer(t.id)}>{t.ringing ? 'Stop' : 'Cancel'}</button>
        </li>
      ))}
    </ul>
  );
}

/** Keeps the screen on while `on`, where the browser can. */
export function useScreenOn(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (over) void l.release();
          else lock = l;
        },
        () => undefined // Low battery: the phone says no.
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [on]);
}

export const dayOf = (at: Date): string => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
export const readDay = (day: string): string => new Date(`${day}T12:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
