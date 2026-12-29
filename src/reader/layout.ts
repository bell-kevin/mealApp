// Puts the lines of a photo in the order a person reads them: down a column of
// ingredients before the column beside it, even when the photo is tilted.

import type { ReadLine } from './read.ts';

export interface Ordered extends ReadLine {
  /** On the same row as the line before it, further right. */
  sameRow?: boolean;
}

interface Flat {
  line: ReadLine;
  x0: number;
  x1: number;
  y: number;
  h: number;
}

export function inOrder(lines: ReadLine[]): Ordered[] {
  if (!lines.length) return [];
  // Turn the page upright by the direction most of the text runs in.
  let ux = 0;
  let uy = 0;
  for (const { box } of lines) {
    ux += box.ux * box.w;
    uy += box.uy * box.w;
  }
  const len = Math.hypot(ux, uy) || 1;
  ux /= len;
  uy /= len;
  const flat: Flat[] = lines
    .map((line) => {
      const { cx, cy, w, h } = line.box;
      const x = cx * ux + cy * uy;
      return { line, x0: x - w / 2, x1: x + w / 2, y: cy * ux - cx * uy, h };
    })
    .sort((a, b) => a.y - b.y);
  const heights = flat.map((f) => f.h).sort((a, b) => a - b);
  const height = heights[heights.length >> 1]!;

  const out: Ordered[] = [];
  const row = (from: number) => {
    // Everything level with the topmost line, from left to right.
    const first = flat[from]!;
    let to = from + 1;
    while (to < flat.length && flat[to]!.y - first.y < Math.min(first.h, flat[to]!.h) * 0.5) to++;
    const level = flat.slice(from, to).sort((a, b) => a.x0 - b.x0);
    level.forEach((f, i) => out.push(i ? { ...f.line, sameRow: true } : f.line));
    return to;
  };

  /** The longest run of lines from `from` with a clear gutter down the middle. */
  const columns = (from: number): { to: number; gutter: number } | null => {
    let found: { to: number; gutter: number } | null = null;
    const spans: [number, number][] = [];
    for (let to = from; to < flat.length; to++) {
      spans.push([flat[to]!.x0, flat[to]!.x1]);
      const sorted = [...spans].sort((a, b) => a[0] - b[0]);
      let end = sorted[0]![1];
      let gutter: number | null = null;
      for (const [a, b] of sorted) {
        if (a - end > height * 0.35) {
          const at = (a + end) / 2;
          const left = flat.slice(from, to + 1).filter((f) => f.x1 <= at);
          const right = flat.slice(from, to + 1).filter((f) => f.x0 >= at);
          const top = Math.max(left[0]!.y, right[0]?.y ?? Infinity);
          const bottom = Math.min(left[left.length - 1]!.y, right[right.length - 1]?.y ?? -Infinity);
          if (left.length >= 2 && right.length >= 2 && bottom - top > height * 0.8) gutter = at;
        }
        end = Math.max(end, b);
      }
      if (gutter !== null) found = { to: to + 1, gutter };
      else if (spans.length > 1 && end - sorted[0]![0] > 0 && found) break;
    }
    return found;
  };

  let at = row(0); // The title keeps its row: a name beside it is no column.
  while (at < flat.length) {
    const c = columns(at);
    if (!c) {
      at = row(at);
      continue;
    }
    const run = flat.slice(at, c.to);
    for (const f of run) if ((f.x0 + f.x1) / 2 < c.gutter) out.push(f.line);
    for (const f of run) if ((f.x0 + f.x1) / 2 >= c.gutter) out.push(f.line);
    at = c.to;
  }
  return out;
}
