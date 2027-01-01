// Solid shapes in chunky pixels: blocks with a lit rim and a front, and recesses. One unit is one art pixel.
// Every grey comes from one short ramp that turns cooler in the shade and warmer in the light, so nothing needs a black outline.
export interface Buf { w: number; h: number; d: Uint32Array<ArrayBuffer> }
export const buffer = (w: number, h: number): Buf => ({ w, h, d: new Uint32Array(w * h) });
type Rgb = readonly [number, number, number];
/** A colour, or a step on the ramp. Halves fall between two steps. */
export type Ink = number | Rgb;
export const ORANGE: Rgb = [255, 138, 46], HOT: Rgb = [255, 214, 150], EMBER: Rgb = [184, 74, 34], RED: Rgb = [229, 72, 77];
/** Shade to light, 0 to 11. */
export const RAMP = ['#0b0c0f', '#16171b', '#212327', '#2f3135', '#424549', '#585b5f', '#6d6f72', '#8a8985', '#a8a49d', '#c8c2b7', '#e4dfd5', '#faf7f0'] as const;
const STEPS = RAMP.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Rgb);
const ink = (c: Ink): Rgb => {
  if (typeof c !== 'number') return c;
  const v = Math.max(0, Math.min(STEPS.length - 1, c)), a = STEPS[Math.floor(v)]!, b = STEPS[Math.ceil(v)]!, k = v % 1;
  return [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * k) as unknown as Rgb;
};
export function dot(b: Buf, x: number, y: number, c: Ink, a = 1): void {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h || a <= 0) return;
  const i = y * b.w + x, q = ink(c), was = b.d[i]!, wa = (was >>> 24) / 255, out = a + wa * (1 - a);
  const mix = (k: 0 | 1 | 2): number => Math.round((q[k] * a + ((was >>> (k * 8)) & 255) * wa * (1 - a)) / out);
  b.d[i] = ((Math.round(out * 255) << 24) | (mix(2) << 16) | (mix(1) << 8) | mix(0)) >>> 0;
}
const each = (x: number, y: number, w: number, h: number, f: (i: number, j: number) => void): void => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) f(i, j); };
export const fill = (b: Buf, x: number, y: number, w: number, h: number, c: Ink, a = 1): void => each(x, y, w, h, (i, j) => dot(b, i, j, c, a));

/** The metal's finish: a gradient from top to bottom in soft dither, and a little grain. Both are fractions of a step on the ramp. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const grain = (i: number, j: number): number => { let n = Math.imul(i + 11, 374761393) ^ Math.imul(j + 7, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 24) / 255 - 0.5; };
/** `t` runs from 0 at the top to 1 at the bottom. Leave it at a half for grain alone. */
export const finish = (i: number, j: number, t = 0.5): number => (t === 0.5 ? 0 : Math.floor((0.5 - t) * 3 + (BAYER[(j & 3) * 4 + (i & 3)]! + 0.5) / 16) * 0.1) + grain(i, j) * 0.15;

/** Radii of the corners: top left, top right, bottom right, bottom left. Below zero, the corner is cut at 45 degrees, with both ends of the cut rounded off. */
export type Corners = readonly [number, number, number, number];
const all = (r: number | Corners): Corners => (typeof r === 'number' ? [r, r, r, r] : r);
const less = (r: Corners, n: number): Corners => r.map((v) => (v < 0 ? Math.min(0, v + Math.round(n * 0.6)) : Math.max(0, v - n))) as unknown as Corners;
/** Is this dot inside a box with rounded corners? */
export function within(i: number, j: number, x: number, y: number, w: number, h: number, c: Corners): boolean {
  if (i < x || j < y || i >= x + w || j >= y + h) return false;
  const px = i + 0.5 - x, py = j + 0.5 - y, right = px > w / 2, low = py > h / 2, c0 = c[low ? (right ? 2 : 3) : right ? 1 : 0]!, r = Math.min(Math.abs(c0), w / 2, h / 2);
  const dx = r - (right ? w - px : px), dy = r - (low ? h - py : py);
  if (c0 >= 0) return dx <= 0 || dy <= 0 || Math.hypot(dx, dy) <= r;
  // Each end of the cut turns through 45 degrees around a point `q` inside the edge
  const q = r * 0.55, u = Math.max(dx, dy) - r + q, v = Math.min(dx, dy) + q * (Math.SQRT2 - 1);
  return dx + dy <= r && (v <= 0 || u < v || Math.hypot(u, v) <= q);
}
export const plain = (b: Buf, x: number, y: number, w: number, h: number, r: number | Corners, c: Ink, a = 1): void => { const q = all(r); each(x, y, w, h, (i, j) => { if (within(i, j, x, y, w, h, q)) dot(b, i, j, c, a); }); };

