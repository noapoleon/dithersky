// Widgets for the knobs in the schema: sliders, faders, rockers, colour keys and joined keys.
// They are real form controls with metal drawn on them, so keyboards and screen readers work.
import { SCHEMA, type Recipe, type Value } from './schema.ts';
import { FADERS, SWITCHES } from './layout.ts';
import { choice, group, h, key } from './dom.ts';
import { ART, skin } from './metal.ts';
import { RAMP } from './solid.ts';

export interface KnobHost { recipe(): Recipe; set(path: string[], value: Value): void; commit(): void }
export interface Widget { el: HTMLElement; refresh(): void; wide?: boolean }

const WORDS: Record<string, string> = { ramp: 'Ramp', posterize: 'Steps', nearest: 'Nearest', smooth: 'Smooth', none: 'None', checker: 'Checker', bayer4: 'Fine', bayer8: 'Finer', noise: 'Noise',
  rocky: 'Rocky', gas: 'Gas', star: 'Star', continuous: 'Continuous', swing: 'Swing', land: 'The land', sky: 'The sky',
  still: 'Still', orbit: 'Orbit', poles: 'Over poles', drift: 'Drift', push: 'Push in', flyby: 'Flyby' };
const TIPS: Record<string, string> = { ramp: 'Palette by brightness', posterize: 'Few steps per colour', nearest: 'Closest palette colours', smooth: 'No palette, full colour', bayer4: '4 x 4 dither pattern', bayer8: '8 x 8 dither pattern', land: 'The land holds still, and the sun and stars go by', sky: 'The sky holds still, and the land rolls by', swing: 'There and back, for short loops',
  orbit: 'Circles around the side', poles: 'Circles over the top and underneath', drift: 'Sways gently', push: 'Moves in and back out', flyby: 'Swings past, close by' };

/** Puts a slider's handle and its light where the value is, on whole pixels. */
const sizes = new WeakMap<Element, number>();
function fill(r: HTMLInputElement): void {
  const f = Number(r.style.getPropertyValue('--f')) || 0;
  if (r.classList.contains('fader')) for (const e of [r, r.parentElement!]) e.style.setProperty('--y', `${Math.round((72 * f) / ART) * ART}px`);
  else r.style.setProperty('--x', `${Math.round((((sizes.get(r) ?? 27) - 27) * f) / ART) * ART}px`);
}
const sized = new ResizeObserver((l) => { for (const e of l) { sizes.set(e.target, (e.target as HTMLElement).offsetWidth); fill(e.target as HTMLInputElement); } });

/** For sliders outside the panels. Returns a function that moves the drawn handle to the value. */
export function track(r: HTMLInputElement): () => void { const show = (): void => { r.style.setProperty('--f', String((r.valueAsNumber - Number(r.min)) / (Number(r.max) - Number(r.min)))); fill(r); }; sized.observe(r); show(); return show; }

