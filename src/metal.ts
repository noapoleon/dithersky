// Draws the interface in code. One unit here is one art pixel, shown as 2 x 2 CSS pixels.
// Greys are neutral, light comes from the top left, and orange is only used for things that light up.
export const ART = 2;
/** Dark to light. */
export const G = ['#171717', '#232324', '#313132', '#434344', '#5a5a5c', '#7d7d7f', '#aeaeb0', '#e5e5e6'] as const;
export const LIT = '#ff8a2e', LIT_TOP = '#ffc58a';
const INK = '#09090a', SHELL = '#3a3a3b', PLATE = '#49494a', PIT = '#151516', FRAME = '#777778', KEY = '#545455', LIGHT = '#b2b2b3', RIM = '#737374', MARK = '#e4e4e5';

export interface Buf { w: number; h: number; d: Uint32Array<ArrayBuffer> }
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const packed = new Map<string, number>();
const K = (h: string): number => {
  let v = packed.get(h);
  if (v === undefined) { const [r, g, b] = rgb(h); v = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; packed.set(h, v); }
  return v;
};
/** Mixes colour a towards colour b. */
export const tone = (a: string, b: string, k: number): string => {
  const B = rgb(b);
  return `#${rgb(a).map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i]! - v) * k))).toString(16).padStart(2, '0')).join('')}`;
};

export const buffer = (w: number, h: number): Buf => ({ w, h, d: new Uint32Array(w * h) });
const px = (b: Buf, x: number, y: number, c: string): void => { if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.d[y * b.w + x] = K(c); };
const R = (b: Buf, x: number, y: number, w: number, h: number, c: string): void => {
  const k = K(c), x0 = Math.max(0, x), x1 = Math.min(b.w, x + w);
  if (x1 > x0) for (let j = Math.max(0, y); j < Math.min(b.h, y + h); j++) b.d.fill(k, j * b.w + x0, j * b.w + x1);
};
const rnd = (a: number, b: number, c: number): number => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1597334677);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};


