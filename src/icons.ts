// Sizes and icons. One unit here is one art pixel, shown as 3 x 3 CSS pixels. The letters are finer, at 2 x 2, because they would not fit otherwise.
export const ART = 3;
/** Whole art pixels in a length. */
export const dots = (px: number): number => Math.floor(px / ART + 0.01);

// The timeline is a row of cells
export const CELL = 4, CELL0 = 1;
export const cells = (w: number): number => Math.max(1, Math.floor((w - 2) / CELL));
/** A timeline's width in CSS pixels, so that whole cells fill it exactly. */
export const snugTimeline = (px: number): number => (Math.floor((dots(px) - 2) / CELL) * CELL + 2) * ART;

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
  svg.innerHTML = `<path fill="currentColor" d="${path('#')}"/><path class="second" d="${path('o')}"/>`;
  return svg;
}
