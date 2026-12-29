import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inOrder } from '../src/reader/layout.ts';
import { cutLine, type Picture, turn } from '../src/reader/picture.ts';
import type { ReadLine } from '../src/reader/read.ts';

/** A line at a place on a page that is tilted by `tilt`. */
const at = (text: string, x: number, y: number, w: number, tilt = 0): ReadLine => {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const mx = x + w / 2;
  return { text, score: 1, box: { cx: mx * c - y * s, cy: mx * s + y * c, ux: c, uy: s, w, h: 30 } };
};
const words = (lines: ReadLine[]) => inOrder(lines).map((l) => l.text);

for (const tilt of [0, 0.12, -0.12]) {
  test(`a column of ingredients is read before the steps beside it, tilted by ${tilt}`, () => {
    const lines = [
      at('Tomato Soup', 40, 40, 300, tilt),
      ...['2 tbsp oil', '1 onion', '3 cloves garlic', '1 tsp salt'].map((t, i) => at(t, 40, 120 + i * 45, 220, tilt)),
      ...['Warm the oil.', 'Add the onion.', 'Simmer.'].map((t, i) => at(t, 380, 128 + i * 50, 400, tilt)),
    ];
    assert.deepEqual(words([...lines].reverse()), lines.map((l) => l.text));
  });
}

test('a name beside the title stays on its row', () => {
  const [first, second] = inOrder([at('(from Dot)', 500, 42, 200), at('Plum Cake', 40, 40, 300), at('6 plums', 40, 100, 200)]);
  assert.equal(first!.text, 'Plum Cake');
  assert.equal(second!.sameRow, true);
});

test('four quarter turns bring a picture back', () => {
  const data = new Uint8ClampedArray(3 * 2 * 4).map((_, i) => i * 9);
  const img: Picture = { data, width: 3, height: 2 };
  const once = turn(img, 1);
  assert.deepEqual([once.width, once.height], [2, 3]);
  assert.deepEqual([...turn(turn(once, 1), 2).data], [...data]);
});

test('a tilted line is cut out straight', () => {
  // A white page with a dark band that rises to the right.
  const width = 200;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const s = Math.sin(-0.3);
  const c = Math.cos(-0.3);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) if (Math.abs(-(x - 100) * s + (y - 100) * c) < 6) data.set([0, 0, 0, 255], (y * width + x) * 4);
  const cut = cutLine({ data, width, height: width }, { cx: 100, cy: 100, ux: c, uy: s, w: 120, h: 30 }, 48);
  const [, , h, w] = cut.dims;
  const row = (y: number) => Array.from({ length: w }, (_, x) => cut.data[y * w + x]!);
  assert.ok(Math.max(...row(h / 2)) < Math.min(...row(3)), 'the band runs level through the middle');
});
