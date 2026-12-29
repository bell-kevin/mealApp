// From photos to a filled-in recipe: loads the reader, reads each photo, and
// collects what a person should compare with the photo.

import { useSyncExternalStore } from 'react';
import { guessKind, parseRecipe, type Placed } from '../core/parse.ts';
import type { Recipe } from '../core/types.ts';
import { isHere, prepare, read, rest } from '../reader/index.ts';
import { inOrder, type Ordered } from '../reader/layout.ts';
import { HARD_TO_READ } from '../reader/read.ts';
import { addPhoto, draw, pictureOf } from './photos.ts';
import { drawer, saveDraft, startDraft } from './drawer.ts';
import { go } from '../ui/route.ts';

export interface Check {
  field: 'title' | 'ingredients' | 'steps';
  index: number;
  text: string;
  /** Pictures of the lines in question, cut out of the photo. */
  strips: string[];
  amount: boolean;
}

export interface ReadingState {
  phase: 'idle' | 'adding' | 'ask' | 'loading' | 'reading' | 'check' | 'hard' | 'failed';
  done: number;
  page: number;
  pages: string[];
  checks: Check[];
  recipe: Recipe | null;
  /** What went wrong, for the 'failed' screen. */
  problem: 'photo' | 'reader';
}

const idle: ReadingState = { phase: 'idle', done: 0, page: 0, pages: [], checks: [], recipe: null, problem: 'reader' };
let state = idle;
const listeners = new Set<() => void>();
function set(patch: Partial<ReadingState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const useReading = (): ReadingState =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );

const FRACTION = /[¼½¾⅓⅔⅛⅜⅝⅞]|\d\s?\/\s?\d/;

let run = 0;

function forget(): void {
  for (const c of state.checks) c.strips.forEach((s) => URL.revokeObjectURL(s));
}
export function stopReading(): void {
  run++;
  forget();
  state = idle;
  set({});
  rest();
}

/** Starts a recipe from photos of it. The photos are kept before anything is read. */
export async function startFromPhotos(files: Blob[]): Promise<void> {
  stopReading();
  const mine = run;
  set({ phase: 'adding' });
  const pages: string[] = [];
  for (const f of files) {
    try {
      pages.push(await addPhoto(f));
    } catch {
      // Told below if none of them could be opened.
    }
  }
  if (mine !== run) return;
  if (!pages.length) return set({ phase: 'failed', problem: 'photo' });
  await saveDraft(startDraft({ pages }));
  await readPages(pages);
}

/** Reads photos that are in the drawer already. */
export async function readPages(pages: string[]): Promise<void> {
  const mine = ++run;
  forget();
  set({ ...idle, pages, phase: (await isHere()) ? 'loading' : 'ask' });
  if (mine === run && state.phase === 'loading') await goOn();
}

