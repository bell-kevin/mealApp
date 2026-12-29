// What the screens see of the drawer. Everything is written to the database
// before it shows as saved.

import { useSyncExternalStore } from 'react';
import { mergeBackup, type Backup, type Merge } from '../core/backup.ts';
import type { ShoppingItem } from '../core/shopping.ts';
import { addToList } from '../core/shopping.ts';
import { blankRecipe, type Recipe } from '../core/types.ts';
import { OURS } from '../examples.ts';
import * as db from './db.ts';
import { newId } from './id.ts';
import { thumbOf } from './photos.ts';

export interface Draft {
  recipe: Recipe;
  /** False when it changes a recipe that is already in the drawer. */
  isNew: boolean;
}
export interface LastBackup {
  at: number;
  recipes: number;
}

interface State {
  ready: boolean;
  /** This browser can't keep anything, so recipes would be gone when it closes. */
  broken: boolean;
  recipes: Recipe[];
  shopping: ShoppingItem[];
  draft: Draft | null;
  lastBackup: LastBackup | null;
  /** When the reminder to save a backup was last waved away. */
  laterAt: number;
}

let state: State = { ready: false, broken: false, recipes: [], shopping: [], draft: null, lastBackup: null, laterAt: 0 };
const listeners = new Set<() => void>();
function set(patch: Partial<State>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useDrawer = (): State => useSyncExternalStore(subscribe, () => state);
export const drawer = (): State => state;

/** Counts writes, so that a reading taken in the middle of one isn't used. */
let writes = 0;
let writing = 0;

export async function load(): Promise<void> {
  const before = writes;
  try {
    const [recipes, shopping, draft, lastBackup, laterAt] = await Promise.all([
      db.allRecipes(),
      db.getMeta<ShoppingItem[]>('shopping'),
      db.getMeta<Draft>('draft'),
      db.getMeta<LastBackup>('lastBackup'),
      db.getMeta<number>('laterAt'),
    ]);
    if (writing || writes !== before) return load();
    set({ ready: true, broken: false, recipes, shopping: shopping ?? [], draft: draft ?? null, lastBackup: lastBackup ?? null, laterAt: laterAt ?? 0 });
  } catch {
    set({ ready: true, broken: true });
  }
}

/** Another tab or the installed app may have changed the drawer meanwhile. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.ready && !state.broken) void load();
});

async function keep(work: () => Promise<unknown>): Promise<void> {
  if (state.broken) return; // The page already says so, loudly.
  writes++;
  writing++;
  try {
    await work();
  } finally {
    writing--;
  }
}

/** Asks the browser not to clear the drawer by itself when space runs low. */
async function askToKeep(): Promise<void> {
  try {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.();
  } catch {
    // Some browsers have no such promise to give.
  }
}

const put = (list: Recipe[], r: Recipe) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r]);

export async function saveRecipe(recipe: Recipe, fromDraft = false): Promise<void> {
  const r = { ...recipe, updatedAt: Date.now() };
  await keep(() => db.write([r], [], fromDraft ? { draft: undefined } : {}));
  set({ recipes: put(state.recipes, r), ...(fromDraft ? { draft: null } : {}) });
  void askToKeep();
}

const photosOf = (r: Recipe) => [...r.pages, ...(r.dish ? [r.dish] : [])];

/** Takes a recipe out. Its photos stay for now, so this can be undone. */
export async function removeRecipe(id: string): Promise<Recipe | null> {
  const r = state.recipes.find((x) => x.id === id) ?? null;
  await keep(() => db.removeRecipe(id));
  set({ recipes: state.recipes.filter((x) => x.id !== id) });
  return r;
}
export async function putBack(r: Recipe): Promise<void> {
  await keep(() => db.write([r]));
  set({ recipes: put(state.recipes, r) });
}

/**
 * Clears photos that no recipe uses any more. Only ones from before today: a
 * new one may belong to a recipe that is being written this very moment.
 */
export async function tidy(): Promise<void> {
  if (state.broken || !state.ready) return;
  const used = new Set([...state.recipes, ...(state.draft ? [state.draft.recipe] : [])].flatMap(photosOf));
  const loose = (await db.photoIds()).filter((id) => !used.has(id));
  const old: string[] = [];
  for (const id of loose) if ((await db.photoAge(id)) > 86_400_000) old.push(id);
  if (old.length) await db.removePhotos(old);
}

export async function saveDraft(draft: Draft | null): Promise<void> {
  set({ draft });
  await keep(() => db.setMeta('draft', draft ?? undefined));
}
export function startDraft(over: Partial<Recipe> = {}): Draft {
  return { recipe: { ...blankRecipe(newId(), Date.now()), ...over }, isNew: true };
}

export async function setShopping(shopping: ShoppingItem[]): Promise<void> {
  set({ shopping });
  await keep(() => db.setMeta('shopping', shopping));
}
export const addShopping = (lines: string[], recipe: string) => setShopping(addToList(state.shopping, lines, recipe, newId));

export async function noteBackup(): Promise<void> {
  const lastBackup = { at: Date.now(), recipes: state.recipes.length };
  set({ lastBackup });
  await keep(() => db.setMeta('lastBackup', lastBackup));
}
export async function backupLater(): Promise<void> {
  set({ laterAt: Date.now() });
  await keep(() => db.setMeta('laterAt', Date.now()));
}

export async function restore(backup: Backup): Promise<Merge> {
  const merge = mergeBackup(state.recipes, backup.recipes);
  const wanted = new Set(merge.put.flatMap(photosOf));
  const photos: db.NewPhoto[] = [];
  for (const photo of backup.photos) if (wanted.has(photo.id)) photos.push({ photo, thumb: await thumbOf(photo.blob) });
  const have = new Set(photos.map((p) => p.photo.id));
  // A photo missing from the file is dropped rather than shown as a hole.
  const recipes = merge.put.map((r) => {
    const { dish, ...rest } = r;
    return { ...rest, pages: r.pages.filter((p) => have.has(p)), ...(dish && have.has(dish) ? { dish } : {}) };
  });
  await keep(() => db.write(recipes, photos));
  set({ recipes: recipes.reduce(put, state.recipes) });
  void askToKeep();
  return merge;
}

/** Recipes added or changed since the last backup. */
export const notBackedUp = (s: State): number => s.recipes.filter((r) => r.updatedAt > (s.lastBackup?.at ?? 0) && r.from !== OURS).length;
