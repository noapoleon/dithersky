import { within, EMBER, HOT, ORANGE, RAMP, RED, block, buffer, dot, fill, keycap, lamp, pipe, post, recess, screw, shadow, vent, finish, type Buf, type Corners } from './solid.ts';

// Draws the interface in code, from the shapes in solid.ts. One unit here is one art pixel, shown as 3 x 3 CSS pixels.
// The letters are finer, at 2 x 2, because they would not fit otherwise. Orange is only used for things that light up.
export const ART = 3;
/** Whole art pixels in a length. */
export const dots = (px: number): number => Math.floor(px / ART + 0.01);
export const LIT = '#ff8a2e';
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
/** Mixes colour a towards colour b. */
export const tone = (a: string, b: string, k: number): string => {
  const B = rgb(b);
  return `#${rgb(a).map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i]! - v) * k))).toString(16).padStart(2, '0')).join('')}`;
};
type Rect = readonly [x: number, y: number, w: number, h: number];

// ------------------------------------------------------------------- keys
export const CELL = 4, CELL0 = 1;
export const cells = (w: number): number => Math.max(1, Math.floor((w - 2) / CELL));
/** The timeline: a row of thick little blocks in a recess. Lit ones glow; the others are dark glass. */
function segments(b: Buf, on: boolean): void {
  const n = cells(b.w), y = CELL0, h = b.h - 3, last = CELL0 + n * CELL - 2;
  if (!on) recess(b, 0, 0, b.w, b.h, 4, { floor: 0, wall: 0.6 });
  for (let i = 0; i < n; i++) {
    const x = CELL0 + i * CELL;
    fill(b, x, y, 3, h - 3, on ? ORANGE : 3); fill(b, x, y, 3, 1, on ? HOT : 5); fill(b, x, y + 1, 1, h - 5, on ? [255, 172, 98] : 4);
    fill(b, x, y + h - 3, 3, 3, on ? EMBER : 1.6); fill(b, x, y + h - 4, 3, 1, on ? [255, 180, 104] : 4);
  }
  // The cells at the ends follow the round corners
  for (let j = y; j < y + h; j++) for (const x of [CELL0, CELL0 + 1, CELL0 + 2, last - 2, last - 1, last]) if (!within(x, j, CELL0, y, last, h, [3, 3, 3, 3])) { b.d[j * b.w + x] = 0; if (!on && within(x, j, 0, 0, b.w, b.h, [4, 4, 4, 4])) dot(b, x, j, x > last - 3 && j > h / 2 ? 0 : 0.6); }
}
/** A timeline's width in CSS pixels, so that whole cells fill it exactly. */
export const snugTimeline = (px: number): number => (Math.floor((dots(px) - 2) / CELL) * CELL + 2) * ART;
/** A slide switch. The square window it uncovers lights up when it is on. */
function rocker(on: boolean): Buf {
  const b = buffer(24, 13), x = on ? 1 : 11;
  recess(b, 0, 0, 24, 13, 4, { floor: 0, wall: 1 }); fill(b, on ? 16 : 4, 4, 4, 4, on ? ORANGE : 3); if (on) fill(b, 16, 4, 3, 1, HOT);
  block(b, x, 1, 12, 10, 3, { front: 2, g: 6.5, rim: 2 }); for (const i of [4, 6, 8]) fill(b, x + i, 3, 1, 4, 3);
  return b;
}
/** A ridged cap with a white line, the same on every slider. `across` is for sliders that run left to right. */
function cap(w: number, h: number, hot: boolean, across: boolean): Buf {
  const b = buffer(w, h);
  block(b, 0, 0, w, h, 2, { front: 2, g: hot ? 7.5 : 6.5, rim: 2 });
  if (across) for (const i of [-2, 0, 2]) fill(b, (w >> 1) + i, 2, 1, h - 6, i ? 3 : 11); else for (const j of [-1, 0, 1]) fill(b, 2, ((h - 2) >> 1) + j, w - 4, 1, j ? 4 : 11);
  return b;
}
/** Holds a blank plate down. */
function rivet(b: Buf, x: number, y: number): void { fill(b, x, y, 3, 3, 2.8); fill(b, x, y, 2, 2, 6.5); dot(b, x, y, 9); dot(b, x + 2, y, 4.3); dot(b, x, y + 2, 4.3); }
const glass = (b: Buf): void => recess(b, 0, 0, b.w, b.h, b.h < 12 ? 3 : 5, { floor: 0, wall: 1, lip: 5.5, glass: true });

