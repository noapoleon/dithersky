// The music player: plays what score.ts writes, through the echo of a big room.
// The same seed and style always give the same piece. Browsers allow no sound before a click or a key.
import { seeded } from './daily.ts';
import { MIX, STYLES, Score, type Style } from './score.ts';

const FIRST = ['Slow', 'Far', 'Quiet', 'Cold', 'Low', 'Silver', 'Long', 'Last', 'Deep', 'Pale'], SECOND = ['orbit', 'signal', 'tide', 'light', 'drift', 'harbour', 'winter', 'horizon', 'engine', 'garden'];
let ctx: AudioContext | null = null, master: GainNode, room: ConvolverNode, soft: BiquadFilterNode, meter: AnalyserNode;
let timer = 0, resting = 0, silent = false, playing = false, wanted = true, volume = 0.4, seed = 1, style: Style = 'arcade', score: Score, bus: GainNode | null = null;
try {
  const v = Number(localStorage.getItem('music-volume') ?? NaN), k = localStorage.getItem('music-style');
  if (v >= 0 && v <= 1) volume = v;
  if (STYLES.some((x) => x[0] === k)) style = k as Style;
  wanted = localStorage.getItem('music') !== 'off';
} catch { /* no storage */ }
const keep = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* only for this visit */ } };

export const musicOn = (): boolean => playing;
export const musicVolume = (): number => volume;
export const musicStyle = (): Style => style;
/** Music is on unless someone turned it off, now or on an earlier visit. */
export const musicWanted = (): boolean => wanted;
export function wantMusic(on: boolean): void { wanted = on; keep('music', on ? 'on' : 'off'); }
export function tuneName(s: number): string { const r = seeded(s * 31 + 5); return `${FIRST[Math.floor(r() * FIRST.length)]} ${SECOND[Math.floor(r() * SECOND.length)]}`; }

/** The echo of a big room, `seconds` long. */
function hall(c: BaseAudioContext, seconds = 5): ConvolverNode {
  const n = c.createConvolver(), echo = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); let low = 0; for (let i = 0; i < d.length; i++) { low += ((Math.random() * 2 - 1) - low) * 0.25; d[i] = low * (1 - i / d.length) ** 2.6; } }
  n.buffer = echo; return n;
}
/** Where a piece of this style is written to: part goes straight to `out`, part through the room. */
function channel(c: BaseAudioContext, to: AudioNode, room: AudioNode, k: Style): GainNode {
  const g = c.createGain(), [dry, wet, loud] = MIX[k];
  for (const [v, n] of [[dry * loud, to], [wet * loud, room]] as const) { const q = c.createGain(); q.gain.value = v; g.connect(q).connect(n); }
  return g;
}
function setup(): AudioContext {
  if (ctx) return ctx;
  const c = (ctx = new AudioContext({ latencyHint: 'balanced' }));
  soft = c.createBiquadFilter();
  master = c.createGain(); master.gain.value = 0; meter = c.createAnalyser(); meter.fftSize = 64;
  soft.type = 'lowpass'; soft.frequency.value = 2400;
  room = hall(c); room.connect(soft).connect(master); master.connect(meter); meter.connect(c.destination);
  return c;
}
/** Writes a little ahead of what is being heard. */
function compose(): void {
  // After a long sleep in a background tab, carry on from now instead of catching up
  if (score.at < ctx!.currentTime) score.at = ctx!.currentTime + 0.1;
  while (score.at < ctx!.currentTime + 6) score.next();
  timer = window.setTimeout(compose, 1500);
}
/** Fades out the piece that is playing, and lets go of the notes it had already written. Whatever is left of its own fade-in is dropped first. */
function hush(): void {
  const old = bus, now = ctx?.currentTime ?? 0; bus = null;
  if (!old) return;
  old.gain.cancelScheduledValues(now); old.gain.setTargetAtTime(0, now, 0.2); setTimeout(() => old.disconnect(), 1200);
}
/** Cuts everything within a blink, the echo too, or brings it back. The context stops, so a pause costs nothing. */
function rest(on: boolean): void {
  clearTimeout(resting); if (!ctx) return;
  const c = ctx, now = c.currentTime, g = master.gain;
  g.cancelScheduledValues(now); g.setTargetAtTime(on ? 0 : volume * 0.5, now, on ? 0.008 : 0.05);
  if (on) resting = window.setTimeout(() => void c.suspend(), 50); else void c.resume();
}
/** No sound at all, whether or not a song is playing. It goes on from the same note after. */
export function silence(on: boolean): void { silent = on; if (playing || on) rest(on); }
let change = 0;
/** Starts the new piece once nothing has changed for a moment, so quick changes give one switch and not a pile of songs. */
function soon(wait: number): void { clearTimeout(change); change = window.setTimeout(() => { if (playing) begin(); }, wait); }
function begin(): void {
  clearTimeout(change);
  const c = setup();
  clearTimeout(timer);
  hush();
  bus = channel(c, master, room, style); bus.gain.setValueAtTime(0.0001, c.currentTime); bus.gain.setTargetAtTime(1, c.currentTime, 0.5);
  score = new Score(c, bus, seed, style, c.currentTime + 0.15);
  compose();
  rest(silent);
}
/** A piece as a finished recording, for the tests. */
export async function record(s: number, k: Style, seconds: number, rate = 24000): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, rate * seconds, rate), r = hall(c), soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 2400; r.connect(soft).connect(c.destination);
  const p = new Score(c, channel(c, c.destination, r, k), s, k, 0); while (p.at < seconds) p.next();
  return c.startRendering();
}
export function setMusicStyle(k: Style): void { if (k === style) return; style = k; keep('music-style', k); soon(150); }
export function playMusic(on: boolean): void {
  if (on === playing) return;
  playing = on;
  if (on) {
    // What was left of the echo when it stopped belongs to the last song
    if (ctx) { const echo = room.buffer; room.disconnect(); room = ctx.createConvolver(); room.buffer = echo; room.connect(soft); }
    begin();
  } else { clearTimeout(timer); clearTimeout(change); rest(true); hush(); }
}
export const musicSeed = (): number => seed;
let chosen = false;
/** Another piece. The picture has nothing to do with it, and from here on the music no longer follows the picture. */
export function nextSong(): void { chosen = true; const was = tuneName(seed); do seed = Math.floor(Math.random() * 1_000_000); while (tuneName(seed) === was); soon(150); }
/** Follows the seed of the picture, until someone picks a song. A new seed fades into its own piece. */
export function tune(s: number): void { if (chosen || s === seed) return; seed = s; soon(700); }
export function setMusicVolume(v: number): void {
  volume = v;
  if (ctx && playing && !silent) master.gain.setTargetAtTime(v * 0.5, ctx.currentTime, 0.05);
  keep('music-volume', String(v));
}
const bins = new Uint8Array(32);
/** Loudness of `n` bands, 0 to 1. */
export function levels(n: number): number[] {
  if (!playing || silent || !ctx) return Array<number>(n).fill(0);
  meter.getByteFrequencyData(bins);
  return Array.from({ length: n }, (_, i) => Math.min(1, (bins[Math.floor((i / n) * 9)]! / 255) * 1.15));
}
