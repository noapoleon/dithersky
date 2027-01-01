// The ID card of a place: its picture, its name and a few facts, as an image to share.
import { SITE } from './link.ts';
import type { Recipe } from './schema.ts';
import type { Renderer } from './renderer.ts';
import { facts } from './facts.ts';
import { ORANGE, RAMP, block, buffer, fill, lamp, recess, within, type Buf } from './solid.ts';
import { withSize, type Canvas } from './view.ts';
import { seeded } from './daily.ts';

const LIT = '#ff8a2e';
/** How far the front of the frame reaches below its top, in dots. */
const DEEP = 9;
type Rect = readonly [x: number, y: number, w: number, h: number];
function paintTo(c: HTMLCanvasElement, b: Buf): void {
  if (c.width !== b.w || c.height !== b.h) { c.width = b.w; c.height = b.h; }
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.d.buffer), b.w, b.h), 0, 0);
}
/** The face of an ID card: a thick metal frame, with a window for the picture, a strip under it, and a screen for the text. */
function cardMetal(w: number, h: number, pic: Rect, strip: Rect, text: Rect): Buf {
  const b = buffer(w, h), x = pic[0] + pic[2] + 1;
  // Around the frame the picture is see-through
  block(b, 0, 0, w, h - 1, 7, { front: DEEP, frame: true, wear: [77, 9] });
  for (const [r, round] of [[pic, 6], [strip, 6], [text, 6]] as const) recess(b, r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2, round, { floor: 0, wall: 0.6, lip: 7.6, glass: r !== pic });
  // The bridge between the two halves carries the fittings
  lamp(b, x, strip[1] - 1, ORANGE); lamp(b, x, strip[1] + 5, null); for (let i = 0; i < 9; i++) { fill(b, x, pic[1] + 34 + i * 4, 6, 1, 1); fill(b, x + 1, pic[1] + 35 + i * 4, 6, 1, 7); }
  return b;
}

// The card has its own art pixel. At 4, the moving version can be half the size and still be sharp
const W = 1200, H = 630, DOT = 4, PIC = [9, 9, 108, 108] as const, STRIP = [9, 122, 108, 19] as const, TEXT = [126, 9, 165, 132] as const;