// ------------------------------------------------------------------ parts
const CUTS: number[][] = [[], [1], [2, 1], [3, 1, 1], [4, 2, 1, 1]];
const rr = (b: Buf, x: number, y: number, w: number, h: number, r: number, c: string): void => { const t = CUTS[r]!; for (let j = 0; j < h; j++) { const i = t[j] || t[h - 1 - j] || 0; R(b, x + i, y + j, w - 2 * i, 1, c); } };
type Rect = readonly [x: number, y: number, w: number, h: number];
/** A solid part made of joined blocks: inked outline, lit top left edge, and an optional seam inside. */
function form(b: Buf, rects: readonly Rect[], base: string, o: { r?: number; seam?: number } = {}): void {
  const x0 = Math.min(...rects.map((q) => q[0])) - 4, y0 = Math.min(...rects.map((q) => q[1])) - 4, w = Math.max(...rects.map((q) => q[0] + q[2])) - x0 + 4, h = Math.max(...rects.map((q) => q[1] + q[3])) - y0 + 4, r = o.r ?? 2;
  const solid = new Uint8Array(w * h), d = new Int16Array(w * h);
  for (const [x, y, a, c] of rects) for (let j = 0; j < c; j++) solid.fill(1, (y - y0 + j) * w + x - x0, (y - y0 + j) * w + x - x0 + a);
  const full = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && solid[y * w + x] === 1, at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
  // Outer corners lose a few dots; inner ones stay square
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!full(x, y)) continue;
    let cut = false;
    if (!full(x - r, y) || !full(x + r, y)) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      let i = 0, j = 0;
      while (i < r && full(x + sx * (i + 1), y)) i++;
      while (j < r && full(x, y + sy * (j + 1))) j++;
      if (i + j < r) cut = true;
    }
    d[y * w + x] = cut ? 0 : 99;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) d[y * w + x] = Math.min(at(x, y), 1 + Math.min(at(x - 1, y), at(x, y - 1)));
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (at(x, y)) d[y * w + x] = Math.min(at(x, y), 1 + Math.min(at(x + 1, y), at(x, y + 1)));
  const T = (k: number): string => tone(base, k > 0 ? '#ffffff' : '#000000', Math.abs(k)), hi = T(0.5), mid = T(0.2), lo = T(-0.45), soft = T(-0.14), seam = T(-0.6), lip = T(0.14);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = at(x, y);
    if (!k) continue;
    const gy = at(x, y + 1) - at(x, y - 1), gx = at(x + 1, y) - at(x - 1, y), lit = gy > 0 || (gy === 0 && gx > 0), gap = rnd(x >> 4, y >> 4, w) < 0.18;
    px(b, x + x0, y + y0, k === 1 ? INK : k === 2 ? (lit ? (gap ? mid : hi) : lo) : k === 3 ? (lit ? mid : soft) : o.seam && k === o.seam ? seam : o.seam && k === o.seam + 1 && lit ? lip : base);
  }
}
/** A hole cut into a panel; its rim catches light at the bottom. */
function pit(b: Buf, x: number, y: number, w: number, h: number, c = PIT, r = 2): void { rr(b, x - 1, y, w + 2, h + 2, r, RIM); rr(b, x - 1, y - 1, w + 2, h + 2, r, INK); rr(b, x, y, w, h, r, c); R(b, x + r, y, w - 2 * r, 2, tone(c, '#000000', 0.6)); }
const plate = (b: Buf, x: number, y: number, w: number, h: number, c = PLATE): void => form(b, [[x, y, w, h]], c, { r: 1 });
const stud = (b: Buf, x: number, y: number): void => { rr(b, x - 4, y - 4, 9, 9, 3, INK); rr(b, x - 3, y - 3, 7, 7, 2, '#868687'); rr(b, x - 2, y - 2, 6, 6, 2, '#4a4a4b'); rr(b, x - 1, y - 1, 3, 3, 1, INK); };
const grille = (b: Buf, x: number, y: number, n: number, m: number): void => { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { R(b, x + i * 4, y + j * 4, 2, 2, INK); px(b, x + i * 4 + 1, y + j * 4 + 2, RIM); } };
const slots = (b: Buf, x: number, y: number, n: number, h: number): void => { for (let i = 0; i < n; i++) { rr(b, x + i * 5, y, 3, h, 1, INK); R(b, x + i * 5 + 3, y + 2, 1, h - 3, RIM); } };
const print = (b: Buf, x: number, y: number): void => { R(b, x, y, 5, 5, MARK); R(b, x + 1, y + 1, 3, 3, FRAME); R(b, x + 8, y, 20, 2, MARK); R(b, x + 8, y + 3, 11, 2, MARK); };

