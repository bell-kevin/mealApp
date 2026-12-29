// Finds the lines of text in a photo and reads them. Two small neural networks
// do the work: one marks where the lines are, the other reads one line.
//
// The line reader is weak on exactly what a recipe can't get wrong: it takes
// ¼, ⅓, ⅔ and ⅛ for ½, or drops the fraction and turns 1½ into 1. So every
// fraction gets a second look: its top and its bottom are cut out, enlarged and
// read as digits. What stays doubtful is marked, for a person to check.

import { splitLine, unlikely } from '../core/amounts.ts';
import { type Box, boxesFrom, cutLine, forFinding, inkOf, type Picture, type Tensor, turn } from './picture.ts';

export interface Output {
  data: Float32Array;
  dims: readonly number[];
}
export interface Models {
  find(input: Tensor): Promise<Output>;
  read(input: Tensor): Promise<Output>;
  /** What the reader's classes mean. Class 0 is "nothing", the last one a space. */
  characters: string[];
}

/** Why a line should be compared with the photo. */
export type Doubt = 'amount' | 'words';

export interface ReadLine {
  text: string;
  /** How sure the reader is, from 0 to 1. */
  score: number;
  box: Box;
  doubt?: Doubt;
}

export interface Reading {
  lines: ReadLine[];
  /** Quarter turns clockwise that made the text upright. */
  turned: number;
  score: number;
}

const HEIGHT = 48;
const COMMON: Record<string, string> = { '1/4': '¼', '1/2': '½', '3/4': '¾', '1/3': '⅓', '2/3': '⅔', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };

interface Char {
  c: string;
  /** Where in the 48 pixel high line it was read. */
  x: number;
  p: number;
}

function decode(out: Output, characters: string[], width: number): Char[] {
  const steps = out.dims[1]!;
  const classes = out.dims[2]!;
  const step = width / steps;
  const chars: Char[] = [];
  let last = 0;
  for (let t = 0; t < steps; t++) {
    let k = 0;
    let p = -1;
    for (let i = 0, o = t * classes; i < classes; i++) if (out.data[o + i]! > p) [k, p] = [i, out.data[o + i]!];
    if (k && k !== last) chars.push({ c: characters[k - 1] ?? ' ', x: (t + 0.5) * step, p });
    last = k;
  }
  return chars;
}

/** A piece of ink, in pixels of the enlarged line (two for each of the line's 48). */
interface Piece {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  size: number;
}
const ZOOM = 2;
const REACH = 1.3;

/** The separate pieces of ink on a line, without the card's ruled lines. */
function piecesOf(cut: Tensor): { pieces: Piece[]; ink: Uint8Array } {
  const { w, h, on } = inkOf(cut);
  // A ruled line is ink nearly all the way across. Letters standing on it keep
  // their own ink, because only thin rows are cleared.
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) n += on[y * w + x]!;
    if (n > w * 0.75) for (let x = 0; x < w; x++) if (!(on[(y - 3) * w + x] && on[(y + 3) * w + x])) on[y * w + x] = 0;
  }
  const ink = on.slice();
  const pieces: Piece[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!on[s]) continue;
    const p: Piece = { x0: w, x1: 0, y0: h, y1: 0, size: 0 };
    on[s] = 0;
    stack.push(s);
    while (stack.length) {
      const q = stack.pop()!;
      const y = (q / w) | 0;
      const x = q - y * w;
      p.size++;
      p.x0 = Math.min(p.x0, x);
      p.x1 = Math.max(p.x1, x);
      p.y0 = Math.min(p.y0, y);
      p.y1 = Math.max(p.y1, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const r = ny * w + nx;
          if (on[r]) {
            on[r] = 0;
            stack.push(r);
          }
        }
    }
    if (p.size >= 12) pieces.push(p);
  }
  return { pieces: pieces.sort((a, b) => a.x0 - b.x0), ink };
}

interface Pair {
  top: Piece;
  bottom: Piece;
  x0: number;
  x1: number;
}