type State = 'up' | 'hot' | 'down' | 'on' | 'off' | 'stuck';
const dull = (s: State): boolean => s === 'off' || s === 'stuck'; // greyed out
/** Four keys in a row get different marks, and two of the four have almost none. `v` is the key's place in its row. */
const look = (s: State, r: Corners, v = 0): Parameters<typeof keycap>[1] => ({ r, wear: [v * 7 + 3, [1, 0, 2, 1][v]!, true], g: s === 'hot' ? 7.4 : dull(s) ? 5 : s === 'on' ? 5.4 : 6.8, rim: dull(s) ? 1.2 : 2.4, sink: s === 'stuck' ? 1 : undefined, down: s === 'down' || s === 'on' });
const draws: Record<string, (b: Buf, s: State, r: Corners, v: number) => void> = {
  flat: (b, s, r, v) => keycap(b, look(s, r, v)),
  pad: (b, s, r, v) => keycap(b, { ...look(s, r, v), front: b.h < 20 ? 3 : 4 }),
  // The key that is always ready, with a light along its front
  main: (b, s, r, v) => { keycap(b, { ...look(s, r, v), front: b.h < 30 ? 3 : 5, ...(dull(s) ? {} : { g: s === 'hot' ? 10 : 9, rim: 2 }) }); if (!dull(s)) { fill(b, 4, b.h - 3, b.w - 8, 1, ORANGE); if (s !== 'down') fill(b, 5, b.h - 3, 4, 1, HOT); } },
  // Nothing to change here: it gives a little, and stops
  lock: (b, s, r, v) => {
    const d = s === 'down' ? 1 : 0, front = b.h < 20 ? 3 : 4;
    keycap(b, { r, g: 4.3, rim: 1.3, front, sink: d, wear: [v * 5 + 2, 1, true] });
    if (b.h > 20) for (const x of [4, b.w - 7]) for (const y of [4 + d, b.h - front - 7 + d]) rivet(b, x, y);
  },
  // A preset: a plate that holds the picture and its name
  card: (b, s, r, v) => keycap(b, { ...look(s, r, v), g: s === 'hot' ? 7.2 : s === 'down' ? 5.4 : 6.4, front: 3 }),
  shot: (b, s) => recess(b, 0, 0, b.w, b.h, 2, { floor: 0, wall: s === 'hot' ? 9 : 1, lip: s === 'hot' ? 10 : 5 }),
  drop: (b) => { glass(b); const k = buffer(12, b.h - 2); keycap(k, { r: [2, 4, 4, 2], front: 2 }); for (let j = 0; j < k.h; j++) for (let i = 0; i < 12; i++) { const v = k.d[j * 12 + i]!; if (v >>> 24 === 255) b.d[(j + 1) * b.w + b.w - 13 + i] = v; } const y = (b.h >> 1) - 2; for (let j = 0; j < 3; j++) fill(b, b.w - 9 + j, y + j, 5 - 2 * j, 1, 11); },
  screen: (b) => glass(b),
  graph: (b) => { glass(b); for (let i = 5; i < b.w - 2; i += 5) for (let j = 5; j < b.h - 2; j += 5) dot(b, i, j, 2.6); },
  tray: (b) => recess(b, 0, 0, b.w, b.h, 4, { floor: 1.5, wall: 0.8, lip: 3.6 }),
  segments: (b, s) => segments(b, s === 'on'),
  // The sign, on its rods: a thick rounded block around a dark well
  sign: (b) => { block(b, 0, 0, b.w, b.h, 7, { front: 6, wear: [b.w * 3 + b.h, 5] }); recess(b, 4, 4, b.w - 8, b.h - 14, 5); },
};
const STATES: Record<string, State[]> = { segments: ['up', 'on'], pad: ['up', 'hot', 'down', 'on', 'off', 'stuck'], flat: ['up', 'hot', 'down', 'on', 'off', 'stuck'], main: ['up', 'hot', 'down', 'off', 'stuck'], card: ['up', 'hot', 'down'], shot: ['up'], lock: ['up', 'down'] };
export type Skin = 'card' | 'flat' | 'pad' | 'main' | 'lock' | 'shot' | 'screen' | 'graph' | 'tray' | 'segments' | 'drop' | 'sign';