// ------------------------------------------------------------------- keys
/** A key: a flat square face with a front below it. Pushed in, it sinks into the shadow of the frame around it. `seat` is the lit edge under a key that stands alone. */
function hard(b: Buf, base: string, down: boolean, seat = true): void {
  const w = b.w, h = b.h, d = down ? 3 : 0, F = h - (seat ? 8 : 7), end = h - (seat ? 2 : 1), k = (v: number): string => tone(base, v > 0 ? '#ffffff' : '#000000', Math.abs(v));
  R(b, 0, 0, w, h, INK); if (seat) R(b, 0, h - 1, w, 1, RIM);
  R(b, 1, 1 + d, w - 2, end - 1 - d, k(-0.52)); R(b, 1, end - 1, w - 2, 1, k(-0.68));
  R(b, 1, 1 + d, w - 2, F, base); R(b, 1, d + F, w - 2, 1, k(-0.16));
  if (down) { R(b, 1, 1 + d, w - 2, 2, k(-0.4)); R(b, 1, 1 + d, 2, F, k(-0.4)); R(b, 3, 3 + d, w - 4, 1, k(-0.18)); return; }
  R(b, 1, 1, w - 2, 1, k(0.38)); R(b, 1, 2, 1, F - 1, k(0.16)); R(b, w - 2, 2, 1, F - 1, k(-0.2));
}
/** The light strip on the front of a key that is always ready, like Save PNG. */
function strip(b: Buf, on: boolean): void { const y = b.h - 6; R(b, 4, y, b.w - 8, 4, '#0c0c0d'); R(b, 5, y + 1, b.w - 10, 2, on ? LIT : '#333334'); if (on) R(b, 6, y + 1, b.w - 12, 1, LIT_TOP); }
export const CELL = 6;
export const cells = (w: number): number => Math.max(1, Math.floor((w - 3) / CELL));
function segments(b: Buf, on: boolean): void {
  const n = cells(b.w), w = n * CELL + 3, h = b.h - 1;
  R(b, 0, 0, w, h, '#0c0c0d'); R(b, 0, h, w, 1, RIM);
  for (let i = 0; i < n; i++) { const x = 2 + i * CELL; R(b, x, 2, CELL - 1, h - 4, on ? LIT : '#262627'); R(b, x, 2, CELL - 1, 1, on ? LIT_TOP : '#333334'); R(b, x, h - 5, CELL - 1, 3, on ? '#c4601a' : '#1f1f20'); }
}
/** A slide switch. The window it uncovers lights up when it is on. */
function rocker(on: boolean): Buf {
  const b = buffer(36, 20), x = on ? 2 : 17;
  pit(b, 1, 1, 34, 17, PIT, 0); R(b, on ? 20 : 4, 5, 12, 9, '#0c0c0d'); R(b, on ? 21 : 5, 6, 10, 7, on ? LIT : '#29292a'); if (on) R(b, 21, 6, 10, 1, LIT_TOP);
  R(b, x, 2, 17, 15, INK); R(b, x + 1, 3, 15, 13, '#6d6d6e'); R(b, x + 1, 3, 15, 10, LIGHT); R(b, x + 1, 3, 15, 1, MARK);
  for (const i of [5, 8, 11]) R(b, x + i, 6, 1, 4, '#4a4a4b');
  return b;
}
/** A ridged cap with a white line, the same on every slider. `across` is for sliders that run left to right. */
function cap(long: number, wide: number, hot: boolean, across: boolean): Buf {
  const b = across ? buffer(long, wide) : buffer(wide, long), m = long >> 1;
  // i runs along the slider, j across it
  const put = (i: number, j: number, n: number, k: number, c: string): void => (across ? R(b, i, j, n, k, c) : R(b, j, i, k, n, c));
  put(0, 0, long, wide, INK);
  for (let i = 1; i < long - 1; i++) {
    const out = Math.abs(i - m) / m, rib = (i - m) % 2 === 0;
    put(i, 1, 1, wide - 2, tone(rib ? (hot ? '#9a9a9b' : '#838384') : '#2a2a2b', '#000000', out * 0.35));
  }
  put(m, 1, 1, wide - 2, '#f4f4f5');
  R(b, 1, 1, b.w - 2, 1, hot ? '#d6d6d7' : '#b2b2b3'); R(b, 1, b.h - 2, b.w - 2, 1, '#242425');
  return b;
}
function glass(b: Buf, dots = false, r = 2): void {
  pit(b, 1, 1, b.w - 2, b.h - 3, '#0f0f10', r);
  for (let j = 4; j < b.h - 3; j += 2) R(b, 2, j, b.w - 4, 1, '#151516');
  if (dots) for (let i = 5; i < b.w - 2; i += 6) for (let j = 5; j < b.h - 3; j += 6) px(b, i, j, '#3d3d3f');
}

type State = 'up' | 'hot' | 'down' | 'on' | 'off';
const near = (c: string, s: State): string => (s === 'hot' ? tone(c, '#ffffff', 0.1) : s === 'on' ? tone(c, '#000000', 0.34) : s === 'off' ? '#363637' : c), pushed = (s: State): boolean => s === 'down' || s === 'on';
const draws: Record<string, (b: Buf, s: State) => void> = {
  key: (b, s) => hard(b, near(KEY, s), pushed(s)),
  flat: (b, s) => hard(b, near(KEY, s), pushed(s), false),
  main: (b, s) => { hard(b, near(LIGHT, s), pushed(s), false); if (s !== 'down') strip(b, s !== 'off'); },
  blank: (b) => { hard(b, '#3d3d3e', false, false); for (const x of [6, b.w - 9]) { R(b, x, 6, 3, 3, INK); px(b, x + 1, 7, RIM); } },
  shot: (b, s) => { R(b, 0, 0, b.w, b.h, s === 'hot' ? MARK : s === 'down' ? LIT : RIM); R(b, 1, 1, b.w - 2, b.h - 2, INK); },
  drop: (b) => { glass(b, false, 0); const x = b.w - 12, y = (b.h >> 1) - 2; R(b, b.w - 14, 3, 1, b.h - 6, INK); R(b, b.w - 13, 3, 11, b.h - 6, KEY); R(b, b.w - 13, 3, 11, 1, G[5]); for (let j = 0; j < 3; j++) R(b, x + 2 + j, y + j, 5 - 2 * j, 1, G[7]); },
  screen: (b) => glass(b), graph: (b) => glass(b, true), tray: (b) => pit(b, 1, 1, b.w - 2, b.h - 3, '#262627'), bay: (b) => { R(b, 0, 0, b.w, b.h - 1, INK); R(b, 0, b.h - 1, b.w, 1, RIM); },
  segments: (b, s) => segments(b, s === 'on'),
};
const STATES: Record<string, State[]> = { segments: ['up', 'on'], key: ['up', 'hot', 'down', 'off'], flat: ['up', 'hot', 'down', 'on', 'off'], main: ['up', 'hot', 'down', 'off'], shot: ['up', 'hot', 'down'] };
export type Skin = 'key' | 'flat' | 'bay' | 'main' | 'blank' | 'shot' | 'screen' | 'graph' | 'tray' | 'segments' | 'drop';

