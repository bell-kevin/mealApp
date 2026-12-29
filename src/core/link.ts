// One recipe as a web address. The recipe is the part after the #, which a
// browser never sends to a server, so sharing needs none.

import { type Recipe, toRecipe } from './types.ts';

const toBase64 = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
}

export async function toLinkData(r: Recipe): Promise<string> {
  const short = { t: r.title, k: r.kind, f: r.from, s: r.serves, m: r.time, i: r.ingredients, p: r.steps, n: r.notes };
  const json = new TextEncoder().encode(JSON.stringify(short, (_, v) => (v === '' ? undefined : v)));
  return `1${toBase64(await through(json, new CompressionStream('deflate-raw')))}`;
}

const MOST = 200_000; // Far beyond any recipe; stops a link built to fill the memory.

/** The recipe in a link, with the id and dates the caller gives it, or null. */
export async function fromLinkData(data: string, id: string, now: number): Promise<Recipe | null> {
  if (!/^1[\w-]{8,60000}$/.test(data)) return null;
  try {
    const bytes = await through(fromBase64(data.slice(1)), new DecompressionStream('deflate-raw'));
    if (bytes.length > MOST) return null;
    const v = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    return toRecipe({ id, title: v.t, kind: v.k, from: v.f, serves: v.s, time: v.m, ingredients: v.i, steps: v.p, notes: v.n, pages: [], createdAt: now, updatedAt: now });
  } catch {
    return null;
  }
}
