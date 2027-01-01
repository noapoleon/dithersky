// Widgets for the tablet's screen. Everything on it is flat light on black glass: no metal, no bevels.
// They are real form controls, so keyboards and screen readers work. See `.crt` in style.css.
import { SCHEMA, type Value } from './schema.ts';
import { SWITCHES } from './layout.ts';
import { h, type KeyOptions } from './dom.ts';
import { icon } from './metal.ts';
import { TIPS, WORDS, type KnobHost, type Widget } from './controls-ui.ts';

/** One block of a bar and the gap after it, in CSS pixels. */
const CELL = 9;
/** A word you can touch. `skin: 'main'` makes it a lit block, and the others have an outline. */
export function key(text: string, click: () => void, o: KeyOptions = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', id: o.id, class: `c ${o.skin === 'main' ? 'lead ' : ''}${o.class ?? ''}`, 'data-tip': o.tip, 'aria-label': o.label ?? (text ? undefined : o.tip), 'aria-pressed': o.pressed === undefined ? undefined : String(o.pressed), click });
  if (o.icon) b.append(icon(o.icon));
  if (text) b.append(h('span', {}, text));
  if (o.job) { b.dataset.job = o.job; b.dataset.label = text; }
  return b;
}
export const group = (name: string, ...keys: (Node | string)[]): HTMLElement => h('div', { class: name }, ...keys);
/** Words side by side, where the chosen one is a lit block. */
export function choice<T extends string>(label: string, options: readonly (readonly [T, string, string?])[], pick: (v: T) => void): { el: HTMLElement; show(v: T | null): void } {
  const keys = options.map(([v, text, tip]) => key(text, () => pick(v), { tip, pressed: false, class: 'word' }));
  return { el: h('div', { class: 'choice', role: 'group', 'aria-label': label }, ...keys), show: (v) => options.forEach(([o], i) => keys[i]!.setAttribute('aria-pressed', String(o === v))) };
}

/** Lights the blocks of a bar up to its value. The last one is brighter: it is the handle. */
const sizes = new WeakMap<Element, number>();
function fill(r: HTMLInputElement): void {
  const n = Math.max(1, Math.floor(((sizes.get(r) ?? CELL) + 3) / CELL));
  r.style.setProperty('--x', `${Math.round((Number(r.style.getPropertyValue('--f')) || 0) * (n - 1)) * CELL}px`);
}
const sized = new ResizeObserver((l) => { for (const e of l) { sizes.set(e.target, (e.target as HTMLElement).offsetWidth); fill(e.target as HTMLInputElement); } });

export function knob(host: KnobHost, sk: string, k: string): Widget {
  const p = SCHEMA[sk]!.params[k]!, path = [sk, k], id = `p-${sk}-${k}`, get = (): Value => host.recipe().values[sk]![k]!, commit = (): void => host.commit();
  if (p.kind === 'range') {
    const range = h('input', { type: 'range', id, min: p.min, max: p.max, step: p.step, class: 'meter', 'data-tip': `${p.label}. Double-click to reset`,
      change: commit, input: () => host.set(path, range.valueAsNumber), dblclick: () => { host.set(path, p.def); commit(); } });
    const num = h('input', { type: 'number', class: 'num', min: p.min, max: p.max, step: 'any', 'aria-label': `${p.label}, exact value`, change: () => {
      if (Number.isFinite(num.valueAsNumber)) {
        const v = Math.min(p.max, Math.max(p.min, num.valueAsNumber));
        host.set(path, p.step >= 1 ? Math.round(v) : v); commit();
      }
      num.value = String(get());
    } });
    sized.observe(range);
    return {
      el: h('div', { class: 'knob' }, h('label', { for: id }, p.label), range, num),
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
    return { el: h('label', { class: 'colour', 'data-tip': `${text}: click to change the colour` }, cap, h('span', {}, text)), refresh: () => { input.value = (get() as string).toLowerCase(); cap.style.setProperty('--c', get() as string); } };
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
    wide: true, el: h('div', { class: 'block' }, h('span', { class: 'label' }, `${p.label}, dark to light`), box),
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
/** Turns a whole layer on or off. Switching it back on restores the last value. */
export function layerSwitch(host: KnobHost, sk: string): Widget {
  const [k, label, on] = SWITCHES[sk]!, get = (): number => host.recipe().values[sk]![k] as number;
  const b = h('button', { type: 'button', role: 'switch', class: 'toggle2', id: `sw-${sk}`, 'aria-label': label, 'data-tip': `${label} on or off`, click: () => {
    const v = get();
    if (v > 0) lastOn.set(sk, v);
    host.set([sk, k], v > 0 ? 0 : (lastOn.get(sk) ?? on)); host.commit();
  } }, h('span', {}, 'On'), h('span', {}, 'Off'));
  return { el: h('div', { class: 'knob pick' }, h('span', { class: 'label' }, label), b), refresh: () => b.setAttribute('aria-checked', String(get() > 0)) };
}

/** Drag the light around a ball. Azimuth and elevation in one move. */
export function lightPad(host: KnobHost): Widget {
  const N = 50, c = h('canvas', { width: N, height: N }), g = c.getContext('2d')!, rad = Math.PI / 180;
  const get = (k: string): number => host.recipe().values.light![k] as number;
  const pad = h('div', { class: 'pad', tabindex: 0, role: 'group', 'aria-label': 'Light direction. Arrow keys turn and lift it.', 'data-tip': 'Drag the light. Double-click puts it behind' }, c);
  const put = (az: number, el: number): void => { host.set(['light', 'azimuth'], Math.round(az)); host.set(['light', 'elevation'], Math.round(Math.max(-90, Math.min(90, el)))); };
  let held = false;
  // The pad shows the lit side as seen from the camera; a light behind the ball sits past the rim
  const at = (e: PointerEvent): void => {
    const b = c.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 - 1, y = 1 - ((e.clientY - b.top) / b.height) * 2, d = Math.hypot(x, y);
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
    for (let i = 5; i < N; i += 5) for (let j = 5; j < N; j += 5) dot(i, j, 1, 1, '#2f3135');
    for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) {
      const q = (i * i + j * j) / r / r;
      if (q > 1) continue;
      const l = (i / r) * lx - (j / r) * ly + Math.sqrt(1 - q) * lz, mix = ((i + j) & 1) === 1;
      dot(m + i, m + j, 1, 1, l > 0.75 ? '#ffb66b' : l > 0.5 || (l > 0.42 && mix) ? '#ff8a2e' : l > 0.2 || (l > 0.12 && mix) ? '#a3541d' : l > 0 ? '#5a3216' : '#2a1a10');
    }
    const a = Math.acos(Math.max(-1, Math.min(1, lz))), R = 0.62, d = lz >= 0 ? Math.sin(a) * R : R + ((a - Math.PI / 2) / (Math.PI / 2)) * (0.92 - R), s = Math.hypot(lx, ly) || 1;
    const X = Math.round(m + (lx / s) * d * m), Y = Math.round(m - (ly / s) * d * m);
    dot(X - 3, Y - 3, 7, 7, '#0b0c0f'); dot(X - 2, Y - 2, 5, 5, lz >= 0 ? '#faf7f0' : '#ff8a2e'); if (lz < 0) dot(X - 1, Y - 1, 3, 3, '#0b0c0f');
  } };
}
