// The panels. The console and the camera bar slide in from below. The tablet, which holds the settings, comes up
// from behind the left part of the console and stands on it. It has one size, whatever page it shows.
import { ART, SKIRT, consoleMetal, paintTo, tabletParts, type Box2 } from './metal.ts';
import { glow } from './glow.ts';
import { COCKPIT } from './hull.ts';
import { h } from './dom.ts';

export type PanelId = 'main' | 'deck' | 'photo';
interface Panel { id: PanelId; el: HTMLElement; k: number; to: number }
const SLIDE_MS = 170, ROOM_MS = 170, RISE_MS = 200;
const ease = (k: number): number => k * k * (3 - 2 * k);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const toward = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

export class Cabin {
  private panels = new Map<PanelId, Panel>();
  private rails = document.getElementById('rails') as HTMLCanvasElement;
  private metal = new Map<PanelId, { c: HTMLCanvasElement; sign: string }>();
  private room = 0;
  private running = false;
  private last = 0;
  /** How far the tablet has come up from behind the console, 0 to 1. */
  private up = 0;
  private parts: ({ sign: string } & ReturnType<typeof tabletParts>) | null = null;
  /** Called on every step of a movement, so the view can follow. */
  private moved: () => void;
  /** Where the part starts that the tablet stands on, in CSS pixels from the top. */
  shoulder = (): number => innerHeight;

  constructor(moved: () => void) {
    this.moved = moved;
    const ro = new ResizeObserver(() => this.start());
    for (const id of ['main', 'deck', 'photo'] as PanelId[]) {
      const el = document.getElementById(id)!;
      this.panels.set(id, { id, el, k: 0, to: 0 });
      if (id !== 'main') { const c = h('canvas', { class: 'metal', 'aria-hidden': 'true' }); el.prepend(c); this.metal.set(id, { c, sign: '' }); }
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
    for (const id of ['deck', 'photo'] as const) this.slide(this.panels.get(id)!);
    if (this.tablet(dt)) busy = true;
    this.moved();
    if (busy) requestAnimationFrame((t) => this.step(t));
    else { this.running = false; delete document.body.dataset.moving; for (const p of this.panels.values()) if (p.k > 0 || (p.id === 'main' && this.up)) { snap(p.el); glow(p.el); } }
  }

  private slide(p: Panel): void {
    p.el.style.visibility = p.k > 0 ? 'visible' : 'hidden';
    if (!p.k) return;
    // The parts of the cockpit each leave through their own side of the window
    if (COCKPIT && p.id === 'deck') { p.el.style.setProperty('--in', String(1 - ease(p.k))); return; }
    const w = Math.round(p.el.offsetWidth / ART), hh = Math.round(p.el.offsetHeight / ART), dy = Math.round((1 - ease(p.k)) * hh), m = this.metal.get(p.id)!;
    p.el.style.transform = dy ? `translateY(${dy * ART}px)` : '';
    const o = p.el.getBoundingClientRect(), boxes: Box2[] = [...p.el.querySelectorAll<HTMLElement>('[data-metal]')].map((e) => { const r = e.getBoundingClientRect(); return { kind: e.dataset.metal!, x: Math.round((r.left - o.left) / ART), y: Math.round((r.top - o.top) / ART), w: Math.round(r.width / ART), h: Math.round(r.height / ART) }; }).filter((q) => q.w > 4 && q.h > 4);
    const mode = p.el.dataset.mode ?? '', sign = `${w}x${hh}${mode}${JSON.stringify(boxes)}`;
    if (sign === m.sign || w < 20 || hh < 10) return;
    m.sign = sign;
    paintTo(m.c, consoleMetal(w, hh, mode, boxes));
    m.c.style.width = `${w * ART}px`; m.c.style.height = `${hh * ART}px`;
  }

  /** Draws the tablet where it is at this moment. Returns whether it is still moving. */
  private tablet(dt: number): boolean {
    const el = this.panels.get('main')!.el, c = this.rails, rise = this.is('main') ? 1 : 0, was = this.up;
    this.up = toward(was, rise, dt / RISE_MS);
    el.style.visibility = c.style.visibility = this.up ? 'visible' : 'hidden';
    if (!this.up) return was !== 0;
    if (COCKPIT) { c.style.visibility = 'hidden'; const down = Math.round(((1 - ease(this.up)) * (innerHeight - el.offsetTop)) / ART) * ART; el.style.transform = down ? `translateY(${down}px)` : ''; return this.up !== rise || this.up !== was; }
    const w = Math.round(el.offsetWidth / ART), hh = Math.round(el.offsetHeight / ART), left = Math.round(el.offsetLeft / ART), foot = Math.round((el.offsetTop + el.offsetHeight) / ART), floor = Math.round(this.shoulder() / ART);
    const sink = Math.round((1 - ease(this.up)) * (floor + 9 - foot + hh)), top = foot - hh + sink, sign = `${w}x${hh}`;
    if (this.parts?.sign !== sign) this.parts = { sign, ...tabletParts(w, hh) };
    const { frame, collar } = this.parts, x0 = 3, cw = w + 2 * x0, ch = Math.ceil(innerHeight / ART);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = `${cw * ART}px`; c.style.height = `${ch * ART}px`; }
    c.style.left = `${(left - x0) * ART}px`;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, cw, ch);
    g.drawImage(frame, x0, top);
    if (hh > 84) { const y = top + ((hh - SKIRT) >> 1) - 9; g.drawImage(collar, x0 - 1, y); g.save(); g.translate(x0 + w + 1, 0); g.scale(-1, 1); g.drawImage(collar, 0, y); g.restore(); }
    el.style.transform = sink ? `translateY(${sink * ART}px)` : '';
    return this.up !== rise || this.up !== was;
  }
}

