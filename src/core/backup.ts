// A backup is an ordinary zip: recipes.json, the photos, and every recipe as a
// plain text file, so the recipes can be read without this app.

import { linesOf, type Photo, type Recipe, toRecipe } from './types.ts';
import { makeZip, readZip, type ZipFile } from './zip.ts';

export function asText(r: Recipe): string {
  const facts = [r.from && `From: ${r.from}`, r.serves && `Serves: ${r.serves}`, r.time && `Time: ${r.time}`].filter(Boolean);
  const blocks = [
    [r.title, ...facts].join('\n'),
    r.ingredients.trim() && `INGREDIENTS\n${linesOf(r.ingredients).join('\n')}`,
    r.steps.trim() &&
      `STEPS\n${linesOf(r.steps)
        .map((s, i) => `${i + 1}. ${s}`)
        .join('\n')}`,
    r.notes.trim() && `NOTES\n${r.notes.trim()}`,
  ];
  return blocks.filter(Boolean).join('\n\n') + '\n';
}

export const fileName = (title: string): string =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w -]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'Recipe';

export async function makeBackup(recipes: Recipe[], photos: Photo[], now = new Date()): Promise<Uint8Array[]> {
  const files: ZipFile[] = [];
  const text = (s: string) => new TextEncoder().encode(s);
  const pictures = photos.map((p) => ({ id: p.id, width: p.width, height: p.height, type: p.blob.type }));
  files.push({ name: 'recipes.json', data: text(JSON.stringify({ app: 'recipe-drawer', version: 1, savedAt: now.toISOString(), recipes, photos: pictures }, null, 1)) });
  files.push({
    name: 'Read me.txt',
    data: text(
      'This is a backup of the recipes in Recipe Drawer.\n\nTo bring them back, open https://bell-kevin.github.io/recipe-drawer/ on any phone or computer, go to Backup, and choose this file as it is, still zipped.\n\nThe "recipes" folder holds each one as plain text, which opens anywhere.\n'
    ),
  });
  const taken = new Set<string>();
  for (const r of recipes) {
    const base = fileName(r.title);
    let name = base;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} ${i}`;
    taken.add(name.toLowerCase());
    files.push({ name: `recipes/${name}.txt`, data: text(asText(r)) });
  }
  for (const p of photos) files.push({ name: `photos/${p.id}.${p.blob.type === 'image/png' ? 'png' : 'jpg'}`, data: new Uint8Array(await p.blob.arrayBuffer()) });
  return makeZip(files, now);
}

export interface Backup {
  recipes: Recipe[];
  photos: Photo[];
}

/** Reads a backup, or null if the file is something else. */
export async function readBackup(file: Uint8Array): Promise<Backup | null> {
  let files: ZipFile[];
  try {
    files = await readZip(file);
  } catch {
    return null;
  }
  // Some file managers wrap everything in a folder when they zip it again.
  const index = files.find((f) => /(?:^|\/)recipes\.json$/.test(f.name));
  if (!index) return null;
  let data: { app?: unknown; recipes?: unknown; photos?: unknown };
  try {
    data = JSON.parse(new TextDecoder().decode(index.data));
  } catch {
    return null;
  }
  if (data.app !== 'recipe-drawer' || !Array.isArray(data.recipes)) return null;
  const recipes = data.recipes.map(toRecipe).filter((r) => r !== null);
  const sizes = new Map((Array.isArray(data.photos) ? data.photos : []).map((p: { id?: string; width?: number; height?: number }) => [p.id, p]));
  const photos: Photo[] = [];
  for (const f of files) {
    const m = f.name.match(/(?:^|\/)photos\/([\w-]+)\.(jpg|png)$/);
    if (!m) continue;
    const size = sizes.get(m[1]!);
    photos.push({ id: m[1]!, blob: new Blob([f.data as BlobPart], { type: m[2] === 'png' ? 'image/png' : 'image/jpeg' }), width: Number(size?.width) || 0, height: Number(size?.height) || 0 });
  }
  return { recipes, photos };
}

export interface Merge {
  put: Recipe[];
  added: number;
  updated: number;
  same: number;
}

/** What restoring changes: a recipe that is newer on this device stays as it is. */
export function mergeBackup(here: Recipe[], backup: Recipe[]): Merge {
  const mine = new Map(here.map((r) => [r.id, r]));
  const m: Merge = { put: [], added: 0, updated: 0, same: 0 };
  for (const r of backup) {
    const old = mine.get(r.id);
    if (!old) m.added++;
    else if (r.updatedAt > old.updatedAt) m.updated++;
    else {
      m.same++;
      continue;
    }
    m.put.push(r);
  }
  return m;
}