export function knob(host: KnobHost, sk: string, k: string, flat = false): Widget {
  const p = SCHEMA[sk]!.params[k]!, path = [sk, k], id = `p-${sk}-${k}`, get = (): Value => host.recipe().values[sk]![k]!, commit = (): void => host.commit();
  if (p.kind === 'range') {
    const fader = !flat && FADERS.has(`${sk}.${k}`);
    const range = h('input', { type: 'range', id, min: p.min, max: p.max, step: p.step, class: fader ? 'fader' : 'rail', 'data-tip': `${p.label}. Double-click to reset`,
      change: commit, input: () => host.set(path, range.valueAsNumber), dblclick: () => { host.set(path, p.def); commit(); } });
    range.addEventListener('wheel', (e) => {
      if (!fader) return;
      e.preventDefault();
      const n = Math.min(p.max, Math.max(p.min, (get() as number) + ((e.deltaY || e.deltaX) < 0 ? 1 : -1) * Math.max(p.step, (p.max - p.min) / 100)));
      host.set(path, Number(n.toFixed(3))); commit();
    }, { passive: false });
    const num = skin(h('input', { type: 'number', class: 'num', min: p.min, max: p.max, step: 'any', 'aria-label': `${p.label}, exact value`, change: () => {
      if (Number.isFinite(num.valueAsNumber)) {
        const v = Math.min(p.max, Math.max(p.min, num.valueAsNumber));
        host.set(path, p.step >= 1 ? Math.round(v) : v); commit();
      }
      num.value = String(get());
    } }), 'screen');
    const label = h('label', { for: id }, p.label);
    sized.observe(range);
    return {
      el: fader ? h('div', { class: 'knob upright' }, h('div', { class: 'slot' }, range), label, num) : h('div', { class: 'knob' }, label, num, range),
      refresh: () => {
        const v = get() as number;
        range.value = String(v); range.style.setProperty('--f', String((v - p.min) / (p.max - p.min))); fill(range);
        if (document.activeElement !== num) num.value = String(Number(v.toFixed(3)));
      },
    };
  }
  if (p.kind === 'color') {
    const input = h('input', { type: 'color', id, change: commit, input: () => host.set(path, input.value.toUpperCase()) }), cap = h('span', { class: 'cap' }, input);
    const text = p.label.replace(/ colour$/i, '').replace('Ocean / deep', 'Deep').replace(/^Colour$/, sk === 'atmosphere' ? 'Air' : sk === 'clouds' ? 'Clouds' : 'Colour');
    return { el: h('label', { class: 'colour', 'data-tip': `${text}: click to change the colour` }, cap, text), refresh: () => { input.value = (get() as string).toLowerCase(); cap.style.setProperty('--c', get() as string); } };
  }
  if (p.kind === 'select') {
    const c = choice(p.label, p.options.map((o) => [o, WORDS[o] ?? o, TIPS[o]] as const), (v) => { host.set(path, v); commit(); });
    c.el.id = id;
    return { wide: true, el: h('div', { class: 'knob pick' }, h('span', { class: 'label' }, p.label), c.el), refresh: () => c.show(get() as string) };
  }
  // Palette
  const box = h('div', { class: 'palette', id, role: 'group', 'aria-label': p.label });
  let shown = -1;
  return {
    wide: true, el: h('div', { class: 'knob pick' }, h('span', { class: 'label' }, `${p.label}, dark to light`), box),
    refresh: () => {
      const list = get() as string[];
      if (shown !== list.length) {
        shown = list.length;
        box.replaceChildren(
          ...list.map((_, i) => h('label', { class: 'colour' }, h('span', { class: 'cap' }, h('input', { type: 'color', 'aria-label': `Colour ${i + 1}`, change: commit, input: (e) => {
            const next = [...(get() as string[])]; next[i] = (e.target as HTMLInputElement).value.toUpperCase(); host.set(path, next);
          } })))),
          group('keys pair',
            Object.assign(key('Remove', () => { host.set(path, (get() as string[]).slice(0, -1)); commit(); }, { label: 'Remove the last colour' }), { disabled: list.length <= 2 }),
            Object.assign(key('Add', () => { const l = get() as string[]; host.set(path, [...l, l.at(-1)!]); commit(); }, { label: 'Add a colour' }), { disabled: list.length >= 16 })));
      }
      list.forEach((v, i) => { const cap = box.children[i]!.firstElementChild as HTMLElement; cap.style.setProperty('--c', v); (cap.firstElementChild as HTMLInputElement).value = v.toLowerCase(); });
    },
  };
}

const lastOn = new Map<string, number>();
/** A rocker for a whole layer. Switching it back on restores the last value. */
export function layerSwitch(host: KnobHost, sk: string): Widget {
  const [k, label, on] = SWITCHES[sk]!, get = (): number => host.recipe().values[sk]![k] as number;
  const b = h('button', { type: 'button', role: 'switch', class: 'rocker', id: `sw-${sk}`, 'aria-label': label, 'data-tip': `${label} on or off`, click: () => {
    const v = get();
    if (v > 0) lastOn.set(sk, v);
    host.set([sk, k], v > 0 ? 0 : (lastOn.get(sk) ?? on)); host.commit();
  } });
  return { el: h('div', { class: 'switch' }, b, h('span', {}, label)), refresh: () => b.setAttribute('aria-checked', String(get() > 0)) };
}