// ------------------------------------------------------------------ icons
const ICONS: Record<string, string> = {
  undo: '..#..../.##..../######./.##...#/..#...#/......#/..####.', redo: '....#../....##./.######/#...##./#...#../#....../.####..',
  link: '...###./..#...#/.#.#..#/#.#.#.#/#..#.#./#...#../.###...', save: '...#.../...#.../.#.#.#./..###../...#.../#.....#/#######',
  pause: '.##.##./.##.##./.##.##./.##.##./.##.##./.##.##./.##.##.', play: '.#...../.###.../.#####./.######/.#####./.###.../.#.....',
  planet: '..###../.#ooo#./#oo##o#/#o##oo#/#ooo#o#/.#ooo#./..###..', nebula: '......./..##.../.#..##./#.....#/#.....#/.#####./.......',
  rings: '..###../.#...##/##..##./#.##..#/.##..##/##...#./..###..', light: '#..#..#/.#...#./..###../#.###.#/..###../.#...#./#..#..#',
  hole: '..###../.#...#./#..o..#/#.o.o.#/#..o..#/.#...#./..###..', moons: '.###.../#ooo#../#ooo#../#ooo#.#/.###.##/....##./...#...',
  sats: '##....#/##.#.#./..###../.#####./..###../.#.#.##/#....##', eye: '......./..###../.#...#./#..#..#/.#...#./..###../.......',
  stow: '.....##/..#..##/..##.##/#######/..##.##/..#..##/.....##', dice: '#######/#.....#/#.#.#.#/#..#..#/#.#.#.#/#.....#/#######',
  style: '....##./...####/..####./.####../.###.../#.#..../##.....', camera: '..##.../#######/#..#..#/#.#o#.#/#..#..#/#######/.......',
  canvas: '##...##/#.....#/......./...#.../......./#.....#/##...##', presets: '###.###/#.#.#.#/###.###/......./###.###/#.#.#.#/###.###',
  maths: '..####./.#...../.#...../###..#./.#..#.#/.#...#./#...#.#', ground: '......./...#.../..###../..####./.######/#######/.......',
  galaxy: '..###../.#...../#..##../#.#o#.#/..##..#/.....#./..###..', cluster: '#....#./...#.../.#...##/....###/.#...#./#..#.../.....#.',
  stars: '...#.../...#.../..###../#######/..###../...#.../...#...', motion: '..####./.#....#/#......#/#...###/#....#./.#....#/..####.',
  sound: '...#.../..##.#./####..#/####..#/####..#/..##.#./...#...', mute: '...#.../..##.../####.../####.../####.../..##.../...#...',
  help: '.#####./#.....#/....##./...#.../...#.../......./...#...', list: '#.#####/......./#.#####/......./#.#####/......./#.#####',
  flip: '#####../#...#../#.#####/#.#...#/#.#...#/###...#/..#####', close: '......./.#...#./..#.#../...#.../..#.#../.#...#./.......', center: '...#.../...#.../......./##.#.##/......./...#.../...#...',
};
type Dot = (x: number, y: number, c?: string) => void;
type Box = (x: number, y: number, w: number, h: number, c?: string) => void;
type Disc = (cx: number, cy: number, r: number, c?: string, edge?: boolean) => void;
const BIG: Record<string, string> = {}, N = 13;
/** The keypad's icons, 13 by 13 dots. */
function mk(name: string, f: (p: Dot, b: Box, d: Disc) => void): void {
  const a = Array.from({ length: N }, () => Array<string>(N).fill('.'));
  const p: Dot = (x, y, c = '#') => { if (x >= 0 && y >= 0 && x < N && y < N) a[y]![x] = c; };
  const box: Box = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p(x + i, y + j, c); };
  const disc: Disc = (cx, cy, r, c, edge) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = Math.hypot(x - cx, y - cy); if (q <= r && (!edge || q > r - 1.05)) p(x, y, c); } };
  f(p, box, disc); BIG[name] = a.map((r) => r.join('')).join('/');
}
mk('planet', (_p, b, d) => { d(6, 6, 6.3, 'o'); d(4.4, 4.4, 4.6, '.'); d(6, 6, 6.3, '#', true); b(4, 3, 2, 2); b(8, 6, 2, 2); b(4, 8, 2, 1); });
mk('light', (p, b, d) => { d(6, 6, 2.9, '#'); b(6, 0, 1, 2); b(6, 11, 1, 2); b(0, 6, 2, 1); b(11, 6, 2, 1); for (const [x, y] of [[2, 2], [10, 2], [2, 10], [10, 10]] as const) { p(x, y); p(x + (x < 6 ? 1 : -1), y + (y < 6 ? 1 : -1)); } });
mk('moons', (_p, b, d) => { d(5, 5, 5.2, 'o'); d(3.6, 3.6, 3.8, '.'); d(5, 5, 5.2, '#', true); b(10, 9, 2, 4); b(9, 10, 4, 2); });
mk('sats', (p, b) => { b(0, 4, 4, 5); b(9, 4, 4, 5); p(1, 6, '.'); p(2, 6, '.'); p(10, 6, '.'); p(11, 6, '.'); b(4, 6, 5, 1); b(5, 3, 3, 7); b(6, 1, 1, 2); b(5, 0, 3, 1); b(6, 5, 1, 3, 'o'); });
mk('rings', (p, b, d) => { d(6, 6, 4.2, '#'); for (let i = 0; i < 13; i++) { const y = 9 - Math.round((i * 6) / 12); p(i, y - 1, '.'); p(i, y, '#'); p(i, y + 1, '.'); } b(3, 4, 4, 1, 'o'); });
mk('nebula', (p, b) => { b(4, 2, 4, 1); b(3, 3, 1, 2); b(8, 3, 1, 1); b(9, 4, 2, 1); b(11, 5, 1, 2); b(12, 7, 1, 2); b(1, 5, 2, 1); b(0, 6, 1, 3); b(1, 9, 11, 1); b(3, 7, 7, 1, 'o'); b(5, 5, 4, 1, 'o'); p(11, 0); p(2, 1); p(7, 12); p(3, 11); });
mk('stars', (p, b) => { b(5, 1, 1, 9); b(1, 5, 9, 1); b(4, 4, 3, 3); b(11, 0, 1, 3); b(10, 1, 3, 1); b(10, 10, 3, 1); b(11, 9, 1, 3); p(1, 11); });
mk('style', (p, b) => { for (let y = 1; y < 12; y++) for (let x = 1; x < 12; x++) if (x < 4 || (x < 8 ? (x + y) & 1 : x & 1 && y & 1)) p(x, y); b(0, 0, 13, 1); b(0, 12, 13, 1); b(0, 0, 1, 13); b(12, 0, 1, 13); });
mk('camera', (p, b, d) => { b(0, 3, 13, 1); b(0, 11, 13, 1); b(0, 3, 1, 9); b(12, 3, 1, 9); b(4, 1, 5, 2); d(6, 7, 2.9, '#', true); p(6, 7); b(10, 5, 1, 1); });
mk('canvas', (_p, b) => { for (const x of [0, 12]) for (const y of [0, 12]) { b(x ? 9 : 0, y, 4, 1); b(x, y ? 9 : 0, 1, 4); } b(4, 4, 5, 5, 'o'); b(4, 4, 5, 1); b(4, 8, 5, 1); b(4, 4, 1, 5); b(8, 4, 1, 5); });
mk('motion', (_p, b, d) => { d(6, 6, 5.6, '#', true); b(8, 0, 5, 6, '.'); b(8, 5, 5, 1); b(9, 4, 3, 1); b(10, 3, 1, 1); b(5, 5, 2, 2); });
mk('presets', (_p, b) => { for (const [x, y, c] of [[0, 0, '#'], [7, 0, '.'], [0, 7, '.'], [7, 7, '.']] as const) { b(x, y, 6, 6); b(x + 1, y + 1, 4, 4, c); } b(9, 2, 2, 2, 'o'); b(2, 9, 2, 2, 'o'); b(9, 9, 2, 2, 'o'); });
mk('ground', (p, b) => { for (let i = 0; i < 6; i++) b(8 - i, 3 + i, 1 + i * 2 - Math.max(0, i - 3), 1, i < 2 ? '#' : 'o'); for (let i = 0; i < 6; i++) p(8 - i, 3 + i); for (let i = 0; i < 5; i++) p(8 + i, 3 + i); b(0, 9, 13, 1); b(0, 11, 13, 1); p(2, 6); p(1, 7); p(3, 7); p(0, 8); b(1, 1, 2, 2); });
mk('hole', (_p, b, d) => { d(6, 6, 6.3, '#', true); d(6, 6, 4.4, 'o', true); d(6, 6, 2.9, '#', true); b(0, 6, 4, 1); b(9, 6, 4, 1); });
mk('galaxy', (p, _b, d) => { d(6, 6, 1.6); for (let i = 0; i < 26; i++) { const a = i * 0.17, r = 2 + i * 0.17; for (const s of [0, Math.PI]) p(Math.round(6 + Math.cos(a + s) * r), Math.round(6 + Math.sin(a + s) * r), i > 18 ? 'o' : '#'); } });
mk('cluster', (p, b) => { for (const [x, y, n] of [[1, 2, 2], [8, 1, 3], [5, 6, 2], [1, 9, 3], [10, 9, 2]] as const) b(x, y, n, n); for (const [x, y] of [[3, 3], [4, 5], [7, 5], [8, 4], [4, 8], [7, 8], [8, 9], [9, 10]] as const) p(x, y, 'o'); });

