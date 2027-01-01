// Demo: the interface as light on the window. No metal: everything that does something is moved here from the console, not made again.
import './light.css';
import { h } from './dom.ts';
import { ART, icon, snugTimeline } from './metal.ts';
import { SCHEMA, type Scale, type Value } from './schema.ts';
import type { Facts } from './facts.ts';
import type { KnobHost } from './controls-ui.ts';

export interface LightParts {
  deck: HTMLElement; main: HTMLElement; host: KnobHost; narrow: MediaQueryList; open(): boolean;
  dialKeys: HTMLButtonElement[]; dialRange: HTMLInputElement; scaleMenu: HTMLElement; glyphs: Record<Scale, string>;
  readout: HTMLElement; play: HTMLElement; timeline: HTMLElement; photoKey: HTMLElement;
}
const PITCH = 42, TICK = 12;
const $ = (s: string): HTMLElement => document.querySelector<HTMLElement>(s)!;
const art = (n: number): number => Math.floor(n / ART) * ART;

/** A shade that thins out in dither, so light stays readable on a bright sky. It starts at the edge of the window. */
function shade(tall: number, up: boolean): string {
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], c = h('canvas', { width: 4, height: tall }), g = c.getContext('2d')!;
  g.fillStyle = `rgba(7, 5, 7, ${up ? .82 : .7})`;
  for (let y = 0; y < tall; y++) for (let x = 0; x < 4; x++) { const far = (up ? tall - 1 - y : y) / tall, k = far < 0.7 ? 1 : (1 - far) / 0.3; if ((B[(y & 3) * 4 + x]! + 0.5) / 16 < k) g.fillRect(x, y, 1, 1); }
  return `url(${c.toDataURL()})`;
}

/** A scale at the side of the window. Dragging it turns one setting of the camera. */
class Ruler {
  el: HTMLElement;
  private range = h('input', { type: 'range' });
  private word = h('div', { class: 'mark' });
  private path: [string, string] = ['', ''];
  private name = '';
  private host: KnobHost;
  constructor(side: 'left' | 'right', host: KnobHost) {
    this.host = host; this.el = h('div', { class: `ruler ${side}` }, h('i', { class: 'ticks' }), this.word, this.range);
    this.range.addEventListener('input', () => host.set(this.path, this.range.valueAsNumber));
    this.range.addEventListener('change', () => host.commit());
    this.range.addEventListener('dblclick', () => { host.set(this.path, this.spec().def as Value); host.commit(); });
  }
  private spec(): { min: number; max: number; step: number; def: unknown } { return SCHEMA[this.path[0]]!.params[this.path[1]]! as unknown as { min: number; max: number; step: number; def: unknown }; }
  show(path: [string, string], name: string, unit: string): void {
    if (path.join() !== this.path.join()) {
      this.path = path; this.name = name; const p = this.spec();
      this.range.min = String(p.min); this.range.max = String(p.max); this.range.step = String(p.step);
      this.range.setAttribute('aria-label', name); this.range.dataset.tip = `${name}. Drag, or double-click to reset`;
    }
    const p = this.spec(), v = this.host.recipe().values[path[0]]![path[1]] as number;
    this.range.value = String(v); this.el.style.setProperty('--v', String((p.max - v) / (p.max - p.min)));
    this.word.replaceChildren(h('span', {}, this.name), h('b', {}, `${Number(v.toFixed(2))}${unit}`));
  }
}

export class Light {
  private q: LightParts;
  private facts = h('div', { class: 'facts' });
  private tag = h('div', { class: 'typename', 'aria-hidden': 'true' });
  private left: Ruler;
  private right: Ruler;
  private time: HTMLElement;
  private dock: HTMLElement;

