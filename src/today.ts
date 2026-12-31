// The planet of the day: a little sign at the top right, which lets down a picture and the facts.
import { group, h, key } from './dom.ts';
import { icon, skin, unskin } from './metal.ts';
import { rods } from './sign.ts';
import { daily, dayOf, longDay } from './daily.ts';
import { facts } from './facts.ts';
import { glow } from './glow.ts';
import type { Recipe } from './schema.ts';

export interface TodayHost {
  /** A small picture of a recipe. Null while something is being saved. */
  thumb(recipe: Recipe, size: number): HTMLCanvasElement | null;
  load(text: string): void;
  copyDay(day: string): void;
  card(): void;
  /** Makes room before the sign opens. */
  opening(): void;
}

export class Today {
  private el: HTMLElement;
  private host: TodayHost;
  private unit = h('div', { id: 'day', hidden: true });
  private toggle: HTMLButtonElement;
  private day = dayOf();

  constructor(root: HTMLElement, host: TodayHost) {
    this.el = root; this.host = host;
    this.toggle = key('Today', () => this.open(this.unit.hidden === true), { id: 'open-today', skin: 'flat', class: 'signkey', pressed: false, tip: 'One planet a day, the same for everyone' });
    this.toggle.prepend(icon('today', true));
    root.append(rods(), skin(h('div', { class: 'plate' }, group('set', this.toggle)), 'sign'), this.unit);
  }
  open(on: boolean): void {
    if (on) { this.host.opening(); this.day = dayOf(); this.build(); }
    this.unit.hidden = !on; this.el.classList.toggle('open', on); this.toggle.setAttribute('aria-pressed', String(on)); glow(this.el);
  }
  /** Lifts the sign out of the picture, or lets it down again. */
  away(on: boolean): void { if (on && !this.unit.hidden) this.open(false); this.el.classList.toggle('away', on); this.el.inert = on; }

  private build(): void {
    const { text, recipe } = daily(this.day), f = facts(recipe), pic = this.host.thumb(recipe, 256);
    if (pic) pic.className = 'pic';
    unskin(this.unit);
    this.unit.replaceChildren(rods(), skin(h('div', { class: 'plate' },
      h('div', { class: 'daily' }, skin(h('span', { class: 'shot' }, pic ?? ''), 'shot'),
        skin(h('div', { class: 'about' }, h('span', { class: 'hint' }, longDay(this.day)), h('b', { class: 'amber', id: 'day-name' }, recipe.name), h('span', {}, f.kind), ...f.rows.slice(0, 3).map(([k, v]) => h('span', { class: 'fact' }, h('i', {}, k), v))), 'screen')),
      h('div', { class: 'row' }, key('Open it', () => { this.host.load(text); this.open(false); }, { skin: 'main', id: 'day-open', tip: 'Load this planet' }), group('set', key('Link', () => this.host.copyDay(this.day), { id: 'day-link', tip: 'Copy a link to this day' }), key('ID card', () => { this.host.load(text); this.open(false); this.host.card(); }, { id: 'day-card', tip: 'Load it, and make its card' })))), 'sign'));
    glow(this.el);
  }
}