/** An icon as an inline SVG that follows the text colour. `big` picks the 13-dot set. */
export function icon(name: string, big = false): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), n = big ? N : 7, rows = (big ? BIG : ICONS)[name]!.split('/');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', big ? 'icon big' : 'icon'); svg.setAttribute('shape-rendering', 'crispEdges');
  const path = (ch: string): string => rows.flatMap((r, y) => [...r.slice(0, n)].map((c, x) => (c === ch ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  svg.innerHTML = `<path fill="currentColor" d="${path('#')}"/><path fill="currentColor" opacity=".42" d="${path('o')}"/>`;
  return svg;
}

// ------------------------------------------------- metal behind DOM elements
const scratch = document.createElement('canvas');
export function paintTo(c: HTMLCanvasElement, b: Buf): void {
  if (c.width !== b.w || c.height !== b.h) { c.width = b.w; c.height = b.h; }
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.d.buffer), b.w, b.h), 0, 0);
}
const toURL = (b: Buf): string => { paintTo(scratch, b); return `url(${scratch.toDataURL()})`; };
const sprites = new Map<string, string>();
function sprite(kind: Skin, w: number, h: number, s: State): string {
  const id = `${kind}|${w}|${h}|${s}`;
  let u = sprites.get(id);
  if (!u) {
    if (sprites.size > 900) sprites.clear();
    const b = buffer(w, h); draws[kind]!(b, s); u = toURL(b); sprites.set(id, u);
  }
  return u;
}
const watch = new ResizeObserver((list) => {
  for (const { target } of list) {
    const el = target as HTMLElement, kind = el.dataset.skin as Skin, w = Math.round(el.offsetWidth / ART), h = Math.round(el.offsetHeight / ART);
    if (w < 8 || h < 6) continue;
    for (const s of STATES[kind] ?? (['up'] as State[])) el.style.setProperty(`--${s}`, sprite(kind, w, h, s));
    el.style.backgroundSize = `${w * ART}px ${h * ART}px`;
  }
});
/** Draws metal behind an element and keeps it fitted. The pressed and hover looks are plain CSS. */
export function skin<T extends HTMLElement>(el: T, kind: Skin): T { el.dataset.skin = kind; watch.observe(el); return el; }
/** Call before throwing elements away. */
export function unskin(root: Element): void { for (const el of root.querySelectorAll('[data-skin]')) watch.unobserve(el); }