// ------------------------------------------------------------------ icons
// One letter is one art pixel: # is the shape, o is its one darker tone, and a dot shows the key behind.
const SMALL: Record<string, string> = {
  undo: '..#..../.##..../######./.##...#/..#...#/......#/..####.', redo: '....#../....##./.######/#...##./#...#../#....../.####..',
  link: '.....##/...oo##/##oo.../##...../##oo.../...oo##/.....##', save: '...#.../...#.../.#####./..###../...#.../#.....#/#######',
  pause: '.##.##./.##.##./.##.##./.##.##./.##.##./.##.##./.##.##.', play: '##...../####.../######./#######/######./####.../##.....',
  dice: '#######/#.###.#/#######/###.###/#######/#.###.#/#######', maths: '..##.../.#...../###..../.#.o.o./.#..o../.#.o.o./#......',
  sound: '...#.../..##.o./####..o/####..o/####..o/..##.o./...#...', mute: '...#.../..##.../####o.o/####.o./####o.o/..##.../...#...',
  help: '.####../##..##./....##./...##../..##.../......./..##...', flip: '.....#./#######/.....#./......./.#...../#######/.#.....',
  close: '##...##/###.###/.#####./..###../.#####./###.###/##...##', center: '...#.../...#.../......./##.#.##/......./...#.../...#...',
  next: '#...##./##..##./###.##./######./###.##./##..##./#...##.', camera: '..###../#######/##...##/##.o.##/##...##/#######/.......',
};
type Dot = (x: number, y: number, c?: string) => void;
type Box = (x: number, y: number, w: number, h: number, c?: string) => void;
type Disc = (cx: number, cy: number, r: number, c?: string) => void;
const LARGE: Record<string, string> = {};
/** The keypad's icons, 11 by 11 dots unless told otherwise. */
function mk(name: string, f: (p: Dot, b: Box, d: Disc) => void, n = 11): void {
  const a = Array.from({ length: n }, () => Array<string>(n).fill('.'));
  const p: Dot = (x, y, c = '#') => { if (x >= 0 && y >= 0 && x < n && y < n) a[y]![x] = c; };
  f(p, (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p(x + i, y + j, c); }, (cx, cy, r, c) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - cx, y - cy) <= r) p(x, y, c); });
  LARGE[name] = a.map((r) => r.join('')).join('/');
}
mk('planet', (_p, _b, d) => { d(5, 5, 5.3, 'o'); d(4.2, 4.2, 4.2); });
mk('light', (p, b, d) => { d(5, 5, 2.3); b(5, 0, 1, 2); b(5, 9, 1, 2); b(0, 5, 2, 1); b(9, 5, 2, 1); for (const x of [1, 9]) for (const y of [1, 9]) p(x, y, 'o'); });
LARGE.rings = '.........##/...###.#..#/..#####...#/.#######.#./.######..#./.####..#.../#.#..###.../#...####.../#..#####.../.##.###..../...........';
mk('nebula', (_p, b, d) => { d(4, 4, 2.6); d(7.4, 5, 2.2); b(0, 5, 11, 3); b(1, 8, 9, 1, 'o'); });
mk('ringworld', (p, _b, d) => { for (let i = 0; i < 40; i++) { const a = (i / 40) * 2 * Math.PI, x = Math.round(5 + Math.cos(a) * 5), y = Math.round(5 + Math.sin(a) * 2.6); for (const e of [-1, 0, 1]) p(x, y + e, Math.sin(a) < -0.2 ? 'o' : '#'); } d(5, 5, 1.1); });
mk('merger', (p, _b, d) => { for (let i = 0; i < 16; i++) { const a = i * 0.2, r = 2 + i * 0.22; p(Math.round(3 - Math.cos(a) * r * 0.9), Math.round(4 - Math.sin(a) * r * 0.8), 'o'); p(Math.round(7 + Math.cos(a) * r * 0.9), Math.round(6 + Math.sin(a) * r * 0.8), 'o'); } d(3, 4, 1.9); d(7.4, 6.6, 1.6); });
mk('wormhole', (_p, b, d) => { d(5, 5, 5.3); d(5, 5, 3.9, '.'); d(5, 5, 2.9, 'o'); d(5, 5, 1.6, '.'); b(5, 5, 1, 1); });
mk('comet', (_p, b, d) => { for (let i = 0; i < 7; i++) { b(4 + i, 5 - i, 1, 2, 'o'); b(5 + i, 6 - i, 1, 2); b(6 + i, 8 - i, 1, 1, 'o'); } d(3, 7.6, 2.7); });
mk('pulsar', (p, _b, d) => { for (let i = 0; i < 5; i++) for (const s of [0, 1]) for (let j = 0; j <= (i < 3 ? 1 : 0); j++) for (const [x, y] of [[10 - i, i + j], [10 - i - j, i]] as const) p(s ? 10 - x : x, s ? 10 - y : y, 'o'); d(5, 5, 2.4); });
mk('remnant', (p, b, d) => { d(5, 5, 5.3, 'o'); d(5, 5, 4.6); d(5, 5, 2.9, '.'); for (const [x, y] of [[2, 1], [9, 3], [8, 9], [1, 7]] as const) p(x, y, '.'); for (const [x, y] of [[3, 4], [7, 6], [5, 2]] as const) p(x, y, 'o'); b(5, 5, 1, 1); });
mk('stars', (_p, b) => { b(4, 1, 1, 9); b(0, 5, 9, 1); b(3, 4, 3, 3); b(9, 0, 1, 3, 'o'); b(8, 1, 3, 1, 'o'); });
mk('style', (_p, b) => { for (let i = 0; i < 5; i++) b(9 - i, i, 2, 1, 'o'); b(3, 5, 3, 1); b(2, 6, 4, 2); b(1, 8, 4, 1); b(0, 9, 3, 1); });
mk('camera', (_p, b, d) => { b(3, 1, 5, 1); b(0, 2, 11, 8); d(5, 6, 2.6, '.'); d(5, 6, 1.5, 'o'); });
mk('photo', (p, b, d) => { b(5, 2, 7, 1); b(4, 3, 9, 1); b(0, 4, 17, 11); for (const x of [0, 16]) for (const y of [4, 14]) p(x, y, '.'); d(8, 9, 4.2, '.'); d(8, 9, 3, 'o'); b(13, 6, 2, 1, 'o'); }, 17);
LARGE.motion = '...#####..#/..##...##.#/.##.....###/##.....####/#........../#........../#.........#/##.......##/.##.....##./..##...##../...#####...';
mk('presets', (_p, b) => { b(0, 0, 5, 5); b(6, 0, 5, 5); b(0, 6, 5, 5); b(6, 6, 5, 5, 'o'); });
mk('today', (p, b) => { p(2, 0); p(8, 0); b(0, 1, 11, 3); b(0, 4, 11, 7, 'o'); b(6, 7, 3, 2); });
mk('dice', (p, b) => { b(0, 0, 11, 11); for (const x of [0, 10]) for (const y of [0, 10]) p(x, y, '.'); for (const x of [2, 7]) for (const y of [2, 7]) b(x, y, 2, 2, '.'); });
mk('ground', (_p, b) => { for (let i = 0; i < 4; i++) b(2 - i, 5 + i, 1 + 2 * i, 1, 'o'); for (let i = 0; i < 8; i++) b(6 - i + (i > 5 ? 1 : 0), 1 + i, 1 + 2 * i, 1); b(0, 9, 11, 1); });
mk('hole', (_p, b, d) => { d(5, 5, 4.4); d(5, 5, 2.9, '.'); b(0, 6, 11, 1, 'o'); });
mk('galaxy', (p, _b, d) => { for (let i = 0; i < 30; i++) for (const s of [0, Math.PI]) { const a = i * 0.11 + s, r = 2.4 + i * 0.1; p(Math.round(5 + Math.cos(a) * r), Math.round(5 + Math.sin(a) * r), i > 17 ? 'o' : '#'); } d(5, 5, 1.5); });
mk('cluster', (p, _b, d) => { const at = [[2, 2], [9, 1], [5, 5], [1, 9], [9, 8]] as const; for (const [x, y] of at) for (let i = 0; i <= 6; i++) p(Math.round(5 + ((x - 5) * i) / 6), Math.round(5 + ((y - 5) * i) / 6), 'o'); for (const [x, y] of at) d(x, y, 1.1); });
mk('note', (_p, b) => { b(3, 0, 7, 2); b(3, 2, 1, 7); b(9, 2, 1, 6); b(1, 8, 3, 2); b(7, 7, 3, 2); });
LARGE.eye = '.........../.........../...#####.../.###...###./###.ooo.###/##..ooo..##/###.ooo.###/.###...###./...#####.../.........../...........';
mk('card', (_p, b) => { b(4, 0, 3, 2, 'o'); b(0, 2, 11, 8); b(2, 4, 3, 4, '.'); b(6, 4, 3, 1, '.'); b(6, 6, 3, 1, '.'); });
// The cat is cut out of the disc
mk('github', (p, b, d) => { d(6, 6, 6.3); p(3, 2, '.'); p(9, 2, '.'); b(3, 3, 2, 1, '.'); b(8, 3, 2, 1, '.'); b(3, 4, 7, 1, '.'); b(2, 5, 9, 2, '.'); b(3, 7, 7, 1, '.'); b(5, 8, 3, 5, '.'); }, 13);

