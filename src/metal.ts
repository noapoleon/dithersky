import { LIGHT } from './mode.ts';
import { LAP, within, EMBER, HOT, ORANGE, RAMP, block, buffer, dot, fill, keycap, lamp, pipe, post, recess, screw, tray, shadow, type Buf, type Corners } from './solid.ts';

// Draws the interface in code, from the shapes in solid.ts. One unit here is one art pixel, shown as 3 x 3 CSS pixels.
// The letters are finer, at 2 x 2, because they would not fit otherwise. Orange is only used for things that light up.
export const ART = 3;
/** Whole art pixels in a length. */
export const dots = (px: number): number => Math.floor(px / ART + 0.01);
export const LIT = '#ff8a2e';
/** How far the front of a frame reaches below its top. */
const DEEP = 9;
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
  if (!on) recess(b, 0, 0, b.w, b.h, 4, { floor: 0, wall: 0.6, lip: 1 }); // its tray has the lit lip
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
/** A ridged cap with a white line, the same on every slider. */
function cap(w: number, h: number, hot: boolean): Buf {
  const b = buffer(w, h);
  block(b, 0, 0, w, h, w > 9 ? 1 : 2, { front: 2, g: hot ? 7.5 : 6.5, rim: 2 });
  for (const i of [-2, 0, 2]) fill(b, (w >> 1) + i, 2, 1, h - 6, i ? 3 : 11);
  return b;
}
/** Holds a blank plate down. */
function rivet(b: Buf, x: number, y: number): void { fill(b, x, y, 3, 3, 2.8); fill(b, x, y, 2, 2, 6.5); dot(b, x, y, 9); dot(b, x + 2, y, 4.3); dot(b, x, y + 2, 4.3); }
const glass = (b: Buf): void => recess(b, 0, 0, b.w, b.h, b.h < 12 ? 3 : 5, { floor: 0, wall: 1, lip: 5.5, glass: true });

type State = 'up' | 'hot' | 'down' | 'on' | 'off' | 'stuck';
const dull = (s: State): boolean => s === 'off' || s === 'stuck'; // greyed out
/** Four keys in a row get different marks, and two of the four have almost none. `v` is the key's place in its row. */
const look = (s: State, r: Corners, v = 0): Parameters<typeof keycap>[1] => ({ r, wear: [v * 7 + 3, [1, 0, 2, 1][v]!, true], g: s === 'hot' ? 7.4 : dull(s) ? 5 : s === 'on' ? 5.4 : 6.8, rim: dull(s) ? 1.2 : 2.4, sink: s === 'stuck' ? 1 : undefined, down: s === 'down' || s === 'on' });
const draws: Record<string, (b: Buf, s: State, r: Corners, v: number, lap: boolean) => void> = {
  flat: (b, s, r, v, lap) => keycap(b, { ...look(s, r, v), lap }),
  pad: (b, s, r, v, lap) => keycap(b, { ...look(s, r, v), lap, front: b.h < 20 ? 3 : 4 }),
  // The key that is always ready, with a light along its front
  main: (b, s, r, v) => { keycap(b, { ...look(s, r, v), front: b.h < 30 ? 3 : 5, ...(dull(s) ? {} : { g: s === 'hot' ? 10 : 9, rim: 2 }) }); if (!dull(s)) { fill(b, 4, b.h - 3, b.w - 8, 1, ORANGE); if (s !== 'down') fill(b, 5, b.h - 3, 4, 1, HOT); } },
  shot: (b, s) => recess(b, 0, 0, b.w, b.h, 2, { floor: 0, wall: s === 'hot' ? 9 : 1, lip: s === 'hot' ? 10 : 5 }),
  drop: (b) => { glass(b); const k = buffer(12, b.h - 2); keycap(k, { r: [2, 4, 4, 2], front: 2 }); for (let j = 0; j < k.h; j++) for (let i = 0; i < 12; i++) { const v = k.d[j * 12 + i]!; if (v >>> 24 === 255) b.d[(j + 1) * b.w + b.w - 13 + i] = v; } const y = (b.h >> 1) - 2; for (let j = 0; j < 3; j++) fill(b, b.w - 9 + j, y + j, 5 - 2 * j, 1, 11); },
  screen: (b) => glass(b),
  segments: (b, s) => segments(b, s === 'on'),
  // The sign, on its rods: a thick rounded block around a dark well
  sign: (b) => { block(b, 0, 0, b.w, b.h, 7, { front: DEEP, frame: true, wear: [b.w * 3 + b.h, 5] }); recess(b, 4, 4, b.w - 7, b.h - DEEP - 7, 5, { wall: 0.6, lip: 7.4 }); },
};
const STATES: Record<string, State[]> = { segments: ['up', 'on'], pad: ['up', 'hot', 'down', 'on', 'off', 'stuck'], flat: ['up', 'hot', 'down', 'on', 'off', 'stuck'], main: ['up', 'hot', 'down', 'off', 'stuck'], shot: ['up'] };
export type Skin = 'flat' | 'pad' | 'main' | 'shot' | 'screen' | 'segments' | 'drop' | 'sign';