  constructor(q: LightParts) {
    this.q = q;
    q.deck.style.setProperty('--shade-top', shade(46, false)); q.deck.style.setProperty('--shade-bottom', shade(52, true));
    this.left = new Ruler('left', q.host); this.right = new Ruler('right', q.host);
    q.dialKeys.forEach((b, i) => { const name = b.textContent!; b.dataset.name = name; b.setAttribute('aria-label', name); b.dataset.tip = name; b.replaceChildren(icon(q.glyphs[b.dataset.scale as Scale], true)); b.className = 'type'; b.style.left = `${i * PITCH}px`; });
    const key = (id: string): HTMLElement => $(`#open-${id}`), keys = (cls: string, ...list: HTMLElement[]): HTMLElement => h('div', { class: `keys3 ${cls}` }, ...list);
    q.photoKey.querySelector('span')!.textContent = 'Photo';
    this.time = h('div', { class: 'time' }, q.play, q.timeline, $('#undo'), $('#redo'));
    this.dock = h('div', { class: 'dock' }, keys('make', key('home'), key('presets'), key('random')), this.time, keys('send', q.photoKey, key('card'), key('share'), key('help')));
    const types = h('div', { class: 'kindbar' }, h('div', { class: 'types' }, ...q.dialKeys, q.dialRange, this.tag), q.scaleMenu);
    for (const s of ['#controls', '#info', '#plate', '#rails']) $(s).remove();
    q.deck.append(h('div', { class: 'corners', 'aria-hidden': 'true' }), q.readout, types, this.facts, this.left.el, this.right.el, this.dock);
    for (const r of document.querySelectorAll('#photo .rail, #sign .rail')) r.classList.replace('rail', 'meter');
  }

  place(): void {
    const { deck, main, narrow } = this.q, W = innerWidth, H = innerHeight, small = narrow.matches, low = small && H < 560;
    for (const [c, on] of Object.entries({ small, short: low, open: this.q.open() })) deck.classList.toggle(c, on);
    const room = this.time.clientWidth - [...this.time.children].reduce((n, e) => n + (e === this.q.timeline ? 9 : (e as HTMLElement).offsetWidth + 9), -9);
    if (this.time.clientWidth) this.q.timeline.style.width = `${snugTimeline(art(Math.max(60, room)))}px`;
    // The pane comes up from the middle, above the timeline. In a small window it takes the full width
    const foot = art(this.dock.offsetTop - (small ? 6 : 18)), w = small ? Math.min(720, W - 12) : Math.max(Math.min(816, W - 636), Math.min(720, W - 36));
    const tall = art(low ? foot - 6 : small ? Math.min(foot - 105, H * 0.52) : Math.min(384, H * 0.5));
    Object.assign(main.style, { width: `${art(w)}px`, height: `${tall}px`, left: `${art((W - w) / 2)}px`, top: `${foot - tall}px` });
    deck.classList.toggle('full', this.q.open() && (W - w) / 2 < 240);
    // The rulers fill the height between the music and the facts
    const from = 306, n = Math.min(30, Math.floor((H - 255 - from) / TICK / 5) * 5), long = n * TICK + 3;
    deck.classList.toggle('flat', small || n < 15);
    for (const r of [this.left.el, this.right.el]) { r.style.height = `${long}px`; r.style.top = `${art(from + (H - 255 - from - long) / 2)}px`; }
  }

  /** Called on every change of the recipe. */
  refresh(f: Facts): void {
    const ground = this.q.host.recipe().scale === 'ground', i = this.q.dialRange.valueAsNumber;
    this.facts.replaceChildren(...f.rows.slice(0, 4).map(([a, b]) => h('div', {}, `${a} `, h('b', {}, b))));
    this.left.show(ground ? ['ground', 'look'] : ['camera', 'pitch'], 'Tilt', '°');
    this.right.show(ground ? ['ground', 'altitude'] : ['camera', 'distance'], ground ? 'Altitude' : 'Distance', '');
    this.tag.textContent = this.q.dialKeys[i]!.dataset.name!; this.tag.style.left = `${i * PITCH + PITCH / 2}px`;
    this.tag.parentElement!.style.setProperty('--n', String(i));
  }
}
