// Sprite sheets for games: one loop as a grid of frames, one art pixel per pixel, with a clear background if asked.
import type { Recipe } from './schema.ts';
import type { Renderer } from './renderer.ts';

export interface SheetOptions { frames: number; clear: boolean }
const LIMIT = 8192;

export async function drawSheet(rd: Renderer, recipe: Recipe, { frames, clear }: SheetOptions, onProgress: (x: number) => void, cancelled: () => boolean): Promise<{ canvas: HTMLCanvasElement; w: number; h: number; cols: number } | null> {
  const r = structuredClone(recipe), c = r.values.canvas!, px = r.values.style!.pixel as number;
  const w = c.width = Math.ceil((c.width as number) / px), h = c.height = Math.ceil((c.height as number) / px);
  const cols = Math.ceil(Math.sqrt(frames)), rows = Math.ceil(frames / cols);
  if (cols * w > LIMIT || rows * h > LIMIT) throw new Error(`The sheet would be ${cols * w} × ${rows * h} pixels. Use fewer frames, a smaller canvas or bigger pixels.`);
  r.values.style!.pixel = 1; r.values.style!.vignette = 0; r.values.style!.grain = 0; r.values.style!.scanlines = 0;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
  canvas.width = cols * w; canvas.height = rows * h;
  // Drawn on black and on white: what differs is background
  const on = (col: string): Recipe => ({ ...r, functions: { ...r.functions, background: `vec3(${col})` } }), black = on('0.0'), white = on('1.0');
  for (let i = 0; i < frames; i++) {
    if (cancelled()) return null;
    const time = i / frames;
    rd.render(clear ? black : r, { time });
    const { data } = rd.read();
    if (clear) {
      rd.render(white, { time });
      const b = rd.read().data;
      for (let p = 0; p < data.length; p += 4) if (Math.abs(data[p]! - b[p]!) + Math.abs(data[p + 1]! - b[p + 1]!) + Math.abs(data[p + 2]! - b[p + 2]!) > 24) data.fill(0, p, p + 4);
    }
    g.putImageData(new ImageData(new Uint8ClampedArray(data.buffer), w, h), (i % cols) * w, Math.floor(i / cols) * h);
    onProgress((i + 1) / frames);
    await new Promise((ok) => setTimeout(ok));
  }
  return { canvas, w, h, cols };
}