// ------------------------------------------------------------------ icons
// One letter is one art pixel: # is the shape, o is its one darker tone, and a dot shows the key behind.
const SMALL: Record<string, string> = {
  undo: '..#..../.##..../######./.##...#/..#...#/......#/..####.', redo: '....#../....##./.######/#...##./#...#../#....../.####..',
  link: '.....##/...oo##/##oo.../##...../##oo.../...oo##/.....##', save: '...#.../...#.../.#####./..###../...#.../#.....#/#######',
  pause: '.##.##./.##.##./.##.##./.##.##./.##.##./.##.##./.##.##.', play: '##...../####.../######./#######/######./####.../##.....',
  dice: '#######/#.###.#/#######/###.###/#######/#.###.#/#######', maths: '..##.../.#...../###..../.#.o.o./.#..o../.#.o.o./#......',
  sound: '...#.../..##.o./####..o/####..o/####..o/..##.o./...#...', mute: '...#.../..##.../####o.o/####.o./####o.o/..##.../...#...',
  help: '.####../##..##./....##./...##../..##.../......./..##...', flip: '.#######./.......#./.#.....#./###....#./.#.....#./.#....###/.#.....#./.#......./.#######.',
  home: '...#.../..###../.#####./#######/.##.##./.##.##./.##.##.', keys: '###.###/###.###/###.###/......./###.###/###.###/###.###',
  close: '##...##/###.###/.#####./..###../.#####./###.###/##...##', center: '...#.../...#.../......./##.#.##/......./...#.../...#...',
  next: '#...##./##..##./###.##./######./###.##./##..##./#...##.', back: '....##./...##../..##.../.##..../..##.../...##../....##.', ahead: '.##..../..##.../...##../....##./...##../..##.../.##....',
  info: '..###../..###../......./.####../..###../..###../.#####.', tune: '..#..../#######/..#..../......./....#../#######/....#..', time: '......./#######/#.#.#.#/#.#.#.#/#.#.#.#/#######/.......', restore: '..#.#../..#.#../###.###/......./###.###/..#.#../..#.#..',
  camera: '..###../#######/##...##/##.o.##/##...##/#######/.......',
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
mk('system', (p, _b, d) => { for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI; p(Math.round(5 + Math.cos(a) * 5), Math.round(5 + Math.sin(a) * 3.4), 'o'); } d(5, 5, 1.9); d(9, 2.6, 1.1); });
mk('stars', (_p, b) => { b(4, 1, 1, 9); b(0, 5, 9, 1); b(3, 4, 3, 3); b(9, 0, 1, 3, 'o'); b(8, 1, 3, 1, 'o'); });
mk('style', (_p, b) => { for (let i = 0; i < 5; i++) b(9 - i, i, 2, 1, 'o'); b(3, 5, 3, 1); b(2, 6, 4, 2); b(1, 8, 4, 1); b(0, 9, 3, 1); });
mk('camera', (_p, b, d) => { b(3, 1, 5, 1); b(0, 2, 11, 8); d(5, 6, 2.6, '.'); d(5, 6, 1.5, 'o'); });
mk('photo', (p, b, d) => { b(5, 2, 7, 1); b(4, 3, 9, 1); b(0, 4, 17, 11); for (const x of [0, 16]) for (const y of [4, 14]) p(x, y, '.'); d(8, 9, 4.2, '.'); d(8, 9, 3, 'o'); b(13, 6, 2, 1, 'o'); }, 17);
LARGE.motion = '...#####..#/..##...##.#/.##.....###/##.....####/#........../#........../#.........#/##.......##/.##.....##./..##...##../...#####...';
mk('presets', (_p, b) => { b(0, 0, 5, 5); b(6, 0, 5, 5); b(0, 6, 5, 5); b(6, 6, 5, 5, 'o'); });
mk('daily', (p, b) => { p(2, 0); p(8, 0); b(0, 1, 11, 3); b(0, 4, 11, 7, 'o'); b(6, 7, 3, 2); });
mk('dice', (p, b) => { b(0, 0, 11, 11); for (const x of [0, 10]) for (const y of [0, 10]) p(x, y, '.'); for (const x of [2, 7]) for (const y of [2, 7]) b(x, y, 2, 2, '.'); });
mk('ground', (_p, b) => { for (let i = 0; i < 4; i++) b(2 - i, 5 + i, 1 + 2 * i, 1, 'o'); for (let i = 0; i < 8; i++) b(6 - i + (i > 5 ? 1 : 0), 1 + i, 1 + 2 * i, 1); b(0, 9, 11, 1); });
mk('hole', (_p, b, d) => { d(5, 5, 4.4); d(5, 5, 2.9, '.'); b(0, 6, 11, 1, 'o'); });
mk('galaxy', (p, _b, d) => { for (let i = 0; i < 30; i++) for (const s of [0, Math.PI]) { const a = i * 0.11 + s, r = 2.4 + i * 0.1; p(Math.round(5 + Math.cos(a) * r), Math.round(5 + Math.sin(a) * r), i > 17 ? 'o' : '#'); } d(5, 5, 1.5); });
mk('cluster', (p, _b, d) => { const at = [[2, 2], [9, 1], [5, 5], [1, 9], [9, 8]] as const; for (const [x, y] of at) for (let i = 0; i <= 6; i++) p(Math.round(5 + ((x - 5) * i) / 6), Math.round(5 + ((y - 5) * i) / 6), 'o'); for (const [x, y] of at) d(x, y, 1.1); });
mk('shape', (_p, b, d) => { d(5, 5, 5.3); d(5, 5, 3.6, '.'); b(5, 3, 1, 5, 'o'); b(3, 5, 5, 1, 'o'); });
mk('place', (p, b) => { b(5, 0, 1, 11); b(0, 5, 11, 1); for (const [x, y] of [[4, 1], [6, 1], [4, 9], [6, 9], [1, 4], [1, 6], [9, 4], [9, 6]] as const) p(x, y); });
mk('cloud', (_p, b, d) => { d(4, 4, 2.6); d(7, 5, 2.4); b(0, 5, 11, 3); b(2, 9, 7, 1, 'o'); });
mk('pixels', (_p, b) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (i + j < 5) b(i * 3, j * 3, 2, 2, (i + j) % 2 ? 'o' : '#'); });
mk('palette', (_p, b) => { b(0, 0, 5, 5); b(6, 0, 5, 5, 'o'); b(0, 6, 5, 5, 'o'); b(6, 6, 5, 1); b(6, 10, 5, 1); b(6, 6, 1, 5); b(10, 6, 1, 5); });
mk('tone', (_p, b, d) => { d(5, 5, 5.3); d(5, 5, 3.9, '.'); for (let y = 1; y < 10; y++) for (let x = 5; x < 10; x++) if (Math.hypot(x - 5, y - 5) <= 4) b(x, y, 1, 1, 'o'); });
mk('moon', (_p, _b, d) => { d(5, 5, 5.3); d(7.6, 3.6, 4.4, '.'); });
mk('satellite', (_p, b) => { b(4, 3, 3, 5); b(0, 4, 3, 3, 'o'); b(8, 4, 3, 3, 'o'); b(3, 5, 1, 1); b(7, 5, 1, 1); b(5, 0, 1, 3); b(4, 9, 3, 1); });
mk('maths', (_p, b) => { b(3, 0, 3, 1); b(2, 1, 2, 9); b(0, 4, 6, 1); b(0, 10, 3, 1); for (let i = 0; i < 4; i++) { b(7 + i, 6 + i, 1, 1, 'o'); b(10 - i, 6 + i, 1, 1, 'o'); } });
mk('lines', (_p, b) => { b(0, 0, 7, 1); b(2, 2, 9, 1, 'o'); b(2, 4, 6, 1, 'o'); b(0, 6, 5, 1); b(2, 8, 8, 1, 'o'); b(2, 10, 6, 1, 'o'); });
mk('list', (_p, b) => { for (const y of [0, 4, 8]) { b(0, y, 3, 3); b(5, y + 1, 6, 1, 'o'); } });
mk('keyboard', (_p, b) => { b(0, 2, 11, 8); for (const x of [1, 3, 5, 7, 9]) { b(x, 4, 1, 1, '.'); b(x, 6, 1, 1, '.'); } b(3, 8, 5, 1, '.'); });
mk('info', (_p, b) => { b(4, 0, 3, 2); b(3, 4, 4, 2); b(4, 4, 3, 6); b(3, 9, 5, 2); });
mk('help', (_p, b) => { b(2, 0, 7, 2); b(1, 1, 2, 3); b(8, 1, 2, 4); b(5, 4, 4, 2); b(4, 5, 3, 3); b(4, 9, 3, 2); });
mk('share', (_p, b) => { b(7, 0, 4, 4); b(7, 7, 4, 4); b(0, 3, 4, 5); b(4, 4, 2, 1, 'o'); b(5, 3, 2, 1, 'o'); b(4, 6, 2, 1, 'o'); b(5, 7, 2, 1, 'o'); });
mk('link', (_p, b) => { b(0, 2, 6, 7); b(2, 4, 2, 3, '.'); b(5, 2, 6, 7, 'o'); b(7, 4, 2, 3, '.'); b(3, 5, 5, 1); });
mk('text', (_p, b) => { b(0, 1, 3, 9); b(2, 2, 1, 7, '.'); b(8, 1, 3, 9); b(8, 2, 1, 7, '.'); for (const y of [3, 5, 7]) b(4, y, 3, 1, 'o'); });
mk('file', (_p, b) => { b(1, 0, 6, 11); b(7, 3, 3, 8); b(7, 0, 1, 2, 'o'); b(8, 1, 1, 1, 'o'); b(7, 2, 3, 1, 'o'); for (const y of [5, 7]) b(3, y, 5, 1, '.'); });
mk('save', (_p, b) => { b(4, 0, 3, 4); for (let i = 0; i < 4; i++) b(2 + i, 4 + i, 7 - 2 * i, 1); b(0, 7, 2, 4, 'o'); b(9, 7, 2, 4, 'o'); b(0, 9, 11, 2, 'o'); });
mk('load', (_p, b) => { for (let i = 0; i < 4; i++) b(5 - i, i, 1 + 2 * i, 1); b(4, 4, 3, 3); b(0, 7, 2, 4, 'o'); b(9, 7, 2, 4, 'o'); b(0, 9, 11, 2, 'o'); });
mk('copy', (_p, b) => { b(3, 0, 8, 8, 'o'); b(0, 3, 8, 8, '.'); b(0, 4, 7, 7); });
mk('film', (_p, b) => { b(0, 1, 11, 9); for (const x of [1, 4, 7]) for (const y of [2, 8]) b(x + (x === 7 ? 1 : 0), y, 2, 1, '.'); b(1, 4, 9, 3, 'o'); });
mk('gift', (_p, b) => { b(0, 3, 11, 2); b(1, 6, 9, 5); b(5, 3, 1, 8, 'o'); b(2, 0, 2, 2, 'o'); b(7, 0, 2, 2, 'o'); b(4, 1, 3, 2, 'o'); });
mk('number', (_p, b) => { b(3, 0, 2, 11); b(7, 0, 2, 11); b(0, 3, 11, 2, 'o'); b(0, 7, 11, 2, 'o'); for (const x of [3, 7]) for (const y of [3, 7]) b(x, y, 2, 2); });
mk('quiet', (_p, b) => { b(3, 0, 7, 2, 'o'); b(3, 2, 1, 7, 'o'); b(9, 2, 1, 6, 'o'); b(1, 8, 3, 2, 'o'); b(7, 7, 3, 2, 'o'); for (let i = 0; i < 11; i++) b(i, i, 1, 1); for (let i = 0; i < 10; i++) b(i + 1, i, 1, 1); });
mk('tune', (_p, b) => { for (const [y, x] of [[1, 6], [5, 2], [9, 7]] as const) { b(0, y, 11, 1, 'o'); b(x, y - 1, 3, 3); } });
mk('note', (_p, b) => { b(3, 0, 7, 2); b(3, 2, 1, 7); b(9, 2, 1, 6); b(1, 8, 3, 2); b(7, 7, 3, 2); });
mk('maximize', (_p, b) => { for (const x of [0, 7]) for (const y of [0, 9]) b(x, y, 4, 2); for (const x of [0, 9]) for (const y of [0, 7]) b(x, y, 2, 4); b(4, 4, 3, 3, 'o'); });
mk('menu', (_p, b) => { for (const y of [1, 5, 9]) b(0, y, 11, 2); });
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
function sprite(kind: Skin, W: number, H: number, s: State, r: Corners, v: number, lap: boolean): string {
  const id = `${kind}|${W}|${H}|${s}|${r}|${v}|${lap}`;
  let u = sprites.get(id);
  if (!u) {
    if (sprites.size > 900) sprites.clear();
    const row = kind === 'segments', b = buffer(row ? dots(W) : Math.ceil(W / ART), Math.ceil(H / ART));
    draws[kind]!(b, s, r, v, lap); u = row ? toURL(b) : fitted(b, W, H); sprites.set(id, u);
  }
  return u;
}
const ROUND = 4, TIGHT = 2;
/** In a group, only the corners at the outside are round. The ones between two keys are nearly square. */
function corners(el: HTMLElement): { r: Corners; lap: boolean } {
  const box = el.closest<HTMLElement>('[data-grid]') ?? (el.parentElement && 'group' in el.parentElement.dataset ? el.parentElement : null);
  if (!box) return { r: [ROUND, ROUND, ROUND, ROUND], lap: false };
  const o = el.getBoundingClientRect();
  let l = false, r = false, t = false, b = false, lap = false;
  for (const q of box.querySelectorAll<HTMLElement>('[data-skin]')) {
    const e = q.getBoundingClientRect(); if (q === el || !e.width) continue;
    if (e.top < o.bottom - 12 && e.bottom > o.top + 12) { if (e.left < o.left) l = true; else r = true; }
    if (e.left < o.right - 8 && e.right > o.left + 8) { if (e.top < o.top) { t = true; lap ||= Math.abs(e.bottom - o.top - LAP * ART) < 2; } else b = true; }
  }
  const c = (p: boolean, q: boolean): number => (p || q ? TIGHT : ROUND);
  return { r: [c(l, t), c(r, t), c(r, b), c(l, b)], lap };
}
const watch = new ResizeObserver((list) => {
  for (const { target } of list) {
    const el = target as HTMLElement, kind = el.dataset.skin as Skin, W = el.offsetWidth, H = el.offsetHeight;
    if (W < 16 || H < 12) continue;
    const { r, lap } = corners(el);
    let v = 0; if (el.tagName === 'BUTTON') for (let q = el.previousElementSibling; q; q = q.previousElementSibling) v++;
    v &= 3;
    for (const s of STATES[kind] ?? (['up'] as State[])) el.style.setProperty(`--${s}`, sprite(kind, W, H, s, r, v, lap));
    el.style.backgroundSize = kind === 'segments' ? `${dots(W) * ART}px ${Math.ceil(H / ART) * ART}px` : `${W}px ${H}px`;
  }
});
/** Draws metal behind an element and keeps it fitted. The pressed and hover looks are plain CSS. */
export function skin<T extends HTMLElement>(el: T, kind: Skin): T { if (LIGHT) return el; el.dataset.skin = kind; watch.observe(el); return el; }
/** Call before throwing elements away. */
export function unskin(root: Element): void { for (const el of root.querySelectorAll('[data-skin]')) watch.unobserve(el); }