/** Fixed sprites, as CSS variables. */
export function installSprites(): void {
  const st = document.documentElement.style, put = (k: string, b: Buf): void => st.setProperty(k, toURL(b));
  put('--rocker-off', rocker(false)); put('--rocker-on', rocker(true));
  for (const hot of [false, true]) { const x = hot ? '-hot' : ''; put(`--thumb${x}`, cap(11, 17, hot, true)); put(`--cap${x}`, cap(13, 17, hot, false)); put(`--needle${x}`, cap(13, 19, hot, true)); }
  // A fader's groove, with marks on both sides. The lit marks are a second picture, shown up to the value
  for (const on of [false, true]) {
    const m = buffer(33, 48);
    for (let i = 0; i < 12; i++) { const y = 6 + i * 3, l = i % 11 ? 4 : 7, c = on ? (i % 11 ? LIT : LIT_TOP) : i % 11 ? '#6a6a6b' : MARK; R(m, 11 - l, y, l, 1, c); R(m, 22, y, l, 1, c); }
    if (!on) { R(m, 15, 1, 3, 46, '#070708'); R(m, 18, 2, 1, 45, RIM); }
    put(on ? '--slot-on' : '--slot', m);
  }
}

// --------------------------------------------------------------- the console
export interface Box2 { kind: string; x: number; y: number; w: number; h: number }
/** Darkens what is already drawn: the shadow of something in front. */
const shade = (b: Buf, x: number, y: number, w: number, h: number, k: number): void => {
  for (let j = Math.max(0, y); j < Math.min(b.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(b.w, x + w); i++) {
    const p = j * b.w + i, v = b.d[p]!, f = (n: number): number => Math.round(((v >>> n) & 255) * (1 - k)) << n;
    if (v) b.d[p] = (0xff000000 | f(16) | f(8) | f(0)) >>> 0;
  }
};
/** The scale panel: a groove with marks on both sides. The names and marks are lit from behind by the page. */
function scalePanel(b: Buf, q: Box2): void {
  const y = q.y + 21, x0 = q.x + 24;
  form(b, [[q.x, q.y, q.w, q.h]], '#2e2e2f', { r: 1 });
  for (let i = 0; i <= 60; i++) { const x = x0 + Math.round((i * 252) / 60), big = i % 10 === 0, l = big ? 6 : i % 5 ? 3 : 4, c = big ? MARK : '#6a6a6b'; R(b, x, y - 2 - l, 1, l, c); R(b, x, y + 5, 1, l, c); }
  R(b, x0 - 8, y, 269, 3, '#070708'); R(b, x0 - 8, y + 3, 269, 1, RIM);
}
/** The console, drawn around the boxes the page has laid out. The scale and the keypad stand in front; info and controls are plain wings behind them. */
export function consoleMetal(w: number, h: number, mode: string, boxes: Box2[]): Buf {
  const b = buffer(w, h), get = (k: string): Box2 | undefined => boxes.find((q) => q.kind === k), low = h + 20;
  const dial = get('dial'), pad = get('keypad'), ctl = get('controls');
  if (pad) {
    const top = (dial ?? pad).y - 7, x = Math.max(1, pad.x - 8), W = Math.min(w - 1, pad.x + pad.w + 8) - x, tall = mode === 'narrow' ? pad.y + pad.h + 7 - top : low;
    if (mode === 'wide' && ctl) {
      const y = ctl.y - 9;
      form(b, [[2, y, x + 6, low]], SHELL); form(b, [[x + W - 6, y, w - x - W + 4, low]], SHELL);
      for (const [k, n] of [[0.4, 3], [0.25, 6], [0.2, 10]] as const) { shade(b, x - n, y, n, low, k); shade(b, x + W, y, n, low, k); }
    } else { form(b, [[1, mode === 'mid' ? 5 : 1, w - 2, low]], SHELL); shade(b, x + W, 0, 6, low, 0.35); }
    form(b, [[x, top, W, tall]], FRAME, { seam: mode === 'narrow' ? 0 : 4 });
  } else form(b, [[1, 1, w - 2, low]], SHELL, { seam: 6 });
  for (const q of boxes) {
    if (q.kind === 'plate') plate(b, q.x, q.y, q.w, q.h);
    else if (q.kind === 'dial') scalePanel(b, q);
    else if (q.kind === 'keypad' || q.kind === 'bay') { R(b, q.x - 1, q.y - 1, q.w + 2, q.h + 2, INK); R(b, q.x - 1, q.y + q.h + 1, q.w + 2, 1, q.kind === 'bay' ? RIM : '#a5a5a6'); }
  }
  return b;
}

// ------------------------------------------------- the case and its lift
export const HEAD = 33;
const canvasOf = (b: Buf): HTMLCanvasElement => { const c = document.createElement('canvas'); paintTo(c, b); return c; };
export interface CaseParts { top: HTMLCanvasElement; bottom: HTMLCanvasElement; middle: HTMLCanvasElement; lip: HTMLCanvasElement; sill: HTMLCanvasElement }
/** The settings panel in parts: two caps, and a middle that shows as much as it is open. */
export function caseParts(W: number, H: number): CaseParts {
  const top = buffer(W, HEAD + 1), bottom = buffer(W, 26), middle = buffer(W, H), lip = buffer(W, 3), sill = buffer(W, 2), c = Math.max(0, (W - 238) >> 1);
  form(top, [[0, 7, W, 26], [8, 0, 138, 33]], FRAME); pit(top, 16, 7, 122, 20, '#0f0f10'); grille(top, 150, 15, Math.max(2, Math.min(8, Math.floor((W - 220) / 4))), 3); R(top, 0, HEAD, W, 1, INK);
  form(bottom, [[0, 0, W, 15], [30, 0, W - 60, 24]], FRAME); stud(bottom, 11, 7); stud(bottom, W - 12, 7); print(bottom, 42 + c, 9); grille(bottom, 96 + c, 8, 7, 3); if (W > 220) slots(bottom, 162 + c, 7, 5, 11);
  form(middle, [[3, -20, W - 6, H + 40]], SHELL); R(middle, 11, 0, W - 22, H, '#2b2b2c'); R(middle, 10, 0, 1, H, INK); R(middle, W - 11, 0, 1, H, INK); R(middle, W - 10, 0, 1, H, RIM);
  for (let y = 9; y < H; y += 26) for (const x of [5, W - 9]) rr(middle, x, y, 3, 9, 1, INK);
  R(lip, 11, 0, W - 22, 3, '#0f0f10'); R(sill, 11, 0, W - 22, 1, '#0f0f10'); R(sill, 11, 1, W - 22, 1, RIM);
  return { top: canvasOf(top), bottom: canvasOf(bottom), middle: canvasOf(middle), lip: canvasOf(lip), sill: canvasOf(sill) };
}
export interface LiftParts { post: HTMLCanvasElement; sleeve: HTMLCanvasElement; beam: HTMLCanvasElement; foot: HTMLCanvasElement }
/** Posts, sockets, the beam between them, and the cable sockets. `span` is the beam's width. */
export function liftParts(span: number): LiftParts {
  const post = buffer(14, 64), sleeve = buffer(30, 44), beam = buffer(span, 18), foot = buffer(20, 7);
  R(post, 0, 0, 14, 64, INK); ['#4a4a4b', '#868687', '#d2d2d3', '#aaaaab', '#868687', '#686869', '#686869', '#545455', '#4a4a4b', '#3a3a3b', '#2b2b2c', '#2b2b2c'].forEach((c, i) => R(post, i + 1, 0, 1, 64, c));
  form(sleeve, [[4, 0, 22, 60], [0, 10, 30, 60]], FRAME); R(sleeve, 5, 6, 20, 1, INK); stud(sleeve, 14, 20);
  form(beam, [[0, 0, span, 12], [20, 0, span - 40, 18]], SHELL); for (let x = 30; x + 19 < span - 26; x += 25) pit(beam, x, 5, 19, 6, '#060607');
  form(foot, [[0, 0, 20, 12]], PLATE, { r: 1 });
  return { post: canvasOf(post), sleeve: canvasOf(sleeve), beam: canvasOf(beam), foot: canvasOf(foot) };
}