/** Years of use: fine scratches, nicks along the edges, spots rubbed bright, and a little dirt in the lower corners. All of it faint.
 * Keys only get nicks along the top: a scratch next to a name looks like part of it. */
function age(b: Buf, x: number, y: number, w: number, h: number, on: (i: number, j: number) => boolean, seed: number, n: number, key = false): void {
  let q = Math.imul(seed + 1, 2654435761) >>> 0;
  const rnd = (): number => { q = (Math.imul(q ^ (q >>> 15), 2246822519) + 1013904223) >>> 0; return ((q ^ (q >>> 13)) >>> 0) / 4294967296; }, big = w > 40;
  const put = (i: number, j: number, c: Ink, a: number): void => { if (on(i, j)) dot(b, i, j, c, a); };
  for (let k = 0; k < n; k++) {
    const kind = key ? 0.5 : rnd(), side = rnd() < 0.5, i = x + Math.floor(rnd() * w), j = big ? (rnd() < 0.5 ? y + 1 + Math.floor(rnd() * 4) : y + h - 2 - Math.floor(rnd() * 5)) : y + 2 + Math.floor(rnd() * (h - 4));
    if (kind < 0.45) {
      const long = big ? 4 + Math.floor(rnd() * 7) : 2 + Math.floor(rnd() * 3), slope = (rnd() - 0.5) * 1.6;
      for (let m = 0; m < long; m++) { const v = j + Math.round(m * slope), fade = m === 0 || m === long - 1 ? 0.5 : 1; put(i + m, v, 1, 0.34 * fade); put(i + m, v + 1, 10, 0.2 * fade); }
    } else if (kind < 0.8) {
      // A nick, on the top edge or on a side
      const len = 1 + Math.floor(rnd() * 3);
      for (let m = 0; m < len; m++) { const u = big && side && !key ? (rnd() < 0.5 ? x : x + w - 1) : i + m, v = big && side && !key ? j + m : y; put(u, v, 2, 0.55); put(u, v + 1, 9, 0.3); }
    } else for (let m = 0; m < 9; m++) put(i + Math.floor(rnd() * 6), j + Math.floor(rnd() * 3), 9, 0.13);
  }
  const dirt = key ? 0.07 : 0.13;
  if (big) for (let v = 0; v < 9; v++) for (let u = 0; u < 13 - v; u++) if ((BAYER[(v & 3) * 4 + (u & 3)]! + 0.5) / 16 > (u + v * 1.4) / 13) { put(x + u, y + h - 2 - v, 1, dirt); put(x + w - 1 - u, y + h - 2 - v, 1, dirt); }
}

/** The front of a thick frame, as steps on the ramp below the top `g`. It is two plates with a split between them: the upper one is ridged like a coin,
 * and a brace holds them together at each corner. `i` runs along the front, `k` counts down from its top. */