/** An icon as an inline SVG in the text's colour: 7 dots wide, or 11 to 13 when `large`, or 17 for the photo key. */
export function icon(name: string, large = false): SVGSVGElement {
  const rows = (large ? LARGE : SMALL)[name]!.split('/'), n = rows.length;
  const path = (c: string): string => rows.flatMap((r, y) => [...r].map((q, x) => (q === c ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.width = svg.style.height = `${n * ART}px`;
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', !large ? 'icon' : n > 13 ? 'icon huge' : 'icon big'); svg.setAttribute('shape-rendering', 'crispEdges');
  // Icons are cut into the key, so the edge above each hole catches the light, just as the lower edge of a raised key does
  const cut = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') !== '.', lip = rows.flatMap((_, y) => Array.from({ length: n }, (_, x) => (cut(x, y) && !cut(x, y - 1) ? `M${x} ${y - 1}h1v1h-1z` : ''))).join('');
  svg.innerHTML = `<path class="lip" d="${lip}"/><path fill="currentColor" d="${path('#')}"/><path class="second" d="${path('o')}"/>`;
  return svg;
}

// ------------------------------------------------- metal behind DOM elements
const scratch = document.createElement('canvas');
export function paintTo(c: HTMLCanvasElement, b: Buf): void {
  if (c.width !== b.w || c.height !== b.h) { c.width = b.w; c.height = b.h; }
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.d.buffer), b.w, b.h), 0, 0);
}
const toURL = (b: Buf): string => { paintTo(scratch, b); return `url(${scratch.toDataURL()})`; };
const big = document.createElement('canvas');
/** The same at full size, for a box that is not a whole number of dots: the right and bottom halves line up with its far edges. */
function fitted(b: Buf, W: number, H: number): string {
  paintTo(scratch, b); big.width = W; big.height = H;
  const g = big.getContext('2d')!, hw = b.w >> 1, hh = b.h >> 1; g.imageSmoothingEnabled = false;
  for (const [sy, sh, y] of [[0, hh, 0], [hh, b.h - hh, H - (b.h - hh) * ART]] as const) for (const [sx, sw, x] of [[0, hw, 0], [hw, b.w - hw, W - (b.w - hw) * ART]] as const) { g.clearRect(x, y, sw * ART, sh * ART); g.drawImage(scratch, sx, sy, sw, sh, x, y, sw * ART, sh * ART); }
  return `url(${big.toDataURL()})`;
}
const sprites = new Map<string, string>();
function sprite(kind: Skin, W: number, H: number, s: State, r: Corners, v: number): string {
  const id = `${kind}|${W}|${H}|${s}|${r}|${v}`;
  let u = sprites.get(id);
  if (!u) {
    if (sprites.size > 900) sprites.clear();
    const row = kind === 'segments', b = buffer(row ? dots(W) : Math.ceil(W / ART), Math.ceil(H / ART));
    draws[kind]!(b, s, r, v); u = row ? toURL(b) : fitted(b, W, H); sprites.set(id, u);
  }
  return u;
}
const ROUND = 4, TIGHT = 2;
/** In a group, only the corners at the outside are round. The ones between two keys are nearly square. */
function corners(el: HTMLElement): Corners {
  const box = el.parentElement;
  if (!box || !('group' in box.dataset)) return [ROUND, ROUND, ROUND, ROUND];
  const x0 = el.offsetLeft, y0 = el.offsetTop, x1 = x0 + el.offsetWidth, y1 = y0 + el.offsetHeight;
  let l = false, r = false, t = false, b = false;
  for (const q of box.children as Iterable<Element> as Iterable<HTMLElement>) {
    if (q === el || !q.offsetWidth) continue;
    const a0 = q.offsetLeft, b0 = q.offsetTop, a1 = a0 + q.offsetWidth, b1 = b0 + q.offsetHeight, row = b0 < y1 - 8 && b1 > y0 + 8, col = a0 < x1 - 8 && a1 > x0 + 8;
    if (row) { if (a0 < x0) l = true; else r = true; }
    if (col) { if (b0 < y0) t = true; else b = true; }
  }
  const c = (p: boolean, q: boolean): number => (p || q ? TIGHT : ROUND);
  return [c(l, t), c(r, t), c(r, b), c(l, b)];
}
const watch = new ResizeObserver((list) => {
  for (const { target } of list) {
    const el = target as HTMLElement, kind = el.dataset.skin as Skin, W = el.offsetWidth, H = el.offsetHeight;
    if (W < 16 || H < 12) continue;
    const r = corners(el);
    let v = 0; if (el.tagName === 'BUTTON') for (let q = el.previousElementSibling; q; q = q.previousElementSibling) v++;
    v &= 3;
    for (const s of STATES[kind] ?? (['up'] as State[])) el.style.setProperty(`--${s}`, sprite(kind, W, H, s, r, v));
    el.style.backgroundSize = kind === 'segments' ? `${dots(W) * ART}px ${Math.ceil(H / ART) * ART}px` : `${W}px ${H}px`;
  }
});
/** Draws metal behind an element and keeps it fitted. The pressed and hover looks are plain CSS. */
export function skin<T extends HTMLElement>(el: T, kind: Skin): T { el.dataset.skin = kind; watch.observe(el); return el; }
/** Call before throwing elements away. */
export function unskin(root: Element): void { for (const el of root.querySelectorAll('[data-skin]')) watch.unobserve(el); }