/** Two small pieces that stand like the top and the bottom of a fraction. */
function pairsIn(pieces: Piece[]): Pair[] {
  const pairs: Pair[] = [];
  const tall = (p: Piece) => p.y1 - p.y0 + 1;
  const wide = (p: Piece) => p.x1 - p.x0 + 1;
  for (const top of pieces)
    for (const bottom of pieces) {
      if (top === bottom) continue;
      const full = bottom.y1 - top.y0 + 1;
      const a = tall(top) / full;
      const b = tall(bottom) / full;
      if (full < HEIGHT * ZOOM * 0.36 || a < 0.26 || b < 0.26 || a > 0.68 || b > 0.68 || a / b > 1.7 || b / a > 1.7) continue;
      if (top.y0 > bottom.y0 - full * 0.25 || top.y1 > bottom.y1 - full * 0.25) continue;
      if (wide(top) > full * 0.75 || wide(bottom) > full * 0.75) continue;
      const shift = (bottom.x0 + bottom.x1 - top.x0 - top.x1) / 2 / full;
      const stacked = Math.abs(shift) < 0.22 && bottom.y0 > top.y1;
      const diagonal = shift >= 0.22 && shift < 1.05 && bottom.x1 - top.x0 < full * 1.7;
      if (!stacked && !diagonal) continue;
      // The slash or the bar between them, unless the ink ran together.
      const x0 = Math.min(top.x0, bottom.x0);
      const x1 = Math.max(top.x1, bottom.x1);
      const between = pieces.some((p) => p !== top && p !== bottom && p.x0 >= x0 - full * 0.25 && p.x1 <= x1 + full * 0.25 && (stacked ? p.y0 > top.y0 && p.y1 < bottom.y1 && wide(p) > tall(p) * 1.5 : tall(p) > full * 0.6));
      if (!between && !(stacked && (a > 0.5 || b > 0.5))) continue;
      pairs.push({ top, bottom, x0, x1 });
    }
  return pairs;
}

async function digitIn(img: Picture, box: Box, models: Models, digits: [string, number][]): Promise<[string, number]> {
  const out = await models.read(cutLine(img, box, HEIGHT));
  const [, steps, classes] = out.dims as [number, number, number];
  let best: [string, number] = ['', 0];
  for (const [d, k] of digits) for (let t = 0; t < steps; t++) if (out.data[t * classes + k]! > best[1]) best = [d, out.data[t * classes + k]!];
  return best;
}

type Region = Pick<Piece, 'x0' | 'x1' | 'y0' | 'y1'>;

/** Reads the top and the bottom of a fraction as digits. */
async function readFraction(img: Picture, line: Box, cut: Tensor, top: Region, bottom: Region, models: Models): Promise<{ text: string; sure: number } | null> {
  const digits = ['1', '2', '3', '4', '5', '7', '8'].map((d): [string, number] => [d, models.characters.indexOf(d) + 1]);
  const [, , H, W] = cut.dims;
  const kx = line.w / W;
  const ky = line.h / H;
  const part = (r: Region): Box => {
    const h = (r.y1 - r.y0 + 1) * 1.5 * ky;
    const u = ((r.x0 + r.x1 + 1) / 2 - W / 2) * kx;
    const v = ((r.y0 + r.y1 + 1) / 2 - H / 2) * ky;
    return { ...line, cx: line.cx + line.ux * u - line.uy * v, cy: line.cy + line.uy * u + line.ux * v, w: Math.max((r.x1 - r.x0 + 1) * kx, h * 0.9), h };
  };
  const [n, pn] = await digitIn(img, part(top), models, digits);
  const [d, pd] = await digitIn(img, part(bottom), models, digits);
  const glyph = COMMON[`${n}/${d}`];
  return glyph ? { text: glyph, sure: Math.min(pn, pd) } : null;
}

const FRACTIONS = /[¼½¾⅓⅔⅛²³]/;

/** For a fraction that is one piece of ink: tries it as ¼ and as 1 over 4. */
async function secondLook(img: Picture, line: Box, cut: Tensor, ink: Uint8Array, g: Region, models: Models): Promise<{ text: string; sure: number } | null> {
  const w = g.x1 - g.x0 + 1;
  const h = g.y1 - g.y0 + 1;
  const at = (x0: number, x1: number, y0: number, y1: number): Region => ({ x0: g.x0 + w * x0, x1: g.x0 + w * x1 - 1, y0: g.y0 + h * y0, y1: g.y0 + h * y1 - 1 });
  const slanted = await readFraction(img, line, cut, at(0, 0.5, 0, 0.6), at(0.5, 1, 0.4, 1), models);
  // The bar is the fullest row near the middle.
  const W = cut.dims[3];
  const row = (y: number) => {
    let n = 0;
    for (let x = g.x0; x <= g.x1; x++) n += ink[y * W + x]!;
    return n;
  };
  const low = Math.round(g.y0 + h * 0.3);
  const high = Math.round(g.y0 + h * 0.7);
  let bar = low;
  for (let y = low; y <= high; y++) if (row(y) > row(bar)) bar = y;
  const full = row(bar) * 0.7;
  let first = bar;
  let last = bar;
  while (first > low && row(first - 1) >= full) first--;
  while (last < high && row(last + 1) >= full) last++;
  const barred = await readFraction(img, line, cut, { ...g, y1: first - 1 }, { ...g, y0: last + 1 }, models);
  const halves = await readFraction(img, line, cut, at(0, 1, 0, 0.46), at(0, 1, 0.54, 1), models);
  return [slanted, barred, halves].reduce((a, b) => ((b?.sure ?? 0) > (a?.sure ?? 0) ? b : a));
}