/** Fixed sprites, as CSS variables. */
export function installSprites(): void {
  const st = document.documentElement.style, put = (k: string, b: Buf): void => st.setProperty(k, toURL(b));
  RAMP.forEach((c, i) => st.setProperty(`--g${i}`, c));
  for (const hot of [false, true]) { const x = hot ? '-hot' : ''; put(`--thumb${x}`, cap(9, 11, hot)); put(`--thumb-wide${x}`, cap(13, 11, hot)); }
  // A rod with a clamp at each end
  const rod = buffer(9, 8);
  [5, 8, 9.5, 6, 3].forEach((c, i) => fill(rod, 2 + i, 0, 1, 8, c)); for (const y of [0, 5]) block(rod, 0, y, 9, 3, 1, { g: 5, dull: true });
  put('--rod', rod);
}

// --------------------------------------------------------------- the console
export interface Box2 { kind: string; x: number; y: number; w: number; h: number }
/** The scale: a black screen with a slider across it. The long marks below sit between the ones above. The page adds the names and the lit mark. */
function scaleScreen(b: Buf, q: Box2): void {
  const y = q.y + 13, x0 = q.x + 12, span = q.w - 31, n = span < 120 ? 24 : 48, step = n / 6;
  recess(b, q.x, q.y, q.w, q.h, 5, { floor: 0, wall: 1, glass: true });
  for (let i = 0; i <= n; i++) { const x = x0 + Math.round((i * span) / n), at = i % step; if (at) fill(b, x, y - 3, 1, 2, 4); else fill(b, x, y - 4, 1, 3, 8); if (at !== step / 2) fill(b, x, y + 3, 1, 2, 4); else fill(b, x, y + 3, 1, 3, 8); }
  fill(b, x0 - 4, y, span + 9, 1, 2.5); fill(b, x0 - 4, y + 1, span + 9, 1, 5);
}
/** The console, drawn around the boxes the page has laid out: thick units joined by pipes. Without a `mode` it is one block. */
export function consoleMetal(w: number, h: number, mode: string, boxes: Box2[]): Buf {
  const b = buffer(w, h), get = (k: string): Box2 | undefined => boxes.find((q) => q.kind === k), info = get('info'), ctl = get('controls');
  if (!mode) block(b, 0, 0, w, h, 7, { front: DEEP, frame: true, wear: [w, 12] });
  else {
    // Side by side they are two parts on three pipes. On top of each other they share one frame
    const row = [info, ctl].filter((q): q is Box2 => !!q);
    if (mode === 'stack' && info && ctl) row.splice(0, 2, { ...ctl, h: info.y + info.h - ctl.y });
    row.forEach((q, i) => { const next = row[i + 1]; if (next) for (const y of [11, 30, 49]) if (y < Math.min(q.h, next.h)) pipe(b, q.x + q.w - 1, Math.max(q.y, next.y) + y, next.x - q.x - q.w + 2); });
    for (const q of row) { shadow(b, q.x, q.y + 2, q.w, q.h + DEEP - 2, 7, 0.45); block(b, q.x, q.y, q.w, q.h + DEEP, 7, { front: DEEP, frame: true, wear: [q.kind.length * 13 + 4, Math.round(q.w / 16)] }); }
  }
  for (const q of boxes) if (q.kind === 'dial') scaleScreen(b, q); else if (q.kind === 'well') recess(b, q.x, q.y, q.w, q.h, 5, { wall: 0.6, lip: 7.4 });
  else if (q.kind === 'tray') tray(b, q.x, q.y, q.w, q.h);
  else if (q.kind === 'plate') recess(b, q.x, q.y, q.w, q.h, 5, { floor: 2.4, wall: 1.5 });
  return b;
}
/** The face of an ID card: a thick frame like the console's, with a window for the picture, a strip under it, and a screen for the text. */
export function cardMetal(w: number, h: number, pic: Rect, strip: Rect, text: Rect): Buf {
  const b = buffer(w, h), x = pic[0] + pic[2] + 1;
  // Around the frame the picture is see-through
  block(b, 0, 0, w, h - 1, 7, { front: DEEP, frame: true, wear: [77, 9] });
  for (const [r, round] of [[pic, 6], [strip, 6], [text, 6]] as const) recess(b, r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2, round, { floor: 0, wall: 0.6, lip: 7.6, glass: r !== pic });
  // The bridge between the two halves carries the fittings
  lamp(b, x, strip[1] - 1, ORANGE); lamp(b, x, strip[1] + 5, null); for (let i = 0; i < 9; i++) { fill(b, x, pic[1] + 34 + i * 4, 6, 1, 1); fill(b, x + 1, pic[1] + 35 + i * 4, 6, 1, 7); }
  return b;
}

