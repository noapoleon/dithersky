// Writes the music, one bar at a time, from a seed. Everything is a simple wave or a puff of noise: no recordings.
import { seeded } from './daily.ts';

export type Style = 'calm' | 'deep' | 'bells' | 'beats' | 'arcade' | 'drive';
export const STYLES: [Style, string, string][] = [
  ['calm', 'Calm', 'Slow chords and a few soft bells'], ['deep', 'Deep', 'Long low drones, with something calling far away'], ['bells', 'Bells', 'A music box in a big room'],
  ['beats', 'Beats', 'Warm chords over slow, dusty drums'], ['arcade', 'Arcade', 'An old game console, playing gently'], ['drive', 'Drive', 'Night-time synths with a steady pulse'],
];
/** How much of each style is heard straight, and how much through the echo of the room. */
export const MIX: Record<Style, readonly [dry: number, wet: number, loud: number]> = { calm: [0.35, 0.9, 1], deep: [0.4, 0.9, 0.95], bells: [0.5, 0.7, 2], beats: [0.9, 0.22, 1.25], arcade: [0.7, 0.3, 1.9], drive: [0.75, 0.32, 1.1] };

const FIVE = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 7, 9], [0, 2, 5, 7, 9], [0, 4, 6, 7, 11]], SEVEN = [[0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 6, 7, 9, 11]];
const CHORDS = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 5, 3, 4], [0, 2, 5, 3], [0, 4, 5, 3]];
const hz = (n: number): number => 440 * 2 ** ((n - 69) / 12);
let hiss: AudioBuffer | null = null;

export class Score {
  private c: BaseAudioContext;
  private out: AudioNode;
  private style: Style;
  private rnd: () => number;
  private root: number;
  private scale: number[];
  private chords: number[];
  /** Two short tunes. They come back, so the piece has something to remember. */
  private tunes: (number | null)[][];
  private pace: number;
  private bar = 0;
  /** When the next bar starts. */
  at: number;