const span = (list: Region[]): Region => ({
  x0: Math.min(...list.map((g) => g.x0)),
  x1: Math.max(...list.map((g) => g.x1)),
  y0: Math.min(...list.map((g) => g.y0)),
  y1: Math.max(...list.map((g) => g.y1)),
});

/** Pieces that stand above or below each other, taken together. */
function groupsOf(pieces: Piece[]): Region[] {
  const groups: Region[] = [];
  for (const p of pieces) {
    const last = groups[groups.length - 1];
    if (last && p.x0 <= last.x1 - Math.min(p.x1 - p.x0, last.x1 - last.x0) * 0.3) {
      last.x1 = Math.max(last.x1, p.x1);
      last.y0 = Math.min(last.y0, p.y0);
      last.y1 = Math.max(last.y1, p.y1);
    } else groups.push({ x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1 });
  }
  return groups;
}

/** Puts a fraction where it stands, in place of whatever was read there. */
function place(chars: Char[], f: { text: string; sure: number }, x0: number, x1: number, pitch: number): Char[] {
  const middle = (x0 + x1) / 2;
  const kept = chars.filter((c) => c.c === ' ' || c.x < x0 + pitch * 0.2 || c.x > x1 + pitch * 0.5);
  let at = kept.findIndex((c) => c.x > middle);
  if (at < 0) at = kept.length;
  const before = kept.slice(0, at);
  const after = kept.slice(at);
  while (before[before.length - 1]?.c === ' ' && /\d/.test(before[before.length - 2]?.c ?? '')) before.pop();
  if (after[0] && /[a-z]/i.test(after[0].c)) after.unshift({ c: ' ', x: x1 + 1, p: 1 });
  return [...before, { c: f.text, x: middle, p: f.sure }, ...after];
}