type G = CanvasRenderingContext2D;
/** A small vector drawing of the place, like on an old scope. It turns once as `turn` goes from 0 to 1, and ends where it started. */
function scope(g: G, x: number, y: number, size: number, r: Recipe, turn: number): void {
  const v = r.values, n = (a: string, b: string): number => (v[a]?.[b] as number) ?? 0, cx = x + size / 2, cy = y + size / 2, R = size * 0.3, rnd = seeded(r.seed + 5), TAU = 2 * Math.PI, now = TAU * turn;
  const dot = (px: number, py: number, s = 2, c = LIT): void => { g.fillStyle = c; g.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, s, s); };
  const oval = (rx: number, ry: number, c = LIT, tilt = 0, hide = 0): void => { for (let i = 0; i < 240; i++) { const t = (i / 240) * TAU, a = Math.cos(t) * rx, b = Math.sin(t) * ry; if (hide && b < 0 && Math.hypot(a, b) < hide) continue; dot(cx + a * Math.cos(tilt) - b * Math.sin(tilt), cy + a * Math.sin(tilt) + b * Math.cos(tilt), 2, c); } };
  /** Something bright going round on an oval, hidden while it is behind a ball. */
  const runner = (t: number, rx: number, ry: number, s: number, c: string, tilt = 0, hide = 0): void => { const a = Math.cos(t) * rx, b = Math.sin(t) * ry; if (!hide || b >= 0 || Math.hypot(a, b) > hide) dot(cx + a * Math.cos(tilt) - b * Math.sin(tilt) - s / 2 + 1, cy + a * Math.sin(tilt) + b * Math.cos(tilt) - s / 2 + 1, s, c); };
  const DIM = '#8a4a1c', WARM = '#ffb66b', PALE = '#ffd696';
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) { const px = x + i * (size - 2), py = y + j * (size - 2); g.fillStyle = RAMP[6]; g.fillRect(i ? px - 14 : px, py, 16, 2); g.fillRect(px, j ? py - 14 : py, 2, 16); }
  for (let i = 0; i < size; i += 10) { dot(x + i, cy, 2, RAMP[3]); dot(cx, y + i, 2, RAMP[3]); }
  if (r.scale === 'orbit' || r.scale === 'ground') {
    const star = v.body!.type === 'star';
    // A globe of lines. Only the near half is drawn
    for (let k = 0; k < 12; k++) { const lon = now + (k / 12) * TAU; if (Math.cos(lon) <= 0.02) continue; for (let i = -40; i <= 40; i++) { const lat = (i / 40) * (Math.PI / 2); dot(cx + Math.sin(lon) * Math.cos(lat) * R, cy + Math.sin(lat) * R, 2, DIM); } }
    for (const k of [-0.6, 0, 0.6]) for (let i = -40; i <= 40; i++) dot(cx + (i / 40) * R * Math.sqrt(1 - k * k), cy + k * R, 2, DIM);
    oval(R, R, star ? PALE : WARM);
    if (star) for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, far = R * (1.22 + 0.12 * Math.sin(now * 2 + k * 2.4)); for (let q = R * 1.1; q < far; q += 4) dot(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
    if (n('rings', 'opacity') > 0) { for (const k of [1.35, 1.5]) oval(R * k, R * 0.34, LIT, -0.3, R); for (const k of [0, 2.1, 4.4]) runner(now + k, R * 1.43, R * 0.34, 4, PALE, -0.3, R); }
    if (n('moon', 'size') > 0) for (let i = 0, m = Math.min(4, n('moon', 'count')); i < m; i++) runner(rnd() * TAU + now * (i ? 1 : 2), R * (1.3 + 0.1 * i), R * (0.36 + 0.14 * i), 6, PALE, 0.25 - 0.2 * i, R);
  } else if (r.scale === 'system') {
    const m = Math.max(1, Math.min(7, n('system', 'planets'))); dot(cx - 4, cy - 4, 8, PALE);
    for (let i = 1; i <= m; i++) { const q = size * 0.46 * (i / m); oval(q, q * 0.42, DIM); runner(rnd() * TAU + now * Math.max(1, 4 - i), q, q * 0.42, 6, WARM); }
  } else if (r.scale === 'galaxy') {
    // The arms trail behind the turn
    const arms = Math.max(2, n('galaxy', 'arms')); dot(cx - 4, cy - 4, 8, PALE);
    for (let i = 0; i < 420; i++) { const q = rnd() ** 0.7, t = q * 5 + ((i % arms) / arms) * TAU + (rnd() - 0.5) * 0.7 - now; dot(cx + Math.cos(t) * q * size * 0.45, cy + Math.sin(t) * q * size * 0.3, 2, q < 0.4 ? WARM : LIT); }
  } else if (r.scale === 'blackhole') {
    oval(R * 0.55, R * 0.55, PALE);
    for (const k of [0.9, 1.15, 1.4]) { oval(R * k, R * k * 0.24, k > 1.3 ? DIM : LIT, -0.15, R * 0.55); for (let i = 0; i < 5; i++) runner(rnd() * TAU + now * (k < 1 ? 3 : k < 1.3 ? 2 : 1), R * k, R * k * 0.24, 4, k > 1.3 ? WARM : PALE, -0.15, R * 0.55); }
    if (n('blackhole', 'jets') > 0) for (let i = 0; i < 14; i++) { const q = (i / 14 + turn * 2) % 1, d = R * (0.6 + q); for (const s of [-1, 1]) dot(cx + s * d * 0.15, cy - s * d, q < 0.5 ? 4 : 2, q < 0.5 ? WARM : DIM); }
  } else if (r.scale === 'ringworld') {
    // A band around a small sun, with nights that go round
    const m = Math.max(1, n('ringworld', 'nights'));
    for (let i = 0; i < 160; i++) { const a = (i / 160) * TAU, near = Math.sin(a), night = Math.cos(a * m - now) < -0.35, c = night ? DIM : near > 0 ? WARM : LIT; for (const e of [-1, 0, 1]) if (e || i % 4 === 0) dot(cx + Math.cos(a) * R * 1.4, cy + near * R * 0.42 + e * R * (0.2 + 0.4 * n('ringworld', 'width')) * (1 + 0.25 * near), 2, e ? c : DIM); }
    dot(cx - 4, cy - 4, 8, PALE);
  } else if (r.scale === 'merger') {
    for (const [s, k] of [[-1, 1], [1, n('merger', 'size')]] as const) {
      const ox = cx + s * size * 0.17, oy = cy + s * size * 0.06; dot(ox - 2, oy - 2, 6, PALE);
      for (let i = 0; i < 170; i++) { const q = rnd() ** 0.7, t = q * 4.4 + (i % 2) * Math.PI + (rnd() - 0.5) * 0.7 - now; dot(ox + Math.cos(t) * q * size * 0.21 * k, oy + Math.sin(t) * q * size * 0.12 * k, 2, q < 0.4 ? WARM : LIT); }
      for (let i = 0; i < 70; i++) { const q = i / 70, t = (s < 0 ? Math.PI : 0) + 0.3 + q * 2.2, e = size * (0.15 + 0.16 * q) + (rnd() - 0.5) * 8; dot(ox + Math.cos(t) * e, oy - Math.sin(t) * e, 2, DIM); }
    }
  } else if (r.scale === 'wormhole') {
    // A funnel on both sides of the mouth, with grains falling in on one side and out on the other
    const wide = (d: number): number => R * (0.28 + 1.1 * d * d);
    for (const s of [-1, 1]) { for (const d of [0, 0.3, 0.55, 0.78, 1]) for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU; dot(cx + Math.cos(a) * wide(d), cy + s * d * R * 1.15 + Math.sin(a) * wide(d) * 0.3, 2, d ? DIM : PALE); }
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU + now, q = (k * 0.37 + turn * 2) % 1, d = s < 0 ? 1 - q : q; dot(cx + Math.cos(a) * wide(d) - 1, cy + s * d * R * 1.15 + Math.sin(a) * wide(d) * 0.3 - 1, 4, WARM); } }
  } else if (r.scale === 'comet') {
    // Grains stream away from the head, straight in one tail and bent in the other
    const hx = x + size * 0.24, hy = y + size * 0.7, bend = n('comet', 'curve');
    for (let i = 0; i < 230; i++) { const q = (rnd() + turn * (1 + (i % 2))) % 1, side = (rnd() - 0.5) * (i % 2 ? 0.5 : 0.12) * q, d = q * size * 0.72, c = i % 2 ? side + bend * 0.3 * q * q : side; dot(hx + d * (0.78 + c * 0.62), hy - d * (0.62 - c * 0.78), 2, q < 0.35 ? WARM : i % 2 ? DIM : LIT); }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; dot(hx + Math.cos(a) * 10, hy + Math.sin(a) * 10); } dot(hx - 4, hy - 4, 8, PALE);
  } else if (r.scale === 'pulsar') {
    // Loops of the field, and two beams that sweep around
    const lean = (n('pulsar', 'tilt') * Math.PI) / 180, side = Math.cos(now) * Math.sin(lean), up = Math.cos(lean), far = Math.sin(now) * Math.sin(lean);
    for (const k of [0.5, 0.8, 1.1]) for (const s of [-1, 1]) for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI, q = R * k * 1.2 * Math.sin(a) ** 2, u = q * Math.sin(a) * s * (1 - 0.35 * Math.abs(far)), w = q * Math.cos(a); dot(cx + u * up + w * side, cy - w * up + u * side, 2, DIM); }
    for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const d = 8 + i * size * 0.017; for (const j of [-0.09, 0, 0.09]) dot(cx + s * d * (side + j * up), cy - s * d * (up - j * side), 2, i < 9 ? PALE : i < 18 ? WARM : LIT); }
    dot(cx - 4, cy - 4, 8, PALE);
  } else if (r.scale === 'remnant') {
    for (let i = 0; i < 340; i++) { const a = rnd() * TAU + now, h = rnd() * 2 - 1, w = Math.sqrt(1 - h * h), q = 1.3 + 0.16 * Math.sin(h * 9 + i) + 0.05 * Math.sin(now * 2 + i), near = Math.sin(a) * w; dot(cx + Math.cos(a) * w * q * R, cy + (h * q + near * 0.3) * R, i % 11 ? 2 : 4, near > 0.2 ? WARM : DIM); }
    if (n('remnant', 'star') > 0) dot(cx - 2, cy - 2, 4, PALE);
  } else if (r.scale === 'cluster') {
    for (let i = 0; i < 260; i++) { const a = rnd() * TAU + now, h = rnd() * 2 - 1, q = rnd() ** 0.6, w = Math.sqrt(1 - h * h) * q, near = Math.sin(a) * w; dot(cx + Math.cos(a) * w * size * 0.46, cy + (h * q + near * 0.25) * size * 0.42, i % 9 === 0 ? 4 : 2, near > 0.1 ? WARM : DIM); }
  } else for (let i = 0; i < 300; i++) { const t = rnd() * TAU, q = (rnd() + rnd()) * 0.5, w = 0.6 + 0.4 * Math.sin(t * 3 + 0.9 * Math.sin(now)), u = t + 0.25 * Math.sin(now + q * 6); dot(cx + Math.cos(u) * q * w * size * 0.46, cy + Math.sin(u) * q * w * size * 0.4, 2, i % 4 ? DIM : WARM); }
}
const BOX = 180, SCOPE = { x: (TEXT[0] + TEXT[2]) * DOT - 28 - BOX, y: TEXT[1] * DOT + 190 };
const blank = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** Draws the scope of a finished card again, turned a little further. */
export function turnScope(card: HTMLCanvasElement, recipe: Recipe, turn: number): void {
  const under = blank.get(card); if (!under) return;
  const g = card.getContext('2d')!, c = document.createElement('canvas'), q = c.getContext('2d')!;
  c.width = c.height = BOX; scope(q, 0, 0, BOX, recipe, turn);
  // The dark lines of the glass go over the drawing too
  q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(0,0,0,.2)'; for (let y = (4 - ((SCOPE.y - TEXT[1] * DOT) % 4)) % 4; y < BOX; y += 4) q.fillRect(0, y, BOX, 2);
  g.drawImage(under, SCOPE.x, SCOPE.y); g.drawImage(c, SCOPE.x, SCOPE.y);
}

