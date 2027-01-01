import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import type { Recipe } from './schema.ts';
import { MAX_FRAMES, gifLength } from './recipe.ts';
import type { Renderer } from './renderer.ts';

export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dithersky';

export function download(data: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function exportPNG(rd: Renderer, r: Recipe, time: number): Promise<void> {
  rd.render(r, { time, aa: r.values.style!.pixel === 1 ? 2 : 1 });
  const { data, width, height } = rd.read(), c = document.createElement('canvas');
  c.width = width; c.height = height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data.buffer), width, height), 0, 0);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('The browser could not create the PNG. Try a smaller canvas.');
  download(blob, `${slug(r.name)}.png`);
}

const GIF_MAX = 640;

/** GIFs are capped at 640px. Pixel art drops to a whole-number pixel size, so it stays crisp. */
export function gifRecipe(r: Recipe): Recipe {
  const out = structuredClone(r), c = out.values.canvas!, st = out.values.style!;
  const w = c.width as number, h = c.height as number, px = st.pixel as number, long = Math.max(w, h);
  if (long <= GIF_MAX) return out;
  if (px === 1) {
    c.width = Math.round((w * GIF_MAX) / long);
    c.height = Math.round((h * GIF_MAX) / long);
    return out;
  }
  const p = Math.max(1, Math.floor((px * GIF_MAX) / long));
  c.width = Math.ceil(w / px) * p;
  c.height = Math.ceil(h / px) * p;
  st.pixel = p;
  return out;
}

type Frame = { data: Uint8Array; width: number; height: number };
/** `frame` draws something other than the plain picture, such as the ID card. */
export async function encodeGIF(rd: Renderer, recipe: Recipe, onProgress: (x: number) => void, cancelled: () => boolean, frame?: (time: number) => Frame): Promise<Uint8Array<ArrayBuffer> | null> {
  const r = frame ? recipe : gifRecipe(recipe), an = r.values.animation!, fps = an.fps as number;
  const len = gifLength(r);
  if (!len) throw new Error('These rotations never line up again. Use multiples of 0.05, or set Motion to swing.');
  const { frames, loops } = len;
  if (frames > MAX_FRAMES) throw new Error(`A clean loop needs ${frames} frames (the limit is ${MAX_FRAMES}). Use a rounder number of rotations, a lower fps, or set Motion to swing.`);
  const gif = GIFEncoder();
  let last = 0;
  for (let i = 0; i < frames; i++) {
    if (cancelled()) return null;
    const t = (i / frames) * loops;
    if (!frame) rd.render(r, { time: t });
    const { data, width, height } = frame ? frame(t) : rd.read();
    // The ID card has round corners: one colour of the 256 is kept for what is see-through
    const clear = !!frame, palette = quantize(data, clear ? 255 : 256, { format: 'rgb565' }), index = applyPalette(data, palette, 'rgb565');
    if (clear) { palette.push([0, 0, 0]); for (let q = 0; q < index.length; q++) if (data[q * 4 + 3]! < 128) index[q] = palette.length - 1; }
    // GIF delays are in 1/100 s: round the running total, so the loop keeps its length
    const end = Math.round(((i + 1) * 100) / fps);
    gif.writeFrame(index, width, height, { palette, delay: (end - last) * 10, repeat: 0, ...(clear ? { transparent: true, transparentIndex: palette.length - 1 } : {}) });
    last = end;
    onProgress((i + 1) / frames);
    await new Promise((ok) => setTimeout(ok));
  }
  gif.finish();
  return gif.bytes() as Uint8Array<ArrayBuffer>;
}