async function readLine(img: Picture, box: Box, models: Models): Promise<ReadLine | null> {
  const cut = cutLine(img, box, HEIGHT);
  const width = cut.dims[3];
  let chars = decode(await models.read(cut), models.characters, width);
  while (chars[0]?.c === ' ') chars.shift();
  while (chars[chars.length - 1]?.c === ' ') chars.pop();
  if (!chars.length) return null;
  const score = chars.reduce((s, c) => s + c.p, 0) / chars.length;

  let doubt: Doubt | undefined;
  const gaps = chars.slice(1).map((c, i) => (c.c === ' ' || chars[i]!.c === ' ' ? 0 : c.x - chars[i]!.x)).filter(Boolean).sort((a, b) => a - b);
  const pitch = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 20;

  // Where an amount can be: the start of the line up to its first word, and
  // around anything further along that was read as a fraction or left a gap.
  const text = chars.map((c) => c.c).join('');
  const firstWord = text.search(/(?<![a-zA-Z])(?:[a-zA-Z]{2,}|[cCtTg#](?=[ .]|$))/);
  const zones: [number, number][] = [];
  const start = firstWord < 0 ? width : chars[firstWord]!.x - pitch * 0.6;
  if (start > pitch * 0.5) zones.push([0, start]);
  chars.forEach((c, i) => {
    if (i <= firstWord || firstWord < 0) return;
    let j = i + 1;
    while (chars[j]?.c === ' ') j++;
    const next = chars[j]?.x ?? width;
    if (FRACTIONS.test(c.c) || (/\d/.test(c.c) && next - c.x > pitch * (j - i + 0.9))) {
      let k = i - 1;
      while (/\d/.test(chars[k]?.c ?? '')) k--;
      zones.push([(chars[k]?.x ?? 0) + pitch * 0.4, next - pitch * 0.6]);
    }
  });
  if (zones.length) {
    // A typewriter's ½ stands taller than its line, so look a little above and below.
    const taller = { ...box, h: box.h * REACH };
    const cut2 = cutLine(img, taller, Math.round(HEIGHT * ZOOM * REACH));
    const edge = cut2.dims[2] * (0.5 - 0.42 / REACH);
    const { pieces, ink } = piecesOf(cut2);
    const all = pieces.filter((p) => p.y1 > edge && p.y0 < cut2.dims[2] - edge);
    const scale = cut2.dims[3] / width;
    for (const [from, to] of zones) {
      const here = all.filter((p) => (p.x0 + p.x1) / 2 >= from * scale && (p.x0 + p.x1) / 2 <= to * scale && p.x0 >= (from - pitch * 0.3) * scale);
      const used = new Set<Piece>();
      for (const pair of pairsIn(here)) {
        if (used.has(pair.top) || used.has(pair.bottom)) continue;
        const f = await readFraction(img, taller, cut2, pair.top, pair.bottom, models);
        if (!f || f.sure < 0.4) continue;
        const x0 = pair.x0 / scale;
        const x1 = pair.x1 / scale;
        for (const p of here) if (p.x0 >= pair.x0 - 6 && p.x1 <= pair.x1 + 6) used.add(p);
        // The top of ¼ was often read as a 1 of its own. With no other ink
        // before the fraction, no other digit can stand there.
        if (!here.some((p) => !used.has(p) && p.x1 < pair.x0 && p.y1 - p.y0 > HEIGHT * ZOOM * 0.33)) chars = chars.filter((c) => !(/[\d/]/.test(c.c) && c.x >= from && c.x < x1));
        chars = place(chars, f, x0, x1, pitch);
        if (f.sure < 0.7) doubt = 'amount';
      }
      // What is left: a digit that was read, or a fraction whose ink ran together.
      const left = groupsOf(here.filter((p) => !used.has(p)));
      const everything = groupsOf(here);
      // Each character that was read belongs to the piece of ink nearest to it.
      const off = (g: Region, c: Char) => Math.max(g.x0 / scale - c.x, c.x - pitch * 0.25 - g.x1 / scale, 0);
      const middle = (g: Region) => (g.x0 + g.x1) / 2 / scale;
      const nearest = (c: Char) => everything.reduce((a, b) => (off(b, c) < off(a, c) || (off(b, c) === off(a, c) && Math.abs(middle(b) - c.x) < Math.abs(middle(a) - c.x)) ? b : a));
      const readAt = (g: Region) => chars.filter((c) => c.c !== ' ' && c.x >= g.x0 / scale - pitch * 0.35 && c.x <= g.x1 / scale + pitch * 0.45 && nearest(c).x0 <= g.x1 && nearest(c).x1 >= g.x0);
      const silent = left.filter((g) => !readAt(g).length);
      const together = silent.length > 1 ? [span(silent)] : silent;
      for (const g of [...left.filter((g) => readAt(g).length), ...together]) {
        const wide = (g.x1 - g.x0 + 1) / scale;
        const tall = (g.y1 - g.y0 + 1) / ZOOM;
        if (wide < pitch * 0.35 || tall < HEIGHT * 0.3) continue;
        const read = readAt(g);
        const odd = !read.length || wide > pitch * (read.length + 0.7) || read.some((c) => !/[\d.,/()•·*lI-]/.test(c.c) || c.p < 0.5) || unlikely(chars.map((c) => c.c).join(''));
        if (!odd) continue;
        const f = wide < tall * 1.7 && wide > tall * 0.35 ? await secondLook(img, taller, cut2, ink, g, models) : null;
        // Where nothing was read, even a guess helps, as long as it is marked.
        const unitNext = /^\s*(?:cups?|c|t|tsps?|tbsps?|tb|teaspoons?|tablespoons?|lbs?|pounds?|oz|ounces?|pts?|pints?|qts?|quarts?|sticks?)\b/i.test(chars.filter((c) => c.x > g.x1 / scale).map((c) => c.c).join(''));
        if (f && f.sure > (!read.length && unitNext && tall > HEIGHT * 0.65 ? 0.15 : 0.5)) {
          chars = place(chars, f, g.x0 / scale, g.x1 / scale, pitch);
          if (f.sure < 0.9) doubt = 'amount';
        } else doubt = 'amount';
      }
    }
  }

  let line = chars
    .map((c) => c.c)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  line = line.replace(/^([•·▪*-]?\s*)[lI|](?=\s|[¼½¾⅓⅔⅛⅜⅝⅞]|\/\d)/, '$11').replace(/(^|[\s(])[iIl]\/(?=[2348]\b)/g, '$11/');
  // A handwritten 1/4 often looks like V4, and an oz like 02.
  line = line.replace(/^V(?=[2348]\b)/, '1/').replace(/(\d|[¼½¾⅓⅔⅛]) ?0[2zZ]\b/g, '$1 oz').replace(/([¼½¾⅓⅔⅛])[2348](?=\s)/g, (_, f: string) => ((doubt = 'amount'), f));
  line = line.replace(/(?<![\p{L}\d])[lI](?=-\d)/gu, () => ((doubt = 'amount'), '1'));
  if (/^\/[2348]\b/.test(line)) {
    line = `1${line}`;
    doubt = 'amount';
  }
  line = line.replace(/(\d)º/g, '$1°');
  line = line.replace(/(?<![\p{L}\d])V(?=\/[2348]\b)/gu, '1');
  // The same check for an amount in the middle of a sentence: "Add 14 cup of
  // milk", "Add cup of milk" and "Bake 1% hours" all lost a fraction.
  for (const m of line.matchAll(/(\S+) (cups?|teaspoons?|tablespoons?|tsps?|tbsps?|pounds?|lbs?|hours?)\b/gi)) {
    const before = m[1]!;
    const lost = /\d[^\d\p{L}.,/)°-]$|\/$|^[^\p{L}\d¼½¾⅓⅔⅛⅜⅝⅞(]|^[lI][^\p{L}]?$/u.test(before) || /^(?:add|in|with|and|the|of|to|bake|cook|chill|for)$/i.test(before);
    if (lost && !/^the hour/i.test(m[0])) doubt = 'amount';
    if (/^\d/.test(before) && unlikely(line.slice(m.index))) doubt = 'amount';
  }
  const { amount } = splitLine(line);
  if (amount && chars.slice(0, amount.length).some((c) => c.p < 0.55)) doubt = 'amount';
  if (!doubt && score < 0.9) doubt = 'words';
  return { text: line, score, box, ...(doubt ? { doubt } : {}) };
}

async function findLines(img: Picture, models: Models): Promise<Box[]> {
  const { input, sx, sy } = forFinding(img);
  const out = await models.find(input);
  return boxesFrom(out.data, out.dims[3]!, out.dims[2]!, sx, sy);
}

/** How well a few of the longest lines read. */
async function tryOut(img: Picture, boxes: Box[], models: Models): Promise<number> {
  const some = [...boxes].sort((a, b) => b.w - a.w).slice(0, 4);
  if (!some.length) return 0;
  let sum = 0;
  for (const b of some) {
    const cut = cutLine(img, b, HEIGHT);
    const chars = decode(await models.read(cut), models.characters, cut.dims[3]);
    sum += chars.length ? chars.reduce((s, c) => s + c.p, 0) / chars.length : 0;
  }
  return sum / some.length;
}

export async function readPicture(photo: Picture, models: Models, progress: (done: number) => void = () => {}): Promise<Reading> {
  let img = photo;
  let turned = 0;
  let boxes = await findLines(img, models);
  progress(0.15);
  const area = (list: Box[]) => list.reduce((s, b) => s + b.w * b.h, 0);
  const tall = area(boxes.filter((b) => b.h > b.w * 1.5)) > area(boxes) / 2;
  const tries = tall ? [1, 3] : boxes.length && (await tryOut(img, boxes, models)) < 0.75 ? [0, 2] : [];
  let best = -1;
  for (const q of tries) {
    const t = q ? turn(photo, q) : photo;
    const found = q ? await findLines(t, models) : boxes;
    const s = await tryOut(t, found, models);
    if (s > best + 0.05) {
      best = s;
      img = t;
      turned = q;
      boxes = found;
    }
  }
  progress(0.25);

  const lines: ReadLine[] = [];
  let done = 0;
  for (const b of boxes) {
    const line = await readLine(img, b, models);
    if (line && /[\p{L}\p{N}]/u.test(line.text)) lines.push(line);
    progress(0.25 + (0.75 * ++done) / boxes.length);
  }
  const letters = lines.reduce((s, l) => s + l.text.length, 0);
  return { lines, turned, score: letters ? lines.reduce((s, l) => s + l.score * l.text.length, 0) / letters : 0 };
}

/** Below this the words are mostly guesses, as with old cursive. */
export const HARD_TO_READ = 0.92;
