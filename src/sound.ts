// Clicks for the keys, sliders and switches. Every sound is made here, from a short burst of noise and a low knock.
type Voice = readonly [noiseHz: number, noiseMs: number, noise: number, knockHz: number, knockMs: number, knock: number];
const VOICES = {
  pad: [1500, 9, 0.55, 118, 62, 0.95], padUp: [2500, 6, 0.3, 190, 26, 0.3],     // the big keys: deep and heavy
  key: [2300, 7, 0.5, 185, 36, 0.6], keyUp: [3300, 5, 0.28, 280, 16, 0.2],
  main: [1300, 11, 0.6, 92, 85, 1], mainUp: [2200, 7, 0.35, 160, 30, 0.35],     // Save PNG
  switch: [1900, 5, 0.7, 240, 30, 0.7], switchUp: [1100, 8, 0.6, 130, 45, 0.7], // a snap, then the stop
  notch: [1700, 8, 0.55, 150, 44, 0.7],                                         // the scale slider falling into place
  tick: [3000, 3, 0.2, 420, 9, 0.12], stop: [1000, 9, 0.45, 110, 40, 0.6],      // along a slider, and at its ends
  cell: [2600, 4, 0.26, 320, 12, 0.18], cap: [2700, 6, 0.4, 230, 22, 0.35],
} satisfies Record<string, Voice>;
type Name = keyof typeof VOICES;

const VOLUME = 0.3;
let ctx: AudioContext | null = null, out: GainNode, hiss: AudioBuffer;
let muted = false;
try { muted = localStorage.getItem('sound') === 'off'; } catch { /* no storage: sounds stay on */ }

export const soundOn = (): boolean => !muted;
export function setSound(on: boolean): void {
  muted = !on;
  try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* only lasts for this visit */ }
  if (on) play('key');
}

/** Browsers only allow sound after a click or a key press, so this starts on the first one. */
function start(): AudioContext | null {
  if (!ctx) {
    try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return null; }
    out = ctx.createGain(); out.gain.value = VOLUME; out.connect(ctx.destination);
    hiss = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** `pitch` shifts the whole sound. A little chance keeps repeats from sounding like a machine gun. */
export function play(name: Name, pitch = 1): void {
  if (muted) return;
  const c = start();
  if (!c) return;
  const [nf, nms, n, kf, kms, k] = VOICES[name], t = c.currentTime, p = pitch * (0.96 + Math.random() * 0.08);
  const env = (peak: number, ms: number): GainNode => { const g = c.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (ms * 4) / 1000); g.connect(out); return g; };
  const src = c.createBufferSource(), band = c.createBiquadFilter();
  src.buffer = hiss; band.type = 'bandpass'; band.frequency.value = nf * p; band.Q.value = 0.9;
  src.connect(band).connect(env(n, nms)); src.start(t, Math.random() * 0.04, (nms * 4) / 1000);
  const osc = c.createOscillator();
  osc.type = 'triangle'; osc.frequency.setValueAtTime(kf * 1.7 * p, t); osc.frequency.exponentialRampToValueAtTime(kf * p, t + 0.008);
  osc.connect(env(k, kms)); osc.start(t); osc.stop(t + (kms * 4) / 1000);
}

/** Which sound a control makes, going down and coming back up. */
function voice(t: EventTarget | null): [Name, Name | null] | null {
  const e = (t as Element | null)?.closest?.('button, select, .cap');
  if (!e || (e as HTMLButtonElement).disabled) return null;
  if (e.matches('.padkey')) return ['pad', 'padUp'];
  if (e.matches('.rocker')) return ['switch', 'switchUp'];
  if (e.matches('#scales button')) return ['notch', null];
  if (e.matches('[data-skin=main]')) return ['main', 'mainUp'];
  if (e.matches('.cap, select')) return ['cap', null];
  return ['key', 'keyUp'];
}
const TICKS = 24, places = new WeakMap<Element, number>();
let lastTick = 0;
/** Clicks as a slider passes its marks. */
function slide(r: HTMLInputElement): void {
  if (r.matches('.dial-range')) return play('notch');
  const f = (r.valueAsNumber - Number(r.min)) / (Number(r.max) - Number(r.min)), time = r.id === 'time', at = Math.round(f * (time ? 40 : TICKS)), now = performance.now();
  if (places.get(r) === at) return;
  const first = !places.has(r);
  places.set(r, at);
  if (first || now - lastTick < 16) return;
  lastTick = now;
  if (!time && (f <= 0 || f >= 1)) play('stop'); else play(time ? 'cell' : 'tick', 0.85 + f * 0.3);
}

export function attachSounds(): void {
  let up: Name | null = null, pad: { x: number; y: number } | null = null;
  const press = (t: EventTarget | null): void => { const v = voice(t); if (v) { play(v[0]); up = v[1]; } };
  const lift = (): void => { if (up) play(up); up = null; pad = null; };
  addEventListener('pointerdown', (e) => {
    if (e.button) return;
    press(e.target);
    const t = e.target as Element;
    if (t.matches?.('input[type=range]')) places.set(t, NaN);
    if (t.closest?.('.pad')) { pad = { x: e.clientX, y: e.clientY }; play('cap'); }
  }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, lift, true);
  addEventListener('pointermove', (e) => { if (pad && Math.hypot(e.clientX - pad.x, e.clientY - pad.y) > 10) { pad = { x: e.clientX, y: e.clientY }; play('tick'); } }, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ') && (e.target as Element).matches?.('button')) press(e.target); }, true);
  addEventListener('keyup', lift, true);
  addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.type === 'range') slide(t); }, true);
  addEventListener('wheel', (e) => { if ((e.target as Element).matches?.('.fader')) play('tick'); }, { capture: true, passive: true });
}