/** After the person agreed to load the reader. */
export async function goOn(): Promise<void> {
  const mine = run;
  set({ phase: 'loading', done: 0 });
  const canvases: HTMLCanvasElement[] = [];
  const lines: (Ordered & { page: number })[] = [];
  const pages = [...state.pages];
  let sum = 0;
  let letters = 0;
  try {
    await prepare((done) => mine === run && set({ done }));
    for (let i = 0; i < pages.length; i++) {
      if (mine !== run) return;
      set({ phase: 'reading', page: i, done: 0 });
      let canvas = await pictureOf(pages[i]!);
      if (!canvas) continue;
      const reading = await read(canvas, (done) => mine === run && set({ done }));
      if (mine !== run) return;
      if (reading.turned) {
        // Keep the photo the right way up, too.
        canvas = draw(canvas, 4000, reading.turned);
        const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/jpeg', 0.88));
        if (blob) pages[i] = await addPhoto(blob);
      }
      canvases[i] = canvas;
      for (const l of inOrder(reading.lines)) {
        lines.push({ ...l, page: i });
        sum += l.score * l.text.length;
        letters += l.text.length;
      }
    }
  } catch {
    if (mine === run) set({ phase: 'failed', problem: 'reader' });
    return;
  }

  const parsed = parseRecipe(lines);
  const join = (list: Placed[]) => list.map((p) => p.text).join('\n');
  const base = drawer().draft?.recipe ?? startDraft().recipe;
  const kind = base.kind ?? guessKind(base.title.trim() || parsed.title);
  const recipe: Recipe = {
    ...base,
    ...(kind ? { kind } : {}),
    pages,
    title: base.title.trim() || parsed.title,
    from: base.from || parsed.from,
    serves: base.serves || parsed.serves,
    time: base.time || parsed.time,
    ingredients: join(parsed.ingredients),
    steps: join(parsed.steps),
    notes: [base.notes.trim(), join(parsed.notes)].filter(Boolean).join('\n'),
  };

  const checks: Check[] = [];
  const consider = async (field: Check['field'], index: number, text: string, from: number[]) => {
    // Fractions are the smallest print on a card and what a recipe can least
    // get wrong, so each one is shown, even where the reader was sure.
    const doubted = from.filter((i) => {
      const line = lines[i];
      return line && (line.doubt === 'amount' || FRACTION.test(line.text) || (line.doubt === 'words' && (field !== 'steps' || line.score < 0.85)));
    });
    if (!doubted.length) return;
    const strips = await Promise.all(doubted.map((i) => strip(canvases[lines[i]!.page]!, lines[i]!)));
    checks.push({ field, index, text, strips, amount: doubted.some((i) => lines[i]!.doubt === 'amount' || FRACTION.test(lines[i]!.text)) });
  };
  if (!base.title.trim() && parsed.titleFrom.some((i) => lines[i]!.doubt === 'words')) await consider('title', 0, parsed.title, parsed.titleFrom);
  for (const [i, p] of parsed.ingredients.entries()) await consider('ingredients', i, p.text, p.from);
  for (const [i, p] of parsed.steps.entries()) await consider('steps', i, p.text, p.from);
  if (mine !== run) return;
  rest();
  const hard = letters < 12 || sum / letters < HARD_TO_READ;
  set({ recipe, checks, pages, phase: hard ? 'hard' : 'check' });
  if (!hard && !checks.length) await finish();
}

/** One line of the photo, straightened, a little larger than the words. */
async function strip(canvas: HTMLCanvasElement, line: Ordered): Promise<string> {
  const { cx, cy, ux, uy, w, h } = line.box;
  const scale = Math.min(2, 60 / h, 900 / w);
  const out = document.createElement('canvas');
  out.width = Math.round((w + h) * scale);
  out.height = Math.round(h * 1.5 * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.scale(scale, scale);
  ctx.rotate(-Math.atan2(uy, ux));
  ctx.drawImage(canvas, -cx, -cy);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
  return blob ? URL.createObjectURL(blob) : '';
}

export function correct(at: number, text: string): void {
  set({ checks: state.checks.map((c, i) => (i === at ? { ...c, text } : c)) });
}

/** Puts what was read, with the corrections, into the unsaved recipe. */
export async function finish(): Promise<void> {
  const { recipe, checks } = state;
  if (!recipe) return;
  const r = { ...recipe };
  const lines = { ingredients: r.ingredients.split('\n'), steps: r.steps.split('\n') };
  for (const c of checks) {
    if (c.field === 'title') r.title = c.text.trim();
    else lines[c.field][c.index] = c.text.trim();
  }
  r.ingredients = lines.ingredients.filter(Boolean).join('\n');
  r.steps = lines.steps.filter(Boolean).join('\n');
  await toForm(r);
}

/** Goes on to the form, in place of the reading screen. */
async function toForm(recipe: Recipe): Promise<void> {
  const isNew = drawer().draft?.isNew ?? true;
  await saveDraft({ recipe, isNew });
  stopReading();
  if (window.location.hash === '#/photo') go(isNew ? 'new' : `edit/${recipe.id}`, true);
}

/** The photo alone is the recipe. Only a name is still needed. */
export async function keepPhotoOnly(): Promise<void> {
  const { pages } = state;
  const base = drawer().draft?.recipe ?? startDraft().recipe;
  await toForm({ ...base, pages: pages.length ? pages : base.pages });
}