function frame(i: number, k: number, w: number, front: number, g: number): number {
  const up = front >> 1, c = Math.min(15, w >> 2), end = Math.min(i, w - 1 - i);
  if (end === c) return g - 3.6;
  if (end < c) return k === front ? g - 3 : end === c - 1 ? g - 0.4 : g - 1.4;
  if (k === up + 1) return g - 4.4;
  if (k === up + 2) return g - 0.7;
  if (k > up) return k === front ? g - 3.4 : g - 2.5;
  const a = end - c - 3, long = w > 130, m = Math.abs(i - (w - 1) / 2), slot = !long || a < 45 ? a >= 0 && a % 4 < 2 : a > 52 && m % 26 < 20;
  return slot && k > 1 ? (k === up ? g - 0.4 : g - 4) : g - 2;
}
/** Braces around the corners of a frame, on its top. Each is one plate that folds over the edge: its seam is in the same column as the one on the front. */
function braces(b: Buf, x: number, y: number, w: number, h: number, on: (i: number, j: number) => boolean, g: number, low: boolean): void {
  const c = Math.min(15, w >> 2), d = Math.min(15, h >> 2);
  for (const right of [false, true]) for (const down of [false, true]) {
    if (low && !down) continue;
    for (let v = 0; v <= d; v++) for (let u = 0; u <= c; u++) {
      const i = right ? x + w - 1 - u : x + u, j = down ? y + h - 1 - v : y + v;
      if (!on(i, j)) continue;
      const seam = u === c || v === d, rim = !on(i, j + 1) || !on(i + 1, j) || !on(i, j - 1) || !on(i - 1, j);
      if (seam) dot(b, i, j, g - 2.6); else if (u === c - 1 || v === d - 1) dot(b, i, j, g + 2); else if (!rim) dot(b, i, j, g + 1);
    }
  }
}

