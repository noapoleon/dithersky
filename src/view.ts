// Where the picture sits on screen. The live view draws the scene past the edges of
// the picture; the "frame" is the part that gets saved. All of this is plain maths.
import type { Recipe } from './schema.ts';

/** Positions are in grid cells (art pixels), counted from the bottom left, as in WebGL. */
export interface View {
  gridW: number; gridH: number;
  /** Corner and size of the frame. */
  ox: number; oy: number; fw: number; fh: number;
  /** Where uv (0, 0) falls, counted from the frame corner, and how many cells one uv unit takes. */
  cx: number; cy: number; half: number;
  /** Device pixels per cell, and device pixels per CSS pixel. */
  cell: number; dpr: number;
}
export interface Rect { x: number; y: number; w: number; h: number }
export interface Canvas { width: number; height: number; x: number; y: number; size: number }

export const MIN_SIDE = 64, MAX_SIDE = 4096;
/** Beyond this many cells, smooth pictures are previewed at a lower resolution. */
const MAX_CELLS = 1_400_000;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const fix = (v: number): number => Number(v.toFixed(6));
const canvasOf = (r: Recipe): Canvas => r.values.canvas as unknown as Canvas;
const pixelOf = (r: Recipe): number => r.values.style!.pixel as number;

/** The finished picture, with nothing around it. */
export function frameView(r: Recipe): View {
  const c = canvasOf(r), p = pixelOf(r), fw = Math.ceil(c.width / p), fh = Math.ceil(c.height / p);
  const half = Math.min(fw, fh) / 2 / c.size;
  return { gridW: fw, gridH: fh, ox: 0, oy: 0, fw, fh, half, cx: fw / 2 - c.x * half, cy: fh / 2 - c.y * half, cell: p, dpr: 1 };
}

/** Fills the screen, with the frame fitted into `area` (CSS pixels, from the top left) and its centre at `center`. */
export function screenView(r: Recipe, screen: { w: number; h: number; dpr: number }, area: Rect, center = { x: area.x + area.w / 2, y: area.y + area.h / 2 }): View {
  const f = frameView(r), { dpr } = screen, W = Math.ceil(screen.w * dpr), H = Math.ceil(screen.h * dpr);
  const fit = Math.min((area.w * dpr) / f.fw, (area.h * dpr) / f.fh);
  let cell = Math.max(1, Math.floor(fit)), k = 1; // whole device pixels, so every art pixel is the same size
  if (pixelOf(r) === 1 || fit < 1) {
    cell = Math.max(1, Math.ceil(Math.sqrt((W * H) / MAX_CELLS)));
    k = fit / cell;
  }
  return around(f, k, cell, dpr, W, H, (center.x * dpr) / cell, Math.ceil(H / cell) - (center.y * dpr) / cell);
}

function around(f: View, k: number, cell: number, dpr: number, W: number, H: number, midX: number, midY: number): View {
  const fw = Math.max(1, Math.round(f.fw * k)), fh = Math.max(1, Math.round(f.fh * k)), half = f.half * k;
  const ox = Math.round(midX - fw / 2), oy = Math.round(midY - fh / 2);
  return { gridW: Math.ceil(W / cell), gridH: Math.ceil(H / cell), ox, oy, fw, fh, half, cx: f.cx * k, cy: f.cy * k, cell, dpr };
}

/** The same screen position and zoom as `held`, for a frame that has changed: the scene stays still while you crop. */
export function heldView(r: Recipe, held: View): View {
  const f = frameView(r), k = held.half / f.half, c = canvasOf(r);
  const fw = Math.max(1, Math.round(f.fw * k)), fh = Math.max(1, Math.round(f.fh * k));
  const x0 = held.ox + held.cx, y0 = held.oy + held.cy;
  const ox = Math.round(x0 + c.x * held.half - fw / 2), oy = Math.round(y0 + c.y * held.half - fh / 2);
  return { ...held, ox, oy, fw, fh, cx: x0 - ox, cy: y0 - oy };
}

/** The frame in CSS pixels from the top left. */
export function frameRect(v: View): Rect {
  const s = v.cell / v.dpr;
  return { x: v.ox * s, y: (v.gridH - v.oy - v.fh) * s, w: v.fw * s, h: v.fh * s };
}
/** uv (0, 0) in CSS pixels, and the CSS pixels in one uv unit. */
export function uvOnScreen(v: View): { x: number; y: number; half: number } {
  const s = v.cell / v.dpr;
  return { x: (v.ox + v.cx) * s, y: (v.gridH - v.oy - v.cy) * s, half: v.half * s };
}