  constructor(c: BaseAudioContext, out: AudioNode, seed: number, style: Style, at: number) {
    this.c = c; this.out = out; this.style = style; this.at = at;
    const rnd = (this.rnd = seeded(seed * 31 + 5)); rnd(); rnd();
    const pick = <T>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
    this.root = 41 + Math.floor(rnd() * 8);
    this.scale = style === 'calm' ? pick(FIVE) : style === 'deep' ? FIVE[1]! : pick(style === 'drive' ? SEVEN.slice(0, 2) : SEVEN);
    this.chords = pick(CHORDS); this.pace = rnd();
    this.tunes = [0, 1].map(() => { let n = Math.floor(rnd() * 5); return Array.from({ length: 16 }, (_, i) => { n = Math.max(0, Math.min(9, n + Math.round((rnd() - 0.5) * 4))); return rnd() < (i % 4 === 0 ? 0.8 : i % 2 ? 0.16 : 0.45) ? n : null; }); });
  }
  private hz(step: number, octave = 0): number { const n = this.scale.length; return hz(this.root + 12 * (Math.floor(step / n) + octave) + this.scale[((step % n) + n) % n]!); }
  private tone(f: number, t: number, len: number, peak: number, type: OscillatorType, rise: number, cut: number, wide = 1.1): void {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(), p = c.createStereoPanner(), rnd = this.rnd;
    o.type = type; o.frequency.value = f; o.detune.value = (rnd() - 0.5) * 9; l.type = 'lowpass'; l.frequency.value = cut; p.pan.value = (rnd() - 0.5) * wide;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + rise); g.gain.setTargetAtTime(0.0001, t + rise, Math.max(0.01, len - rise) / 3.5);
    o.connect(l).connect(g).connect(p).connect(this.out); o.start(t); o.stop(t + len + Math.min(1, len));
  }
  /** A puff of noise around one pitch: brushes, snares, wind. */
  private puff(t: number, len: number, peak: number, f: number, kind: BiquadFilterType = 'highpass', rise = 0.002): void {
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter();
    if (!hiss || hiss.sampleRate !== c.sampleRate) { hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    s.buffer = hiss; s.loop = true; l.type = kind; l.frequency.value = f; l.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + rise); g.gain.setTargetAtTime(0.0001, t + rise, Math.max(0.005, len - rise) / 3.5);
    s.connect(l).connect(g).connect(this.out); s.start(t, this.rnd() * 1.5); s.stop(t + len * 1.5);
  }
  private kick(t: number, peak: number): void {
    const o = this.c.createOscillator(), g = this.c.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.09); g.gain.setValueAtTime(peak, t); g.gain.setTargetAtTime(0.0001, t + 0.03, 0.07);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.5);
  }
  private chord(b: number): number { return this.chords[b % 4]!; }

  /** Writes one bar and moves on to the next. */
  next(): void { const len = this[this.style](this.at, this.bar); this.at += len; this.bar++; }

  private calm(t: number, bar: number): number {
    const rnd = this.rnd, len = 7 + rnd() * 3, base = [0, 3, 1, 4, 2][Math.floor(rnd() * 5)]!;
    this.tone(this.hz(base, -1), t, len + 4, 0.16, 'sine', 2.5, 300);
    for (const [i, s] of [0, 2, 4].entries()) for (const w of ['sawtooth', 'triangle'] as const) this.tone(this.hz(base + s + (rnd() < 0.3 ? 5 : 0)), t + i * 0.35, len + 5, w === 'triangle' ? 0.05 : 0.018, w, 3, 420 + rnd() * 500);
    if (bar > 0) for (let k = 0; k < 5; k++) if (rnd() < 0.5) this.tone(this.hz(base + 5 + Math.floor(rnd() * 6), 1), t + rnd() * len, 3.5, 0.028, 'sine', 0.02, 2000);
    return len;
  }
  private deep(t: number, bar: number): number {
    const rnd = this.rnd, len = 12 + rnd() * 4, low = [0, 0, 3, 1][bar % 4]!;
    for (const s of [0, 0, 2]) this.tone(this.hz(low + s, -1), t + rnd() * 2, len + 8, 0.05, 'sawtooth', 5, 150 + rnd() * 160);
    this.tone(this.hz(low, -1), t, len + 6, 0.17, 'sine', 4, 200);
    this.puff(t + rnd() * 3, len, 0.035, 260 + rnd() * 240, 'bandpass', 5);
    // A call from far away, and its answer
    if (rnd() < 0.7) { const at = t + 2 + rnd() * 5, n = 5 + Math.floor(rnd() * 5); this.tone(this.hz(n, 1), at, 5, 0.03, 'sine', 0.3, 1400); this.tone(this.hz(n - (rnd() < 0.5 ? 1 : 2), 1), at + 1.2, 6, 0.024, 'sine', 0.4, 1200); }
    return len;
  }
  private bells(t: number, bar: number): number {
    const beat = 0.36 + this.pace * 0.12, c = this.chord(bar >> 1), tune = this.tunes[[0, 0, 1, 0][(bar >> 1) % 4]!]!;
    const ding = (n: number, at: number, v: number): void => { const f = this.hz(n, 2); this.tone(f, at, 2.4, 0.07 * v, 'sine', 0.004, 6000, 0.7); this.tone(f * 3.01, at, 0.7, 0.014 * v, 'sine', 0.002, 9000, 0.7); };
    if (bar % 2 === 0) for (const s of [0, 2, 4]) this.tone(this.hz(c + s), t, beat * 13, 0.03, 'triangle', 1.6, 600);
    this.tone(this.hz(c), t, beat * 5, 0.07, 'sine', 0.01, 500, 0.2);
    for (let i = 0; i < 6; i++) { const n = tune[(i + (bar % 2) * 6) % 16]!; if (n !== null && bar > 0) ding(n, t + i * beat, 1 - 0.3 * (i % 3 ? 1 : 0)); if (i % 3 === 1) ding(c + 2, t + i * beat + 0.01, 0.35); if (i % 3 === 2) ding(c + 4, t + i * beat + 0.01, 0.35); }
    // The spring runs down a little at the end of every eight bars
    return beat * 6 * (bar % 8 === 7 ? 1.12 : 1);
  }
  private beats(t: number, bar: number): number {
    const rnd = this.rnd, beat = 60 / (70 + this.pace * 12), c = this.chord(bar), late = beat * 0.09, tune = this.tunes[[0, 0, 1, 0][(bar >> 1) % 4]!]!;
    for (const [i, s] of [0, 2, 4, 6].entries()) for (const [k, v] of [[1, 0.055], [2, 0.014]] as const) this.tone(this.hz(c + s) * k, t + i * 0.018, beat * 3.6, v, k === 1 ? 'triangle' : 'sine', 0.015, 900, 0.5);
    this.tone(this.hz(c, -1), t, beat * 1.6, 0.2, 'sine', 0.012, 400, 0); this.tone(this.hz(c + (rnd() < 0.4 ? 4 : 0), -1), t + beat * 2.5 + late, beat * 1.2, 0.16, 'sine', 0.012, 400, 0);
    if (bar > 1) {
      this.kick(t, 0.34); this.kick(t + beat * 2.5 + late, 0.26);
      for (const b of [1, 3]) { this.puff(t + beat * b, 0.16, 0.07, 1700, 'bandpass'); this.puff(t + beat * b, 0.05, 0.03, 4500); }
      for (let i = 0; i < 8; i++) this.puff(t + (i * beat) / 2 + (i % 2 ? late : 0), 0.045, i % 2 ? 0.011 : 0.018, 7500);
    }
    if (bar > 3 && bar % 8 < 6) for (let i = 0; i < 8; i++) { const n = tune[i + (bar % 2) * 8]!; if (n !== null) this.tone(this.hz(n + 4, 1), t + (i * beat) / 2 + (i % 2 ? late : 0), beat * 1.3, 0.04, 'sine', 0.012, 1800, 0.6); }
    for (let i = 0; i < 5; i++) this.puff(t + rnd() * beat * 4, 0.006, 0.006 + rnd() * 0.012, 3000); // dust on the record
    return beat * 4;
  }
  private arcade(t: number, bar: number): number {
    const beat = 60 / (92 + this.pace * 22), c = this.chord(bar), tune = this.tunes[[0, 0, 1, 0][(bar >> 1) % 4]!]!, up = [0, 2, 4, 7];
    for (let i = 0; i < 16; i++) this.tone(this.hz(c + up[(i * (bar % 4 === 3 ? 3 : 1)) % 4]!, 1), t + (i * beat) / 4, 0.16, 0.016, 'square', 0.003, 2600, 0.8);
    for (let i = 0; i < 8; i++) if (i !== 3 && i !== 6) this.tone(this.hz(c, i % 4 === 2 ? 0 : -1), t + (i * beat) / 2, 0.24, 0.13, 'triangle', 0.004, 1200, 0);
    if (bar > 1) for (let i = 0; i < 16; i++) { const n = tune[i]!; if (n !== null) this.tone(this.hz(n, 2), t + (i * beat) / 4, 0.34, 0.03, 'square', 0.004, 3200, 0.2); }
    if (bar > 3) for (const b of [0, 1, 2, 3]) { if (b % 2) this.puff(t + b * beat, 0.09, 0.028, 2500); else this.kick(t + b * beat, 0.14); this.puff(t + (b + 0.5) * beat, 0.03, 0.01, 8000); }
    return beat * 4;
  }
  private drive(t: number, bar: number): number {
    const beat = 60 / (84 + this.pace * 16), c = this.chord(bar >> 1), tune = this.tunes[(bar >> 3) % 2]!, open = 500 + 700 * (0.5 - 0.5 * Math.cos((bar / 8) * 2 * Math.PI)), up = [0, 4, 7, 9, 7, 4, 2, 4];
    if (bar % 2 === 0) for (const s of [0, 2, 4, 7]) for (const v of [0.02, 0.02]) this.tone(this.hz(c + s), t, beat * 9, v, 'sawtooth', 0.9, 700 + open * 0.4);
    for (let i = 0; i < 8; i++) this.tone(this.hz(c, -1), t + (i * beat) / 2, beat * 0.45, i % 2 ? 0.1 : 0.13, 'sawtooth', 0.006, 320 + open * 0.35, 0);
    for (let i = 0; i < 16; i++) if (bar > 1) this.tone(this.hz(c + up[i % 8]!, 1), t + (i * beat) / 4, 0.22, 0.026, 'sawtooth', 0.004, open * 1.8, 1);
    if (bar > 3) for (const b of [0, 1, 2, 3]) { this.kick(t + b * beat, 0.3); if (b % 2) { this.puff(t + b * beat, 0.24, 0.06, 1500, 'bandpass'); } this.puff(t + (b + 0.5) * beat, 0.05, 0.016, 7000); }
    if (bar > 7) for (let i = 0; i < 16; i += 2) { const n = tune[i]!; if (n !== null) this.tone(this.hz(n, 1), t + (i * beat) / 4, beat * 1.4, 0.034, 'triangle', 0.03, 2200, 0.3); }
    return beat * 4;
  }
}