/** Fixed sprites, as CSS variables. */
export function installSprites(): void {
  const st = document.documentElement.style, put = (k: string, b: Buf): void => st.setProperty(k, toURL(b));
  RAMP.forEach((c, i) => st.setProperty(`--g${i}`, c));
  put('--rocker-off', rocker(false)); put('--rocker-on', rocker(true));
  for (const [k, c] of [['on', ORANGE], ['off', null], ['bad', RED]] as const) { const b = buffer(5, 5), s = buffer(5, 4); lamp(b, 0, 0, c); put(`--lamp-${k}`, b); fill(s, 0, 0, 5, 4, 1.4); fill(s, 1, 1, 3, 2, c ?? 3); fill(s, 1, 1, 1, 1, c ? HOT : 4.5); put(`--led-${k}`, s); }
  for (const hot of [false, true]) { const x = hot ? '-hot' : ''; put(`--thumb${x}`, cap(9, 11, hot, true)); put(`--cap${x}`, cap(11, 8, hot, false)); }
  // A rod with a clamp at each end
  const rod = buffer(9, 8);
  [5, 8, 9.5, 6, 3].forEach((c, i) => fill(rod, 2 + i, 0, 1, 8, c)); for (const y of [0, 5]) block(rod, 0, y, 9, 3, 1, { g: 5, dull: true });
  put('--rod', rod);
  // A fader's groove, with marks on both sides. The lit marks are a second picture, shown up to the value
  for (const on of [false, true]) {
    const m = buffer(22, 32);
    for (let i = 0; i < 13; i++) { const y = 4 + i * 2, l = i % 6 ? 2 : 4, c = on ? (i % 6 ? ORANGE : HOT) : i % 6 ? 5 : 8; fill(m, 6 - l, y, l, 1, c); fill(m, 16, y, l, 1, c); }
    if (on) fill(m, 10, 4, 2, 28, ORANGE); else { fill(m, 9, 0, 4, 32, 0); fill(m, 12, 0, 1, 32, 4); }
    put(on ? '--slot-on' : '--slot', m);
  }
}

