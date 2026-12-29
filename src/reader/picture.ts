// Geometry and pixels for reading text, with no browser code, so the tests can
// run it in Node.

export interface Picture {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

/** One line of text in the picture: its middle, its direction, its size. */
export interface Box {
  cx: number;
  cy: number;
  ux: number;
  uy: number;
  w: number;
  h: number;
}

export interface Tensor {
  data: Float32Array;
  dims: [number, number, number, number];
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// Bilinear, so a tilted line comes out smooth.
function sample(img: Picture, x: number, y: number, out: number[]): void {
  const { data, width: w, height: h } = img;
  x = x < 0 ? 0 : x > w - 1 ? w - 1 : x;
  y = y < 0 ? 0 : y > h - 1 ? h - 1 : y;
  const x0 = x | 0;
  const y0 = y | 0;
  const x1 = x0 < w - 1 ? x0 + 1 : x0;
  const y1 = y0 < h - 1 ? y0 + 1 : y0;
  const fx = x - x0;
  const fy = y - y0;
  const a = (y0 * w + x0) * 4;
  const b = (y0 * w + x1) * 4;
  const c = (y1 * w + x0) * 4;
  const d = (y1 * w + x1) * 4;
  const wa = (1 - fx) * (1 - fy);
  const wb = fx * (1 - fy);
  const wc = (1 - fx) * fy;
  const wd = fx * fy;
  for (let i = 0; i < 3; i++) {
    out[i] = data[a + i]! * wa + data[b + i]! * wb + data[c + i]! * wc + data[d + i]! * wd;
  }
}

/** Averages what falls together when shrinking, so thin pen strokes survive. */
export function resize(img: Picture, tw: number, th: number): Picture {
  const { data, width: w, height: h } = img;
  const out = new Uint8ClampedArray(tw * th * 4);
  const sx = w / tw;
  const sy = h / th;
  if (sx <= 1 && sy <= 1) {
    const px = [0, 0, 0];
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        sample(img, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, px);
        const o = (y * tw + x) * 4;
        out[o] = px[0]!;
        out[o + 1] = px[1]!;
        out[o + 2] = px[2]!;
        out[o + 3] = 255;
      }
    return { data: out, width: tw, height: th };
  }
  const span = (i: number, s: number, max: number) => {
    const from = i * s;
    const to = Math.min(max, (i + 1) * s);
    const first = Math.floor(from);
    const last = Math.min(max, Math.max(first + 1, Math.ceil(to)));
    return { from, to, first, last };
  };
  const tmp = new Float32Array(tw * h * 3);
  for (let x = 0; x < tw; x++) {
    const s = span(x, sx, w);
    for (let y = 0; y < h; y++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let t = 0;
      for (let i = s.first; i < s.last; i++) {
        const k = Math.max(1e-6, Math.min(i + 1, s.to) - Math.max(i, s.from));
        const p = (y * w + i) * 4;
        r += data[p]! * k;
        g += data[p + 1]! * k;
        b += data[p + 2]! * k;
        t += k;
      }
      const o = (y * tw + x) * 3;
      tmp[o] = r / t;
      tmp[o + 1] = g / t;
      tmp[o + 2] = b / t;
    }
  }
  for (let y = 0; y < th; y++) {
    const s = span(y, sy, h);
    for (let x = 0; x < tw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let t = 0;
      for (let i = s.first; i < s.last; i++) {
        const k = Math.max(1e-6, Math.min(i + 1, s.to) - Math.max(i, s.from));
        const p = (i * tw + x) * 3;
        r += tmp[p]! * k;
        g += tmp[p + 1]! * k;
        b += tmp[p + 2]! * k;
        t += k;
      }
      const o = (y * tw + x) * 4;
      out[o] = r / t;
      out[o + 1] = g / t;
      out[o + 2] = b / t;
      out[o + 3] = 255;
    }
  }
  return { data: out, width: tw, height: th };
}

/** Turns the picture by quarter turns, clockwise. */
export function turn(img: Picture, quarters: number): Picture {
  const q = ((quarters % 4) + 4) % 4;
  if (q === 0) return img;
  const { data, width: w, height: h } = img;
  const [tw, th] = q === 2 ? [w, h] : [h, w];
  const from = new Uint32Array(data.buffer.slice(data.byteOffset, data.byteOffset + w * h * 4));
  const to = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [nx, ny] = q === 1 ? [h - 1 - y, x] : q === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
      to[ny * tw + nx] = from[y * w + x]!;
    }
  return { data: new Uint8ClampedArray(to.buffer), width: tw, height: th };
}

