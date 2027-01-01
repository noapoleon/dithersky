// The panels. The keys and the camera bar fade in and out. The pane with the settings opens from a line in its middle,
// and has one size, whatever page it shows.
import { ART } from './icons.ts';

export type PanelId = 'main' | 'deck' | 'photo';
interface Panel { id: PanelId; el: HTMLElement; k: number; to: number }
const SLIDE_MS = 170, ROOM_MS = 170, RISE_MS = 200;
const ease = (k: number): number => k * k * (3 - 2 * k);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const toward = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

export class Cabin {
  private panels = new Map<PanelId, Panel>();
  private room = 0;
  private running = false;
  private last = 0;
  /** How far the pane is open, 0 to 1. */
  private up = 0;
  /** Called on every step of a movement, so the view can follow. */
  private moved: () => void;

  constructor(moved: () => void) {
    this.moved = moved;
    const ro = new ResizeObserver(() => this.start());
    for (const id of ['main', 'deck', 'photo'] as PanelId[]) {
      const el = document.getElementById(id)!;
      this.panels.set(id, { id, el, k: 0, to: 0 });
      ro.observe(el);
    }
    addEventListener('resize', () => this.start());
  }

  is(id: PanelId): boolean { return this.panels.get(id)!.to === 1; }
  /** How far out a panel is, 0 to 1. */
  out(id: PanelId): number { return ease(this.panels.get(id)!.k); }
  /** How far the view has stepped aside for a page. It holds still while one page replaces another. */
  aside(): number { return ease(this.room); }

  set(id: PanelId, open: boolean, instant = false): void {
    const p = this.panels.get(id)!;
    p.to = open ? 1 : 0;
    if (instant || still.matches) p.k = p.to;
    p.el.toggleAttribute('data-open', open);
    p.el.inert = !open; // out of reach for the keyboard as soon as it leaves
    this.start();
  }
  /** Call when something in a panel has moved or changed size. */
  start(): void { if (!this.running) { this.running = true; this.last = 0; document.body.dataset.moving = ''; requestAnimationFrame((t) => this.step(t)); } }

  private step(now: number): void {
    const dt = still.matches ? 1000 : this.last ? Math.min(50, now - this.last) : 16;
    this.last = now;
    let busy = false;
    for (const p of this.panels.values()) if (p.k !== p.to) { p.k = toward(p.k, p.to, dt / SLIDE_MS); busy = true; }
    const to = this.is('main') ? 1 : 0;
    if (this.room !== to) { this.room = toward(this.room, to, dt / ROOM_MS); busy = true; }
    for (const id of ['deck', 'photo'] as const) this.fade(this.panels.get(id)!);
    if (this.pane(dt)) busy = true;
    this.moved();
    if (busy) requestAnimationFrame((t) => this.step(t));
    else { this.running = false; delete document.body.dataset.moving; for (const p of this.panels.values()) if (p.k > 0 || (p.id === 'main' && this.up)) snap(p.el); }
  }

  private fade(p: Panel): void {
    p.el.style.visibility = p.k > 0 ? 'visible' : 'hidden';
    if (p.k) p.el.style.opacity = p.k < 1 ? String(Math.ceil(ease(p.k) * 4) / 5) : '';
  }

  /** Opens or closes the pane a little further. Returns whether it is still moving. */
  private pane(dt: number): boolean {
    const el = this.panels.get('main')!.el, rise = this.is('main') ? 1 : 0, was = this.up;
    this.up = toward(was, rise, dt / RISE_MS);
    el.style.visibility = this.up ? 'visible' : 'hidden';
    if (!this.up) return was !== 0;
    const cut = Math.round(((1 - ease(this.up)) * el.offsetHeight) / 2 / ART) * ART;
    el.style.clipPath = cut ? `inset(${Math.min(cut, el.offsetHeight / 2 - 3)}px 0)` : '';
    return this.up !== rise || this.up !== was;
  }
}

/** Moves everything drawn onto the art pixels of its panel, and letters onto their own grid of two, so no dot is cut in half. */
export function snap(root: HTMLElement): void {
  const moved = new WeakMap<Element, [number, number]>(), o = root.getBoundingClientRect();
  for (const [fine, q] of [[ART, '.meter, .cap, .pad, .shot, .choice > *, .c'], [2, '.t, .label, .knob > label, .c > span, .toggle2 > span, .presets button > span:last-child, h2']] as const) {
    const L = [...root.querySelectorAll<HTMLElement>(q)], from = fine === ART ? [o.left, o.top] as const : [0, 0] as const;
    const was = L.map((e) => (e.style.translate || '0px 0px').split(' ').map((v) => parseFloat(v)) as [number, number?]), at = L.map((e) => e.getBoundingClientRect());
    L.forEach((e, i) => {
      if (!at[i]!.width || moved.has(e)) return;
      const f = ([at[i]!.left, at[i]!.top] as const).map((v, k) => { const p = v - (was[i]![k] ?? 0) - from[k]!; return Math.round((Math.round(p / fine) * fine - p) * 100) / 100; }) as [number, number];
      moved.set(e, f);
      const next = f[0] || f[1] ? `${f[0]}px ${f[1]}px` : '';
      if (e.style.translate !== next) e.style.translate = next;
    });
  }
}
/** Gives the keys in a row whole numbers of art pixels, so they fill their box to the edge. */
export function fitRows(root: HTMLElement): void {
  for (const row of root.querySelectorAll<HTMLElement>('.row.fit, .joined, .set, .pair')) {
    const kids = ([...row.children] as HTMLElement[]);
    for (const e of kids) { e.style.flex = ''; e.style.width = ''; }
    const x = row.getBoundingClientRect().left, seen = kids.map((e) => [e, e.getBoundingClientRect()] as const).filter(([, r]) => r.width), on = (v: number): number => Math.round((v - x) / ART) * ART;
    const W = seen.map(([, r]) => on(r.right) - on(r.left));
    seen.forEach(([e], i) => { e.style.flex = 'none'; e.style.width = `${W[i]}px`; });
  }
}
