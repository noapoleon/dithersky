// The metal slider, for photo mode and the music. Everything on the tablet's screen is in crt.ts.
import { SCHEMA, type Recipe, type Value } from './schema.ts';
import { h } from './dom.ts';
import { ART, skin } from './metal.ts';

export interface KnobHost { recipe(): Recipe; set(path: string[], value: Value): void; commit(): void }
export interface Widget { el: HTMLElement; refresh(): void; wide?: boolean }

export const WORDS: Record<string, string> = { ramp: 'Ramp', posterize: 'Steps', nearest: 'Nearest', smooth: 'Smooth', none: 'None', checker: 'Checker', bayer4: 'Fine', bayer8: 'Finer', noise: 'Noise',
  rocky: 'Rocky', gas: 'Gas', star: 'Star', continuous: 'Continuous', swing: 'Swing', land: 'The land', sky: 'The sky',
  still: 'Still', orbit: 'Orbit', poles: 'Over poles', drift: 'Drift', push: 'Push in', flyby: 'Flyby' };
export const TIPS: Record<string, string> = { ramp: 'Palette by brightness', posterize: 'Few steps per colour', nearest: 'Closest palette colours', smooth: 'No palette, full colour', bayer4: '4 x 4 dither pattern', bayer8: '8 x 8 dither pattern', land: 'The land holds still, and the sun and stars go by', sky: 'The sky holds still, and the land rolls by', swing: 'There and back, for short loops',
  orbit: 'Circles around the side', poles: 'Circles over the top and underneath', drift: 'Sways gently', push: 'Moves in and back out', flyby: 'Swings past, close by' };

/** Puts a slider's handle and its light where the value is, on whole pixels. */
const sizes = new WeakMap<Element, number>();
function fill(r: HTMLInputElement): void {
  const f = Number(r.style.getPropertyValue('--f')) || 0;
  r.style.setProperty('--x', `${Math.round((((sizes.get(r) ?? 27) - 27) * f) / ART) * ART}px`);
}
const sized = new ResizeObserver((l) => { for (const e of l) { sizes.set(e.target, (e.target as HTMLElement).offsetWidth); fill(e.target as HTMLInputElement); } });

/** For sliders outside the panels. Returns a function that moves the drawn handle to the value. */
export function track(r: HTMLInputElement): () => void { const show = (): void => { r.style.setProperty('--f', String((r.valueAsNumber - Number(r.min)) / (Number(r.max) - Number(r.min)))); fill(r); }; sized.observe(r); show(); return show; }

export function knob(host: KnobHost, sk: string, k: string): Widget {
  const p = SCHEMA[sk]!.params[k]!, path = [sk, k], id = `p-${sk}-${k}`, get = (): number => host.recipe().values[sk]![k] as number, commit = (): void => host.commit();
  if (p.kind !== 'range') throw new Error(`${id} is not a slider`);
  const range = h('input', { type: 'range', id, min: p.min, max: p.max, step: p.step, class: 'rail', 'data-tip': `${p.label}. Double-click to reset`,
    change: commit, input: () => host.set(path, range.valueAsNumber), dblclick: () => { host.set(path, p.def); commit(); } });
  const num = skin(h('input', { type: 'number', class: 'num', min: p.min, max: p.max, step: 'any', 'aria-label': `${p.label}, exact value`, change: () => {
    if (Number.isFinite(num.valueAsNumber)) { const v = Math.min(p.max, Math.max(p.min, num.valueAsNumber)); host.set(path, p.step >= 1 ? Math.round(v) : v); commit(); }
    num.value = String(get());
  } }), 'screen');
  sized.observe(range);
  return { el: h('div', { class: 'knob' }, h('label', { for: id }, p.label), num, range), refresh: () => {
    const v = get();
    range.value = String(v); range.style.setProperty('--f', String((v - p.min) / (p.max - p.min))); fill(range);
    if (document.activeElement !== num) num.value = String(Number(v.toFixed(3)));
  } };
}