// --------------------------------------------------------------- the console
export interface Box2 { kind: string; x: number; y: number; w: number; h: number }
const DEEP = 9; // how far the front of a unit reaches below its top
/** The scale: a black screen with a slider across it. The long marks below sit between the ones above. The page adds the names and the lit mark. */
function scaleScreen(b: Buf, q: Box2): void {
  const y = q.y + 13, x0 = q.x + 12, span = q.w - 31, n = span < 120 ? 24 : 48, step = n / 6;
  recess(b, q.x, q.y, q.w, q.h, 5, { floor: 0, wall: 1, glass: true });
  for (let i = 0; i <= n; i++) { const x = x0 + Math.round((i * span) / n), at = i % step; if (at) fill(b, x, y - 3, 1, 2, 4); else fill(b, x, y - 4, 1, 3, 8); if (at !== step / 2) fill(b, x, y + 3, 1, 2, 4); else fill(b, x, y + 3, 1, 3, 8); }
  fill(b, x0 - 4, y, span + 9, 1, 2.5); fill(b, x0 - 4, y + 1, span + 9, 1, 5);
}
/** The console, drawn around the boxes the page has laid out: thick units joined by pipes, and panels that rise behind them. On small windows it is one block. */
export function consoleMetal(w: number, h: number, mode: string, boxes: Box2[]): Buf {
  const b = buffer(w, h), get = (k: string): Box2 | undefined => boxes.find((q) => q.kind === k), [info, ctl, pad] = (['info', 'controls', 'keypad'] as const).map(get), dial = get('dial'), split = mode === 'wide' || mode === 'mid';
  if (!split) block(b, 0, 0, w, h + 3, 7, { front: w < 213 ? 6 : DEEP, wear: [w, 12] }); // thinner on phones, where height is scarce
  else {
    const riser = (q: Box2, seat: Box2): void => { shadow(b, q.x - 4, q.y - 4, q.w + 8, seat.y - q.y + 11, 8, 0.4); block(b, q.x - 4, q.y - 4, q.w + 8, seat.y - q.y + 15, 8, { g: 4.5, wear: [q.w, 5] }); };
    if (dial && ctl) riser(dial, ctl);
    if (mode === 'mid' && info && pad) riser(info, pad);
    const row = (mode === 'wide' ? [info, ctl, pad] : [ctl, pad]).filter((q): q is Box2 => !!q);
    row.forEach((q, i) => { const next = row[i + 1]; if (next) for (const y of [11, 30, 49]) pipe(b, q.x + q.w - 1, next.y + y, next.x - q.x - q.w + 2); });
    for (const q of row) { shadow(b, q.x, q.y + 2, q.w, q.h + DEEP - 2, 7, 0.45); block(b, q.x, q.y, q.w, q.h + DEEP, 7, { front: DEEP, wear: [q.kind.length * 13 + 4, Math.round(q.w / 16)] }); }
  }
  for (const q of boxes) if (q.kind === 'dial') scaleScreen(b, q); else if (q.kind === 'well') recess(b, q.x, q.y, q.w, q.h, 5, { wall: 1.5 }); else if (q.kind === 'plate') recess(b, q.x, q.y, q.w, q.h, 5, { floor: 2.4, wall: 1.5 });
  return b;
}
/** The face of an ID card: a metal plate with a window for the picture, a strip under it, and a screen for the text. */
export function cardMetal(w: number, h: number, pic: Rect, strip: Rect, text: Rect): Buf {
  const b = buffer(w, h), x = pic[0] + pic[2] + 1;
  fill(b, 0, 0, w, h, 0); block(b, 1, 1, w - 2, h - 2, 7, { front: 3, wear: [77, 9] });
  for (const [r, round] of [[pic, 6], [strip, 6], [text, 6]] as const) recess(b, r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2, round, { floor: 0, wall: 1, lip: 8, glass: r !== pic });
  // The bridge between the two halves carries the fittings
  lamp(b, x, strip[1] - 1, ORANGE); lamp(b, x, strip[1] + 5, null); for (let i = 0; i < 9; i++) { fill(b, x, pic[1] + 34 + i * 4, 6, 1, 1); fill(b, x + 1, pic[1] + 35 + i * 4, 6, 1, 7); }
  return b;
}

