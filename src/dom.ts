import { icon, skin, type Skin } from './metal.ts';

type Attrs = Record<string, string | number | boolean | undefined | ((e: Event) => void)>;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v !== undefined) el.setAttribute(k, String(v));
  }
  el.append(...kids);
  return el;
}

export interface KeyOptions { id?: string; icon?: string; tip?: string; skin?: Skin; class?: string; label?: string; pressed?: boolean; /** What it saves. While that runs, the key shows how far it is, and stops it. */ job?: string }
/** A key. `tip` shows on the console's screen while the pointer is over it. Keys that can be on stay pushed in. */
export function key(text: string, click: () => void, o: KeyOptions = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', id: o.id, class: `k ${o.class ?? ''}`, 'data-tip': o.tip, 'aria-label': o.label ?? (text ? undefined : o.tip), 'aria-pressed': o.pressed === undefined ? undefined : String(o.pressed), click });
  if (o.icon) b.append(icon(o.icon));
  if (text) b.append(h('span', {}, text));
  if (o.job) { b.dataset.job = o.job; b.dataset.label = text; }
  return skin(b, o.skin ?? 'flat');
}
/** Keys that belong together: they touch, and only the outer corners are round. */
export const group = (name: string, ...keys: (Node | string)[]): HTMLElement => h('div', { class: name, 'data-group': '' }, ...keys);
/** A row of keys side by side, where one is chosen. */
export function choice<T extends string>(label: string, options: readonly (readonly [T, string, string?])[], pick: (v: T) => void): { el: HTMLElement; show(v: T | null): void } {
  const keys = options.map(([v, text, tip]) => key(text, () => pick(v), { tip, pressed: false }));
  const el = h('div', { class: 'joined', 'data-group': '', role: 'group', 'aria-label': label }, ...keys);
  return { el, show: (v) => options.forEach(([o], i) => keys[i]!.setAttribute('aria-pressed', String(o === v))) };
}