/** Drag the light around a ball. Azimuth and elevation in one move. */
export function lightPad(host: KnobHost): Widget {
  const N = 60, c = h('canvas', { width: N, height: N }), g = c.getContext('2d')!, rad = Math.PI / 180;
  const get = (k: string): number => host.recipe().values.light![k] as number;
  const pad = skin(h('div', { class: 'pad', tabindex: 0, role: 'group', 'aria-label': 'Light direction. Arrow keys turn and lift it.', 'data-tip': 'Drag the light. Double-click puts it behind' }, c), 'graph');
  const put = (az: number, el: number): void => { host.set(['light', 'azimuth'], Math.round(az)); host.set(['light', 'elevation'], Math.round(Math.max(-90, Math.min(90, el)))); };
  let held = false;
  // The pad shows the lit side as seen from the camera; a light behind the ball sits past the rim
  const at = (e: PointerEvent): void => {
    const b = pad.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 - 1, y = 1 - ((e.clientY - b.top) / b.height) * 2, d = Math.hypot(x, y);
    const R = 0.62, a = d <= R ? Math.asin(d / R) : Math.PI / 2 + Math.min(1, (d - R) / (1 - R)) * (Math.PI / 2), s = Math.sin(a) / (d || 1);
    const X = x * s, Y = y * s, Z = Math.cos(a);
    put(Math.atan2(X, Z) / rad, Math.asin(Math.max(-1, Math.min(1, Y))) / rad);
  };
  pad.addEventListener('pointerdown', (e) => { held = true; pad.setPointerCapture(e.pointerId); at(e); });
  pad.addEventListener('pointermove', (e) => { if (held) at(e); });
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => { if (held) { held = false; host.commit(); } });
  pad.addEventListener('dblclick', () => { put(180, 0); host.commit(); });
  pad.addEventListener('keydown', (e) => {
    const d = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] } as Record<string, [number, number]>)[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    put(((get('azimuth') + d[0] + 540) % 360) - 180, get('elevation') + d[1]); host.commit();
  });
  return { el: pad, refresh: () => {
    const az = get('azimuth') * rad, el = get('elevation') * rad, lx = Math.sin(az) * Math.cos(el), ly = Math.sin(el), lz = Math.cos(az) * Math.cos(el), r = N * 0.31, m = N / 2;
    g.clearRect(0, 0, N, N);
    const dot = (x: number, y: number, w: number, hh: number, col: string): void => { g.fillStyle = col; g.fillRect(x, y, w, hh); };
    for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) {
      const q = (i * i + j * j) / r / r;
      if (q > 1) continue;
      const l = (i / r) * lx - (j / r) * ly + Math.sqrt(1 - q) * lz, mix = ((i + j) & 1) === 1;
      dot(m + i, m + j, 1, 1, l > 0.75 ? RAMP[10] : l > 0.5 || (l > 0.42 && mix) ? RAMP[8] : l > 0.2 || (l > 0.12 && mix) ? RAMP[6] : l > 0 ? RAMP[4] : RAMP[3]);
    }
    const a = Math.acos(Math.max(-1, Math.min(1, lz))), R = 0.62, d = lz >= 0 ? Math.sin(a) * R : R + ((a - Math.PI / 2) / (Math.PI / 2)) * (0.92 - R), s = Math.hypot(lx, ly) || 1;
    const X = Math.round(m + (lx / s) * d * m), Y = Math.round(m - (ly / s) * d * m);
    for (let t = 0; t < 1; t += 0.05) dot(Math.round(m + (X - m) * t), Math.round(m + (Y - m) * t), 1, 1, '#c4601a');
    dot(X - 2, Y - 2, 5, 5, '#b84a22'); dot(X - 2, Y - 2, 5, 4, lz >= 0 ? '#ff8a2e' : '#c4601a'); dot(X - 2, Y - 2, 4, 1, '#ffd696');
  } };
}