/** The picture on the card at `time`, from 0 to 1 through its loop. */
function picture(rd: Renderer, recipe: Recipe, time: number): HTMLCanvasElement {
  const r = structuredClone(recipe), side = PIC[2] * DOT, was = r.values.canvas as unknown as Canvas;
  const { canvas, pixel } = withSize({ ...was, x: 0, y: 0, size: 1 }, r.values.style!.pixel as number, side, side);
  r.values.canvas = canvas as unknown as Recipe['values'][string]; r.values.style!.pixel = pixel > 1 ? Math.max(2, Math.round(pixel / 2) * 2) : 1;
  rd.render(r, { time, aa: pixel === 1 ? 2 : 1 });
  const shot = document.createElement('canvas'), cut = shot.getContext('2d')!; shot.width = shot.height = side;
  cut.putImageData(new ImageData(new Uint8ClampedArray(rd.read().data.buffer), side, side), 0, 0);
  // The picture has the round corners of the hole it sits in, one dot in from its edge
  const [, , pw, ph] = PIC;
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) if ((j < 6 || j >= ph - 6) && (i < 6 || i >= pw - 6) && ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => within(i + a! + 1, j + b! + 1, 0, 0, pw + 2, ph + 2, [6, 6, 6, 6]))) cut.clearRect(i * DOT, j * DOT, DOT, DOT);
  return shot;
}
/** Moves the picture on a card that is already drawn. */
export const movePicture = (card: HTMLCanvasElement, rd: Renderer, recipe: Recipe, time: number): void => card.getContext('2d')!.drawImage(picture(rd, recipe, time), PIC[0] * DOT, PIC[1] * DOT);

