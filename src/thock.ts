// The sound of a key, worked out sample by sample. A good keyboard was measured to learn its shape, and none of it was copied:
// a crack of two or three milliseconds, brightest at 2 to 3 kHz, over a low knock near 300 Hz with little in between,
// and then the case, much quieter, dying away within a twentieth of a second. The crack is a crowd of
// unrelated tones too short to be heard as notes, and the case is noise, so nothing rings or sounds digital.
/** One line per band: its middle in Hz, the level of the crack, the level of the case (both in dB), and how long the case takes to fade, in ms. */
export type Shape = readonly (readonly [hz: number, crack: number, tail: number, fade: number])[];
export interface Knock {
  shape: Shape;
  /** Below 1 is a bigger, deeper key. */
  size?: number;
  /** Takes off the top, in dB for every octave above 1 kHz. */
  soft?: number;
  /** How much of the case is heard. */
  tail?: number;
  /** Later, smaller knocks: how many ms after the first, and how strong. */
  after?: readonly (readonly [ms: number, k: number])[];
  /** The snap of a spring inside, before the parts meet: how many ms earlier, and how strong. */
  click?: readonly [ms: number, k: number];
  /** The weight behind it: a very low, short push. */
  thud?: number;
  loud: number;
}
const LEAD = 0.0004; // how quickly the parts meet, in seconds

export function knock(o: Knock, rate: number, rnd: () => number): Float32Array<ArrayBuffer> {
  const { size = 1, soft = 0, tail = 1, after = [], click, thud = 0 } = o, lead = click?.[0] ?? 0, n = Math.ceil(rate * (0.09 + lead / 1000 + (after.at(-1)?.[0] ?? 0) / 1000)), out = new Float32Array(n);
  /** Adds a very short tone with a round shoulder. */
  const tone = (at: number, f: number, amp: number, fade: number): void => {
    if (f > rate * 0.42 || f < 40) return;
    const w = (2 * Math.PI * f) / rate, c = 2 * Math.cos(w), p = rnd() * 2 * Math.PI, end = Math.min(n, at + Math.ceil(fade * rate * 2.6));
    let a = Math.sin(p - w), b = Math.sin(p - 2 * w);
    for (let i = at; i < end; i++) { const s = c * a - b, t = (i - at) / rate; b = a; a = s; out[i]! += s * amp * Math.min(1, t / LEAD) * Math.exp(-((t / fade) ** 2)); }
  };
  /** Adds noise from one band, fading away. */
  const wash = (at: number, f: number, level: number, fade: number): void => {
    if (f > rate * 0.42 || f < 40) return;
    const r = Math.exp((-Math.PI * f * 0.32) / rate), c1 = 2 * r * Math.cos((2 * Math.PI * f) / rate), c2 = -r * r, warm = Math.ceil((rate * 3) / f), len = Math.min(n - at, Math.ceil(fade * rate * 6)), y = new Float32Array(warm + len);
    let a = 0, b = 0, p = 0, q = 0, e = 0;
    for (let i = 0; i < y.length; i++) { const x = rnd() - 0.5, s = x - q + c1 * a + c2 * b; q = p; p = x; b = a; a = s; y[i] = s; if (i >= warm) e += s * s; }
    const g = level / Math.sqrt(e / len || 1);
    for (let i = 0; i < len; i++) out[at + i]! += y[warm + i]! * g * Math.min(1, i / rate / LEAD) * Math.exp(-i / rate / fade);
  };
  const strike = (ms: number, k: number): void => {
    const at = Math.round((rate * (ms + lead)) / 1000);
    for (const [hz, crack, ring, fade] of o.shape) {
      const level = (db: number): number => 10 ** ((db - soft * Math.max(0, Math.log2((hz * size) / 1000)) + (rnd() - 0.5) * 4) / 20) * k, near = (): number => hz * size * 2 ** ((rnd() - 0.5) * 0.5);
      for (let i = 0; i < 5; i++) tone(at, near(), level(crack) * 0.63, hz < 450 ? 0.0062 : 0.0026);
      wash(at + Math.round(rate * 0.001), hz * size, level(ring) * tail, (fade / 1000) * (0.85 + rnd() * 0.3));
    }
  };
  strike(0, 1);
  for (const [ms, k] of after) strike(ms * (0.8 + rnd() * 0.4), k * (0.7 + rnd() * 0.6));
  // Three tones around 90 Hz, gone in a few hundredths of a second: felt more than heard
  if (thud) for (const f of [68, 92, 121]) tone(Math.round((rate * lead) / 1000), f * (0.94 + rnd() * 0.12), thud, 0.02);
  // As loud as its loudest millisecond, so a sharp peak does not make a take quieter
  const ms = Math.round(rate / 1000);
  let top = 1e-6;
  for (let i = 0; i + ms <= n; i += ms) { let e = 0; for (let j = i; j < i + ms; j++) e += out[j]! ** 2; top = Math.max(top, Math.sqrt(e / ms)); }
  // The snap is set against the loudest moment, so the balance is the same in every sound: two tiny cracks, 1 ms apart
  if (click) for (const [ms, k] of [[0, 1], [1.1 + rnd() * 0.5, 0.55]] as const) for (let i = 0; i < 9; i++) tone(Math.round((rate * ms) / 1000), 2100 * 2 ** (rnd() * 1.1), top * click[1] * k * 0.5 * (0.8 + rnd() * 0.4), 0.0011);
  for (let i = 0; i < n; i++) out[i]! *= (o.loud / top) * Math.min(1, (n - i) / (rate * 0.01));
  return out;
}
