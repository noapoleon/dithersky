// Looping videos, encoded frame by frame in the browser, so nothing is dropped and the loop is exact.
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { Recipe } from './schema.ts';
import { gifLength } from './recipe.ts';
import type { Renderer } from './renderer.ts';

export const VIDEO_FPS = 30, MAX_SECONDS = 120;
export const canVideo = (): boolean => typeof VideoEncoder !== 'undefined';
// H.264 plays everywhere. Its baseline profile comes first: it keeps the frames in order, so the loop has no gap
const CODECS = [['avc1.42e034', 'avc'], ['avc1.42003e', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.640033', 'avc'], ['vp09.00.51.08', 'vp9'], ['av01.0.13M.08', 'av1']] as const;

/** The H.264 header, made from the first frame. Firefox repeats a byte in its own, and strict players refuse such a file. */
function avcHeader(first: EncodedVideoChunk): Uint8Array<ArrayBuffer> | null {
  const d = new Uint8Array(first.byteLength);
  first.copyTo(d);
  let sps: Uint8Array | null = null, pps: Uint8Array | null = null;
  for (let p = 0; p + 5 <= d.length;) {
    const n = new DataView(d.buffer).getUint32(p), unit = d.subarray(p + 4, p + 4 + n), type = unit[0]! & 31;
    if (type === 7) sps ??= unit;
    if (type === 8) pps ??= unit;
    p += 4 + n;
  }
  // High profile needs four more bytes, so leave that one to the browser
  if (!sps || !pps || sps[1]! >= 100) return null;
  return new Uint8Array([1, sps[1]!, sps[2]!, sps[3]!, 0xff, 0xe1, sps.length >> 8, sps.length & 255, ...sps, 1, pps.length >> 8, pps.length & 255, ...pps]);
}

export async function encodeVideo(rd: Renderer, recipe: Recipe, onProgress: (x: number) => void, cancelled: () => boolean): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!canVideo()) throw new Error('This browser cannot make videos. Try a recent Chrome, Edge, Firefox or Safari on a computer.');
  const r = structuredClone(recipe), c = r.values.canvas!, len = gifLength(r);
  if (!len) throw new Error('These rotations never line up again. Use multiples of 0.05, or set Motion to swing.');
  if (len.seconds > MAX_SECONDS) throw new Error(`This loop takes ${Math.round(len.seconds)} s to close (the limit is ${MAX_SECONDS}). Use rounder numbers of turns, or set Motion to swing.`);
  // Video sizes are even numbers
  const width = c.width = Math.floor((c.width as number) / 2) * 2, height = c.height = Math.floor((c.height as number) / 2) * 2, frames = Math.max(2, Math.round(len.seconds * VIDEO_FPS));
  // Dithering is hard on video, so this is generous
  const bitrate = Math.round(Math.min(60e6, Math.max(6e6, width * height * VIDEO_FPS * 0.22)));
  let config: VideoEncoderConfig | null = null, kind: 'avc' | 'vp9' | 'av1' = 'avc';
  for (const [codec, k] of CODECS) {
    const want: VideoEncoderConfig = { codec, width, height, bitrate, framerate: VIDEO_FPS, ...(k === 'avc' ? { avc: { format: 'avc' as const } } : {}) };
    if ((await VideoEncoder.isConfigSupported(want).catch(() => null))?.supported) { config = want; kind = k; break; }
  }
  if (!config) throw new Error('This browser cannot make a video of this size. Try a smaller one.');
  const target = new ArrayBufferTarget(), mux = new Muxer({ target, video: { codec: kind, width, height, frameRate: VIDEO_FPS }, fastStart: 'in-memory' });
  let failed: Error | null = null;
  const chunks: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][] = [];
  const enc = new VideoEncoder({ output: (chunk, meta) => { chunks.push([chunk, meta]); }, error: (e) => { failed = e; } });
  enc.configure(config);
  try {
    for (let i = 0; i < frames; i++) {
      if (cancelled()) return null;
      if (failed) throw failed;
      rd.render(r, { time: (i / frames) * len.loops });
      const { data } = rd.read(), frame = new VideoFrame(data, { format: 'RGBA', codedWidth: width, codedHeight: height, timestamp: Math.round((i * 1e6) / VIDEO_FPS), duration: Math.round(1e6 / VIDEO_FPS) });
      enc.encode(frame, { keyFrame: i % 60 === 0 }); frame.close();
      while (enc.encodeQueueSize > 4 && !failed) await new Promise((ok) => setTimeout(ok, 2));
      onProgress((i + 1) / frames);
      await new Promise((ok) => setTimeout(ok));
    }
    await enc.flush();
    if (failed) throw failed;
  } finally { if (enc.state !== 'closed') enc.close(); }
  // Some encoders hand frames over in the order they are decoded, not shown. The file needs both times
  const order = chunks.map(([c]) => c.timestamp).sort((a, b) => a - b), late = Math.max(0, ...chunks.map(([c], i) => order[i]! - c.timestamp));
  const fixed = kind === 'avc' && chunks[0] ? avcHeader(chunks[0][0]) : null;
  if (fixed) for (const [, meta] of chunks) if (meta?.decoderConfig) meta.decoderConfig.description = fixed;
  chunks.forEach(([c, meta], i) => mux.addVideoChunk(c, meta, c.timestamp + late, c.timestamp + late - order[i]!));
  mux.finalize();
  return new Uint8Array(target.buffer);
}
