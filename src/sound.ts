// Firm, heavy buttons, built on the sound of a good mechanical keyboard. No recordings: thock.ts
// works each one out. Every sound has a few takes, played in turn, because a real key never lands the same way twice.
import { knock, type Knock, type Shape } from './thock.ts';

// Fitted to measurements of a real keyboard, so the balance of the bands and the fading are right
const PRESS: Shape = [[80, -16, -44, 26], [125, -23, -32, 26], [200, -16, -20, 26], [315, -4, -17, 21], [500, -5, -20, 24], [700, -3, -22, 23], [1000, -18, -27, 26], [1400, -17, -38, 26], [2000, 0, -15, 22], [2800, -1, -12, 26], [4000, -6, -22, 22], [5600, -5, -26, 22], [8000, -11, -24, 21], [11000, -14, -36, 23]];
const RELEASE: Shape = [[80, -16, -47, 26], [125, -30, -33, 26], [200, -17, -20, 26], [315, -11, -25, 26], [500, -9, -24, 26], [700, -7, -23, 26], [1000, -14, -29, 26], [1400, -17, -47, 26], [2000, -3, -17, 26], [2800, 0, -13, 26], [4000, -11, -29, 24], [5600, -14, -36, 26], [8000, -12, -28, 24], [11000, -18, -39, 24]];
// Buttons on a machine: a muted, heavy knock against a stop, with a little of the snap of a clicky switch left in it.
// `size` sets the pitch (the real keyboard is 1), `soft` how muted it is, `click` the snap, and `thud` the weight
const VOICES = {
  pad: { shape: PRESS, size: 0.44, soft: 7.8, tail: 0.45, thud: 0.8, click: [13, 0.2], loud: 0.27 }, padUp: { shape: RELEASE, size: 0.5, soft: 7.8, tail: 0.4, thud: 0.35, click: [6, 0.24], loud: 0.075 }, // the big keys
  key: { shape: PRESS, size: 0.5, soft: 7.4, tail: 0.45, thud: 0.68, click: [10, 0.2], loud: 0.225 }, keyUp: { shape: RELEASE, size: 0.56, soft: 7.4, tail: 0.4, thud: 0.3, click: [5, 0.24], loud: 0.065 },
  main: { shape: PRESS, size: 0.36, soft: 7.6, tail: 0.6, thud: 0.95, click: [17, 0.18], after: [[12, 0.25]], loud: 0.3 }, // Save PNG, the heaviest
  mainUp: { shape: RELEASE, size: 0.42, soft: 7.6, tail: 0.6, thud: 0.45, click: [8, 0.22], loud: 0.09 },
  lock: { shape: PRESS, size: 0.42, soft: 9, tail: 0.35, thud: 0.9, loud: 0.26 }, // a locked or greyed-out key: it knocks against its stop, with no snap
  switch: { shape: PRESS, size: 0.46, soft: 7.4, tail: 0.45, thud: 0.68, click: [16, 0.26], loud: 0.22 }, switchUp: { shape: RELEASE, size: 0.56, soft: 7.4, loud: 0.05 }, // over the hump, then the stop
  notch: { shape: PRESS, size: 0.46, soft: 7.6, thud: 0.68, click: [9, 0.2], loud: 0.21 }, // the scale slider falling into place
  tick: { shape: RELEASE, size: 0.7, soft: 6.5, tail: 0.4, loud: 0.04 }, stop: { shape: PRESS, size: 0.45, soft: 7.8, thud: 0.6, loud: 0.16 }, // along a slider, and at its ends
  cell: { shape: PRESS, size: 0.72, soft: 6.5, tail: 0.45, loud: 0.048 }, cap: { shape: PRESS, size: 0.55, soft: 7.2, thud: 0.45, click: [7, 0.18], loud: 0.15 },
} satisfies Record<string, Knock>;
type Name = keyof typeof VOICES;

const VOLUME = 0.6, TAKES = 5;
let ctx: AudioContext | null = null, out: GainNode;
const takes = new Map<Name, { list: AudioBuffer[]; next: number }>();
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
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** `pitch` shifts the whole sound. */
export function play(name: Name, pitch = 1): void {
  if (muted) return;
  const c = start();
  if (!c) return;
  let v = takes.get(name);
  if (!v) {
    // One take now, so the first press is not late, and the others in the pauses after it
    const list: AudioBuffer[] = [], add = (): void => { const d = knock(VOICES[name], c.sampleRate, Math.random), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); list.push(b); if (list.length < TAKES) setTimeout(add, 40); };
    v = { list, next: 0 }; takes.set(name, v); add();
  }
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = v.list[v.next++ % v.list.length]!; src.playbackRate.value = pitch * (0.97 + Math.random() * 0.06); g.gain.value = 0.85 + Math.random() * 0.2;
  src.connect(g).connect(out); src.start();
}

/** Browsers may give a press on a greyed-out key to what is around it, so look for the key by its place. */
const greyed = (t: Element, x: number, y: number): Element | null => t.closest('button:disabled') ?? [...t.querySelectorAll('button:disabled')].find((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && x >= b.left && x < b.right && y >= b.top && y < b.bottom; }) ?? null;
/** Which sound a control makes, going down and coming back up. */
function voice(t: EventTarget | null): [Name, Name | null] | null {
  const e = (t as Element | null)?.closest?.('button, select, .cap');
  if (!e || (e as HTMLButtonElement).disabled) return null;
  if (e.matches('.locked')) return ['lock', null];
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
  const lift = (): void => { if (up) play(up); up = null; pad = null; for (const e of document.querySelectorAll('.stuck')) e.classList.remove('stuck'); };
  addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const t = e.target as Element;
    const off = t.closest?.('.panel, .sign') ? greyed(t, e.clientX, e.clientY) : null;
    if (off) { off.classList.add('stuck'); play('lock'); return; } // it gives a little, and stops
    press(t);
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