/** The whole picture, shrunk to what the line finder needs. */
export function forFinding(img: Picture, longest = 1120, shortest = 736): { input: Tensor; sx: number; sy: number } {
  const long = Math.max(img.width, img.height);
  const short = Math.min(img.width, img.height);
  const r = long > longest ? longest / long : short < shortest ? Math.min(shortest / short, longest / long) : 1;
  const tw = Math.max(32, Math.round((img.width * r) / 32) * 32);
  const th = Math.max(32, Math.round((img.height * r) / 32) * 32);
  const small = resize(img, tw, th).data;
  const n = tw * th;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) data[c * n + i] = (small[i * 4 + 2 - c]! / 255 - MEAN[c]!) / STD[c]!;
  return { input: { data, dims: [1, 3, th, tw] }, sx: img.width / tw, sy: img.height / th };
}

type Point = [number, number];

function hull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const s: Point[] = [];
    for (const p of list) {
      while (s.length > 1 && cross(s[s.length - 2]!, s[s.length - 1]!, p) <= 0) s.pop();
      s.push(p);
    }
    s.pop();
    return s;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

function smallestBox(points: Point[]): Box | null {
  const h = hull(points);
  let best: { area: number; ux: number; uy: number; u0: number; u1: number; v0: number; v1: number } | null = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i]!;
    const b = h[(i + 1) % h.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!len) continue;
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, y] of h) {
      const u = x * ux + y * uy;
      const v = y * ux - x * uy;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uy, u0, u1, v0, v1 };
  }
  if (!best) return null;
  let { ux, uy } = best;
  const cu = (best.u0 + best.u1) / 2;
  const cv = (best.v0 + best.v1) / 2;
  const cx = cu * ux - cv * uy;
  const cy = cu * uy + cv * ux;
  let w = best.u1 - best.u0 + 1;
  let hh = best.v1 - best.v0 + 1;
  // "Along" has to point to the right, or the line would be read upside down.
  if (Math.abs(ux) < Math.abs(uy)) {
    [ux, uy] = [uy, -ux];
    [w, hh] = [hh, w];
  }
  if (ux < 0) {
    ux = -ux;
    uy = -uy;
  }
  return { cx, cy, ux, uy, w, h: hh };
}