/** Largest and smallest frame side, in cells of this view. */
export function sideLimits(r: Recipe, v: View): [number, number] {
  const k = v.half / frameView(r).half, p = pixelOf(r);
  return [Math.ceil(MIN_SIDE / p) * k, Math.floor(MAX_SIDE / p) * k];
}

/** Turns a frame drawn on screen (in cells) into canvas settings. Like cropping a photo: detail stays, the size in pixels changes. */
export function cropTo(r: Recipe, v: View, f: { ox: number; oy: number; fw: number; fh: number }, ratio: number | null = null): Canvas {
  const out = frameView(r).half, p = pixelOf(r);
  const cells = (n: number): number => clamp(Math.round((n / v.half) * out), Math.ceil(MIN_SIDE / p), Math.floor(MAX_SIDE / p));
  const width = cells(f.fw) * p, height = ratio ? clamp(Math.round(width / ratio), MIN_SIDE, MAX_SIDE) : cells(f.fh) * p;
  return {
    width, height,
    x: fix(clamp((f.ox + f.fw / 2 - v.ox - v.cx) / v.half, -4, 4)),
    y: fix(clamp((f.oy + f.fh / 2 - v.oy - v.cy) / v.half, -4, 4)),
    size: fix(clamp(Math.min(Math.ceil(width / p), Math.ceil(height / p)) / 2 / out, 0.05, 4)),
  };
}

/** A new shape with the same short side, so the subject keeps its size. */
export function withAspect(c: Canvas, ratio: number): Canvas {
  const short = Math.min(c.width, c.height), k = Math.min(1, MAX_SIDE / (short * Math.max(ratio, 1 / ratio)));
  const w = Math.round(ratio >= 1 ? short * ratio * k : short * k), h = Math.round(ratio >= 1 ? short * k : (short / ratio) * k);
  return { ...c, width: clamp(w, MIN_SIDE, MAX_SIDE), height: clamp(h, MIN_SIDE, MAX_SIDE) };
}

/** An exact size in pixels. The art pixels grow along with it, so the picture looks the same. */
export function withSize(c: Canvas, pixel: number, width: number, height: number): { canvas: Canvas; pixel: number } {
  const w = clamp(Math.round(width), MIN_SIDE, MAX_SIDE), h = clamp(Math.round(height), MIN_SIDE, MAX_SIDE);
  const k = Math.min(w, h) / Math.min(c.width, c.height);
  return { canvas: { ...c, width: w, height: h }, pixel: pixel === 1 ? 1 : clamp(Math.round(pixel * k), 2, 32) };
}

/** Lying down. Photo mode turns them upright. */
export const ASPECTS: [string, number][] = [['1:1', 1], ['5:4', 5 / 4], ['4:3', 4 / 3], ['3:2', 3 / 2], ['16:9', 16 / 9], ['2:1', 2], ['21:9', 21 / 9]];
export const SIZES: [string, number, number][] = [
  ['Profile picture', 1024, 1024], ['Full HD', 1920, 1080], ['QHD', 2560, 1440], ['4K', 3840, 2160], ['Ultrawide', 3440, 1440],
  ['Phone wallpaper', 1080, 2400], ['Post, portrait', 1080, 1350], ['Story', 1080, 1920], ['Banner', 1500, 500], ['Link preview', 1200, 630], ['A4 print', 2480, 3508],
];

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
/** Drags one side or corner of a rectangle (y down). The opposite side stays put; `ratio` is width / height. */
export function resizeRect(f: Rect, at: Handle, dx: number, dy: number, ratio: number | null, [min, max]: [number, number]): Rect {
  const sx = at.includes('e') ? 1 : at.includes('w') ? -1 : 0, sy = at.includes('s') ? 1 : at.includes('n') ? -1 : 0;
  let w = f.w + dx * sx, h = f.h + dy * sy;
  if (ratio) {
    // A corner follows whichever direction was dragged further
    w = !sx ? h * ratio : !sy ? w : Math.max(w, h * ratio);
    w = clamp(w, Math.max(min, min * ratio), Math.min(max, max * ratio)); h = w / ratio;
  } else { w = clamp(w, min, max); h = clamp(h, min, max); }
  return { x: sx > 0 ? f.x : sx < 0 ? f.x + f.w - w : f.x + (f.w - w) / 2, y: sy > 0 ? f.y : sy < 0 ? f.y + f.h - h : f.y + (f.h - h) / 2, w, h };
}
/** Reads "7:5", "7/5", "7x5" or "1.4". */
export function parseRatio(text: string): number | null {
  const m = /^\s*(\d*\.?\d+)\s*(?:[:/x×]\s*(\d*\.?\d+)\s*)?$/i.exec(text), v = m ? Number(m[1]) / Number(m[2] ?? 1) : NaN;
  return v >= 1 / 16 && v <= 16 ? v : null;
}