/** A block. `h` includes the `front` that shows below its top. `g` is the step of the top; the rest follows from it. */
export function block(b: Buf, x: number, y: number, w: number, h: number, radius: number | Corners, o: { front?: number; g?: number; rim?: number; dull?: boolean; /** Marks of use: where they fall, and how many. */ wear?: readonly [seed: number, n: number, key?: boolean]; /** A thick frame: two plates, ridges, and braces at the corners. */ frame?: boolean; /** Another box that is one piece with this one. */ joint?: readonly [x: number, y: number, w: number, h: number, r: Corners] } = {}): void {
  const { front = 0, g = 5, rim = 2, dull, wear, frame: thick, joint: q } = o, r = all(radius), fh = h - front, on = (i: number, j: number): boolean => within(i, j, x, y, w, fh, r) || (!!q && within(i, j, ...q));
  // The front is in the shade. A darker patch on its right breaks up the long line
  const split = x + Math.round(w * 0.64), rough = w >= 16 && fh >= 9;
  if (front) each(x, y, w, h, (i, j) => {
    if (on(i, j)) return;
    for (let k = 1; k <= front; k++) {
      if (!on(i, j - k)) continue;
      if (thick) { dot(b, i, j, frame(i - x, k, w, front, g) + finish(i, j)); return; }
      const patch = i === split || i > split + 1 ? 0.7 : 0;
      dot(b, i, j, g - (front > 1 && k === front ? 3 : 2) - patch + (i === x ? 0.7 : 0) + (rough ? finish(i, j) : 0)); return;
    }
  });
  const top0 = Math.min(y, q?.[1] ?? y);
  each(x, top0, w, fh + y - top0, (i, j) => {
    if (!on(i, j)) return;
    const low = !on(i, j + 1), right = !on(i + 1, j), top = !on(i, j - 1), left = !on(i - 1, j);
    dot(b, i, j, low ? g + rim : right ? g + rim - 0.8 : top || left ? g + rim * 0.4 : rough ? g + finish(i, j, (j - top0) / (y + fh - top0)) : g);
  });
  if (wear) age(b, x, y, w, fh, on, ...wear);
  if (thick) braces(b, x, y, w, fh, on, g, !!q);
  // Where the light catches the corners
  if (dull || w < 8 || fh < 5) return;
  const a = Math.max(1, Math.ceil(Math.abs(r[0]) / 2));
  for (const [i, j] of [[x + a, y], [x + a + 1, y], [x + a + 2, y], [x, y + a], [x, y + a + 1]] as const) if (on(i, j) && !(on(i, j - 1) && on(i - 1, j))) dot(b, i, j, g + rim);
}
/** A hole in the metal: dark at the top, with a lit lower lip. */
export function recess(b: Buf, x: number, y: number, w: number, h: number, radius: number | Corners, o: { floor?: number; lip?: number; wall?: number; glass?: boolean } = {}): void {
  const { floor = 1, lip = 7, wall = 2, glass } = o, r = all(radius), on = (i: number, j: number): boolean => within(i, j, x, y, w, h, r);
  each(x, y, w, h, (i, j) => {
    if (!on(i, j)) return;
    if (!on(i, j + 1)) dot(b, i, j, lip); else if (!on(i + 1, j)) dot(b, i, j, lip - 1.5); else if (!on(i, j - 1) || !on(i - 1, j)) dot(b, i, j, wall);
    else dot(b, i, j, floor + (glass ? (j & 1 ? 0.45 : 0) : floor >= 1.5 ? finish(i, j) : 0));
  });
}
/** A shallow tray that a group of keys sits in, with the same gap at the left, the right and the bottom. The keys are tall, so they hide most of the gap behind them. The last row and column are the lit lip. */
export const tray = (b: Buf, x: number, y: number, w: number, h: number): void => recess(b, x - 1, y, w + 3, h + 2, 5, { wall: 0.6, lip: 7.4 });
/** What a part throws on what is behind it. */
export const shadow = (b: Buf, x: number, y: number, w: number, h: number, r: number, a: number): void => { plain(b, x - 1, y - 1, w + 2, h + 2, r + 1, 0, a * 0.5); plain(b, x, y, w, h, r, 0, a); };
export function vent(b: Buf, x: number, y: number, n: number, h: number): void { for (let i = 0; i < n; i++) { fill(b, x + i * 3, y, 1, h, 1); fill(b, x + i * 3 + 1, y + 1, 1, h, 6.6); } }
/** Bars between two parts, lying down or standing. */
export function pipe(b: Buf, x: number, y: number, w: number): void { [5, 7.5, 9, 6, 3.5, 2].forEach((c, j) => fill(b, x, y + j, w, 1, c)); for (const c of [x, x + w - 3]) { fill(b, c, y - 1, 3, 8, 4); fill(b, c, y - 1, 3, 1, 7); fill(b, c, y + 6, 3, 1, 2); } }
/** A screw head with a cross. */
export function screw(b: Buf, x: number, y: number): void { plain(b, x, y, 6, 6, 3, 1.5); plain(b, x + 1, y + 1, 4, 4, 2, 7); fill(b, x + 1, y + 2, 4, 1, 2.5); fill(b, x + 2, y + 1, 1, 4, 2.5); dot(b, x + 3, y + 1, 9); }
/** A piece of polished round rod, standing up. */
export function post(b: Buf, x: number, y: number, h: number): void { [4, 6, 8, 9.5, 7.5, 6, 5, 3.5, 2.5].forEach((c, i) => fill(b, x + i, y, 1, h, c)); }
/** A square status light in a dark socket. */
export function lamp(b: Buf, x: number, y: number, c: Rgb | null): void { plain(b, x, y, 5, 5, 0, 1); fill(b, x + 1, y + 1, 3, 3, c ?? 3); fill(b, x + 1, y + 1, 2, 1, c ? HOT : 4.5); if (c) fill(b, x + 1, y + 3, 3, 1, c === ORANGE ? [226, 104, 34] : c, 0.8); }
/** How many dots a key covers of the one behind it. */
export const LAP = 3;
/** A key in its own socket, one dot wide all round. Keys in a group share the socket between them. Pressed, it sinks. */
export function keycap(b: Buf, o: { r?: Corners; g?: number; rim?: number; front?: number; down?: boolean; socket?: number; sink?: number; wear?: readonly [number, number, boolean?]; /** It stands in front of another key, and covers the foot of it. */ lap?: boolean } = {}): void {
  const { r = [4, 4, 4, 4], g = 6, rim = 2.4, front = 3, down, socket = 1, sink = down ? front - 1 : 0, wear, lap } = o, inner = less(r, 1);
  plain(b, 0, 0, b.w, b.h, r, socket);
  if (sink) plain(b, 1, 1, b.w - 2, b.h - 2, inner, 0);
  if (lap) b.d.fill(0, 0, b.w * LAP); // the front of the key behind shows here
  block(b, 1, 1 + sink, b.w - 2, b.h - 2 - sink, inner, { front: front - sink, g: down ? g - 2 : g, rim: down ? 1 : rim, dull: down, wear });
}