/** Boxes around the lines, from the finder's map of where text is. */
export function boxesFrom(map: Float32Array, mw: number, mh: number, sx: number, sy: number): Box[] {
  const LIKELY = 0.2;
  const SURE = 0.45;
  const GROW = 1.4;
  const seen = new Uint8Array(mw * mh);
  const stack = new Int32Array(mw * mh);
  const boxes: Box[] = [];
  for (let s = 0; s < mw * mh; s++) {
    if (seen[s] || map[s]! <= LIKELY) continue;
    let top = 0;
    let count = 0;
    let sum = 0;
    const left = new Map<number, number>();
    const right = new Map<number, number>();
    stack[top++] = s;
    seen[s] = 1;
    while (top) {
      const p = stack[--top]!;
      const y = (p / mw) | 0;
      const x = p - y * mw;
      count++;
      sum += map[p]!;
      left.set(y, Math.min(left.get(y) ?? x, x));
      right.set(y, Math.max(right.get(y) ?? x, x));
      for (let ny = Math.max(0, y - 1); ny <= Math.min(mh - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(mw - 1, x + 1); nx++) {
          const q = ny * mw + nx;
          if (!seen[q] && map[q]! > LIKELY) {
            seen[q] = 1;
            stack[top++] = q;
          }
        }
    }
    if (count < 12 || sum / count < SURE) continue;
    const points: Point[] = [];
    for (const [y, x] of left) points.push([x, y]);
    for (const [y, x] of right) points.push([x, y]);
    const r = smallestBox(points);
    if (!r || Math.min(r.w, r.h) < 3) continue;
    // The finder marks the core of a line; the letters reach a little further.
    const grow = ((r.w * r.h) / (2 * (r.w + r.h))) * GROW;
    const ax = r.ux * sx;
    const ay = r.uy * sy;
    const along = Math.hypot(ax, ay);
    const across = Math.hypot(r.uy * sx, r.ux * sy);
    boxes.push({
      cx: (r.cx + 0.5) * sx,
      cy: (r.cy + 0.5) * sy,
      ux: ax / along,
      uy: ay / along,
      w: (r.w + 2 * grow) * along,
      h: (r.h + 2 * grow) * across,
    });
  }
  return boxes;
}

/** Cuts a line out of the picture, straightened, for the line reader. */
export function cutLine(img: Picture, box: Box, height = 48, longest = 3200): Tensor {
  const w = Math.max(16, Math.min(longest, Math.round((box.w / box.h) * height)));
  const n = height * w;
  const data = new Float32Array(3 * n);
  const px = [0, 0, 0];
  const stepX = box.w / w;
  const stepY = box.h / height;
  const vx = -box.uy;
  const vy = box.ux;
  const x0 = box.cx - (box.ux * box.w) / 2 - (vx * box.h) / 2 - 0.5;
  const y0 = box.cy - (box.uy * box.w) / 2 - (vy * box.h) / 2 - 0.5;
  const taps = Math.max(1, Math.min(4, Math.round(stepY)));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < taps; j++)
        for (let i = 0; i < taps; i++) {
          const u = (x + (i + 0.5) / taps) * stepX;
          const v = (y + (j + 0.5) / taps) * stepY;
          sample(img, x0 + box.ux * u + vx * v, y0 + box.uy * u + vy * v, px);
          r += px[0]!;
          g += px[1]!;
          b += px[2]!;
        }
      const t = taps * taps * 127.5;
      const o = y * w + x;
      data[o] = b / t - 1;
      data[n + o] = g / t - 1;
      data[2 * n + o] = r / t - 1;
    }
  return { data, dims: [1, 3, height, w] };
}

/** Which pixels of a cut line are ink, whatever the light on the paper. */
export function inkOf(cut: Tensor): { w: number; h: number; on: Uint8Array } {
  const [, , h, w] = cut.dims;
  const n = h * w;
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = (cut.data[i]! + cut.data[n + i]! + cut.data[2 * n + i]!) / 3;
  // The paper's brightness changes along the line, so judge each stretch by itself.
  const on = new Uint8Array(n);
  const reach = h * 2;
  for (let from = 0; from < w; from += h) {
    const a = Math.max(0, from - reach);
    const b = Math.min(w, from + h + reach);
    const part: number[] = [];
    for (let y = 0; y < h; y += 2) for (let x = a; x < b; x += 2) part.push(gray[y * w + x]!);
    part.sort((p, q) => p - q);
    const paper = part[Math.floor(part.length * 0.7)]!;
    const dark = part[Math.floor(part.length * 0.02)]!;
    const cutoff = paper - Math.max(0.12, (paper - dark) * 0.45);
    for (let y = 0; y < h; y++) for (let x = from; x < Math.min(w, from + h); x++) if (gray[y * w + x]! < cutoff) on[y * w + x] = 1;
  }
  return { w, h, on };
}