// ------------------------------------------------- the case and its lift
/** The top bar: its face, then its front, with the slot the sheet comes out of. */
export const FACE = 26, HEAD = FACE + 11;
const canvasOf = (b: Buf): HTMLCanvasElement => { const c = document.createElement('canvas'); paintTo(c, b); return c; };
/** The bottom bar: how far its middle rises above it, how tall its face is, and where the raised part starts and ends. */
export const RAISED = 9, BASE = 16, /* .foot in style.css sits 2 dots inside this */ inset = (W: number): number => (W > 150 ? 21 : 13);
export interface CaseParts { top: HTMLCanvasElement; bottom: HTMLCanvasElement; middle: HTMLCanvasElement }
/** The settings panel in parts: two solid bars, and a sheet with free sides that rolls out between them. Without `tabs`, the bottom bar has a grille where they would be. */
export function caseParts(W: number, H: number, tabs: boolean): CaseParts {
  // The bottom bar is as thick as the console below it
  const deep = W > 150 ? DEEP : 6, top = buffer(W, HEAD), bottom = buffer(W, RAISED + BASE + deep), middle = buffer(W, H), S = 6, at = inset(W), w = W - 2 * at;
  // The sheet has a row of holes along each side, where the bars grip it. `from` keeps them in step across two pictures
  const sheet = (b: Buf, y0: number, from: number): void => {
    for (let y = y0; y < b.h; y++) for (let x = S; x < W - S; x++) dot(b, x, y, 2.7 + finish(x, y - from)); fill(b, S, y0, 1, b.h - y0, 5); fill(b, W - S - 1, y0, 1, b.h - y0, 1.5);
    for (let y = y0; y < b.h; y++) { const k = (((y - from) % 9) + 9) % 9; if (k < 4) for (const x of [S + 2, W - S - 4]) fill(b, x, y, 2, 1, k < 3 ? 0 : 4.4); }
  };
  block(top, 0, 0, W, HEAD, [-10, -10, -2, -2], { front: 11, wear: [31, 7] });
  recess(top, 8, 6, Math.min(88, W - 53), 14, [5, 5, 9, 5], { floor: 0, wall: 1, glass: true });
  if (W > 150) { const n = Math.min(8, Math.floor((W - 148) / 3)); vent(top, 103, 10, n - 1, 6); vent(top, 103 + 3 * (n - 1), 12, 1, 2); }
  // The slot, cut into the front. The sheet comes out of it and hangs over the rest of the front
  const slot = FACE + 3; fill(top, S - 2, slot, W - 2 * S + 4, 2, 0); for (const x of [S - 2, W - S]) { fill(top, x, slot, 2, 6, 0); fill(top, x, slot + 6, 2, 1, 4.4); }
  fill(top, S - 2, slot - 1, W - 2 * S + 4, 1, 1.2);
  sheet(top, slot + 2, HEAD + 4); [0.6, 0.34, 0.15].forEach((v, j) => fill(top, S, slot + 2 + j, W - 2 * S, 1, 0, v));
  // The bottom bar stays put while the top one moves, so the tabs are down here. They sit across its top edge, where it bulges, all in one piece
  shadow(bottom, at + 2, 2, w - 4, RAISED, 5, 0.35); block(bottom, 0, RAISED, W, BASE + deep, [-2, -2, -9, -9], { front: deep, wear: [58, 7], joint: [at, 0, w, RAISED + 4, [-5, -5, 0, 0]] });
  for (const x of [at > 13 ? 8 : 4, W - (at > 13 ? 14 : 10)]) screw(bottom, x, RAISED + 5);
  if (!tabs) { recess(bottom, at + 3, 3, w - 6, 13, [-5, -5, -5, -5], { floor: 0.6, wall: 0.4 }); for (let x = at + 9; x < W - at - 9; x += 4) { fill(bottom, x, 5, 2, 9, 5); fill(bottom, x, 5, 1, 9, 6.6); fill(bottom, x, 13, 2, 1, 3); } }
  sheet(middle, 0, 4);
  return { top: canvasOf(top), bottom: canvasOf(bottom), middle: canvasOf(middle) };
}
export interface LiftParts { post: HTMLCanvasElement; sleeve: HTMLCanvasElement; beam: HTMLCanvasElement; foot: HTMLCanvasElement }
/** Posts, sockets, the beam between them, and the cable sockets. `span` is the beam's width. */
export function liftParts(span: number): LiftParts {
  const bar = buffer(9, 42), sleeve = buffer(20, 29), beam = buffer(span, 12), foot = buffer(13, 5);
  post(bar, 0, 0, 42); fill(bar, 0, 20, 9, 1, 0, 0.35);
  block(sleeve, 0, 0, 20, 40, -4); recess(sleeve, 5, 6, 10, 12, 3, { floor: 2.5 }); screw(sleeve, 7, 9);
  block(beam, 0, 0, span, 12, -2, { front: 3, g: 4 }); for (let x = 21; x + 12 < span - 18; x += 16) recess(beam, x, 2, 11, 5, 2, { floor: 0, wall: 0, lip: 6 });
  block(foot, 0, 0, 13, 8, 2, { g: 4 });
  return { post: canvasOf(bar), sleeve: canvasOf(sleeve), beam: canvasOf(beam), foot: canvasOf(foot) };
}