/** Moves metal onto the art pixels of its panel, and letters onto their own grid of two, so no dot is cut in half. */
export function snap(root: HTMLElement): void {
  const moved = new WeakMap<Element, [number, number]>(), o = root.getBoundingClientRect();
  for (const [fine, q] of [[ART, 'button[data-skin], input[data-skin], .rail, .meter, .cap, .pad, .shot, .choice > *, .c'], [2, 'button[data-skin] > *, .t, .label, .knob > label, .c > span, .toggle2 > span, .presets button > span:last-child, h2']] as const) {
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
/** Gives the keys in a row whole numbers of art pixels, so they share their sockets evenly and fill their box to the edge. */
export function fitRows(root: HTMLElement): void {
  for (const row of root.querySelectorAll<HTMLElement>('.row.fit, .joined, .set, .pair')) {
    const kids = ([...row.children] as HTMLElement[]).filter((e) => !e.classList.contains('bloom'));
    for (const e of kids) { e.style.flex = ''; e.style.width = ''; }
    const x = row.getBoundingClientRect().left, seen = kids.map((e) => [e, e.getBoundingClientRect()] as const).filter(([, r]) => r.width), on = (v: number): number => Math.round((v - x) / ART) * ART;
    const W = seen.map(([, r]) => on(r.right) - on(r.left));
    seen.forEach(([e], i) => { e.style.flex = 'none'; e.style.width = `${W[i]}px`; });
  }
  // Away from the wide window the keys share the whole width, in one row or two
  const w = root.querySelector<HTMLElement>('#deck .well, #keypad'); if (!w || root.id !== 'deck') return;
  const n = root.classList.contains('stack') || root.classList.contains('low') ? (root.classList.contains('one') ? 7 : 4) : 0, all = Math.round((w.offsetWidth - 12) / ART);
  w.style.gridTemplateColumns = n ? Array.from({ length: n }, (_, i) => `${(Math.round((all * (i + 1)) / n) - Math.round((all * i) / n)) * ART}px`).join(' ') : '';
}