/** `note` goes on the top line, such as the date of a planet of the day. */
export function drawCard(rd: Renderer, recipe: Recipe, time: number, note = 'Registered place', turn = 0): HTMLCanvasElement {
  const r = recipe;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, metal = document.createElement('canvas');
  c.width = W; c.height = H;
  paintTo(metal, cardMetal(W / DOT, Math.ceil(H / DOT), PIC, STRIP, TEXT));
  g.imageSmoothingEnabled = false; g.drawImage(metal, 0, 0, metal.width * DOT, metal.height * DOT);
  g.drawImage(picture(rd, recipe, time), PIC[0] * DOT, PIC[1] * DOT);

  const [tx, ty, tw, th] = TEXT.map((v) => v * DOT) as [number, number, number, number], x0 = tx + 28, x1 = tx + tw - 28, f = facts(r), grey = RAMP[8], v = r.values;
  const write = (s: string, x: number, y: number, o: { big?: number; color?: string; right?: boolean; glow?: boolean } = {}): number => {
    g.font = o.big ? `${(o.big * 56) / 3}px "Jersey 10"` : '20px "Dock Seven", "Jersey 10"';
    g.textAlign = o.right ? 'right' : 'left'; g.fillStyle = o.color ?? '#f0eeea'; g.shadowColor = 'rgba(255,122,30,.6)'; g.shadowBlur = o.glow ? 16 : 0;
    g.fillText(s, x, y); g.shadowBlur = 0;
    return Math.ceil(g.measureText(s).width / 2) * 2;
  };
  const line = (y: number, a = x0, z = x1, color: string = RAMP[4]): void => { g.fillStyle = color; g.fillRect(a, y, z - a, 2); };
  write('DITHERSKY', x0, ty + 42, { color: grey }); write(note, x1, ty + 42, { color: grey, right: true });
  line(ty + 56); line(ty + 60, x0, x0 + 96, LIT);
  g.font = '74.6667px "Jersey 10"';
  write(r.name, x0, ty + 124, { big: g.measureText(r.name).width > x1 - x0 ? 2 : 4, color: '#ffb66b', glow: true });
  g.fillStyle = LIT; g.fillRect(x0, ty + 146, 10, 10); write(f.kind, x0 + 20, ty + 158, { color: LIT, glow: true });
  // The facts, with dots leading to each value, and a drawing of the place beside them
  const box = BOX, mid = x1 - box - 32, y0 = ty + 210;
  f.rows.forEach(([k, value], i) => {
    const y = y0 + i * 32, a = x0 + write(k, x0, y, { color: grey }) + 10, z = mid - write(value, mid, y, { right: true }) - 8;
    g.fillStyle = RAMP[4]; for (let x = Math.ceil(a / 8) * 8; x < z; x += 8) g.fillRect(x, y - 4, 2, 2);
  });
  const planet = r.scale === 'orbit' || r.scale === 'ground', colors = v.style!.mode === 'ramp' || v.style!.mode === 'nearest' ? v.style!.palette as string[] : planet ? ['ocean', 'low', 'mid', 'high', 'ice'].map((k) => v.body![k] as string) : v.nebula ? ['outer', 'mid', 'core'].map((k) => v.nebula![k] as string) : [];
  const chips = colors.slice(0, 8), w = Math.floor(box / Math.max(1, chips.length) / 2) * 2;
  chips.forEach((q, i) => { g.fillStyle = RAMP[5]; g.fillRect(x1 - box + i * w, y0 + 178, w - 4, 26); g.fillStyle = q; g.fillRect(x1 - box + i * w + 2, y0 + 180, w - 8, 22); });
  line(ty + th - 62); write(SITE, x1, ty + th - 28, { right: true, color: grey });
  const rnd = seeded(r.seed);
  for (let i = 0; i < 22; i++) { const q = 4 + 2 * Math.floor(rnd() * 11); g.fillStyle = i < 15 ? LIT : RAMP[4]; g.fillRect(x0 + i * 8, ty + th - 24 - q, 4, q); }

  // The strip under the picture: a bar code of the seed, and the seed
  const [sx, sy, sw, sh] = STRIP.map((q) => q * DOT) as [number, number, number, number], end = sx + sw - 24;
  g.fillStyle = '#f0eeea';
  for (let x = sx + 24; x < end;) { const q = 2 + 2 * Math.floor(rnd() * 3); g.fillRect(x, sy + 12, Math.min(q, end - x), 30); x += q + 2 + 2 * Math.floor(rnd() * 3); }
  write('Seed', sx + 24, sy + sh - 10, { color: grey }); write([...String(r.seed)].join(' '), end, sy + sh - 10, { right: true, color: '#ffb66b', glow: true });

  // Old glass: dark lines, dim corners and a faint shine
  for (const [gx, gy, gw, gh] of [[tx, ty, tw, th], [sx, sy, sw, sh]] as const) {
    g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = gy; y < gy + gh; y += 4) g.fillRect(gx, y, gw, 2);
    const dim = g.createRadialGradient(gx + gw / 2, gy + gh / 2, Math.min(gw, gh) * 0.4, gx + gw / 2, gy + gh / 2, gw * 0.62); dim.addColorStop(0, 'rgba(0,0,0,0)'); dim.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = dim; g.fillRect(gx, gy, gw, gh);
    g.fillStyle = 'rgba(250,247,240,.035)'; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw * 0.42, gy); g.lineTo(gx + gw * 0.42 - gh * 0.5, gy + gh); g.lineTo(gx, gy + gh); g.fill();
    g.restore();
  }
  const under = document.createElement('canvas'); under.width = under.height = BOX; under.getContext('2d')!.drawImage(c, -SCOPE.x, -SCOPE.y); blank.set(c, under);
  turnScope(c, r, turn);
  return c;
}
/** One frame of the card as a looping GIF, at half size, where one font pixel is still a whole pixel. */
export function cardFrame(rd: Renderer, recipe: Recipe, time: number, note?: string): { data: Uint8Array; width: number; height: number } {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  c.width = W / 2; c.height = H / 2; g.imageSmoothingEnabled = false;
  g.drawImage(drawCard(rd, recipe, time, note, time), 0, 0, W / 2, H / 2);
  return { data: new Uint8Array(g.getImageData(0, 0, W / 2, H / 2).data.buffer), width: W / 2, height: H / 2 };
}