// ------------------------------------------------------------ the tablet
/** The frame around the tablet's screen, seen from above, and how far its front reaches below. In dots. */
export const RIM = 8, SKIRT = DEEP;
const canvasOf = (b: Buf): HTMLCanvasElement => { const c = document.createElement('canvas'); paintTo(c, b); return c; };
/** The tablet's frame, with ridged rails between its corners. `collar` clamps a rail in the middle. */
export function tabletParts(W: number, H: number): { frame: HTMLCanvasElement; collar: HTMLCanvasElement } {
  const b = buffer(W, H), fh = H - SKIRT, c = 15;
  block(b, 0, 0, W, H, 7, { front: SKIRT, frame: true, wear: [58, 14] });
  // The rails are one dot narrower than the corners they slide into, and ridged like a coin
  for (let y = c + 1; y < fh - c - 1; y++) {
    const far = fh - 1 - y, k = (y < fh / 2 ? y - c : far - c) % 4, up = y < fh / 2, groove = k === 2 || k === 3, lit = up ? k === 0 : k === 1;
    for (const right of [false, true]) {
      const x = (i: number): number => (right ? W - 1 - i : i);
      b.d[y * W + x(0)] = 0; for (let i = 1; i <= 4; i++) dot(b, x(i), y, groove ? (i === 1 ? 1.4 : 2) : lit ? 7.6 : 5.6);
      dot(b, x(5), y, 2.6); dot(b, x(6), y, right ? 4.4 : 6);
    }
  }
  for (let x = c + 1; x < W - c - 1; x++) {
    const left = x < W / 2, k = (left ? x - c : W - 1 - x - c) % 4, groove = k === 2 || k === 3;
    b.d[x] = 0; for (let j = 1; j <= 4; j++) dot(b, x, j, groove ? (j === 1 ? 1.4 : 2) : j === 1 ? 8 : 5.8);
    dot(b, x, 5, 2.6); dot(b, x, 6, 5.4);
  }
  recess(b, RIM - 1, RIM - 1, W - 2 * RIM + 2, fh - 2 * RIM + 2, 6, { floor: 0, wall: 0.6, lip: 7.4, glass: true });
  const clamp = buffer(RIM + 1, 19);
  block(clamp, 0, 0, RIM + 1, 19, 2, { front: 2, g: 6 }); for (const y of [3, 12]) rivet(clamp, 3, y);
  return { frame: canvasOf(b), collar: canvasOf(clamp) };
}

// --------------------------------------------- the lift under the tablet
export interface LiftParts { post: HTMLCanvasElement; sleeve: HTMLCanvasElement; foot: HTMLCanvasElement }
/** Rods, the sleeves they slide out of, and the cable sockets. */
export function liftParts(): LiftParts {
  const bar = buffer(9, 42), sleeve = buffer(20, 29), foot = buffer(13, 5);
  post(bar, 0, 0, 42); fill(bar, 0, 20, 9, 1, 0, 0.35);
  block(sleeve, 0, 0, 20, 40, -4); recess(sleeve, 5, 6, 10, 12, 3, { floor: 2.5 }); screw(sleeve, 7, 9);
  block(foot, 0, 0, 13, 8, 2, { g: 4 });
  return { post: canvasOf(bar), sleeve: canvasOf(sleeve), foot: canvasOf(foot) };
}
