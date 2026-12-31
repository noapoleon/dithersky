// The panels. The console and the camera bar slide in from below. The case, which holds the settings,
// rises out of the console on a lift, and opens at the top.
import { ART, HEAD, caseParts, consoleMetal, liftParts, paintTo, type Box2, type CaseParts, type LiftParts } from './metal.ts';
import { Cable } from './cable.ts';
import { glow } from './glow.ts';
import { h } from './dom.ts';

export type PanelId = 'main' | 'deck' | 'photo';
interface Panel { id: PanelId; el: HTMLElement; k: number; to: number }
const OPEN_MS = 300, CLOSE_MS = 160, SLIDE_MS = 170, ROOM_MS = 170;
const REST = 0.42; // while one panel replaces another, the case only shuts, and stays up
const ease = (k: number): number => k * k * (3 - 2 * k), clamp = (v: number): number => Math.max(0, Math.min(1, v));
const still = matchMedia('(prefers-reduced-motion: reduce)');

export class Cabin {
  private panels = new Map<PanelId, Panel>();
  private rails = document.getElementById('rails') as HTMLCanvasElement;
  private metal = new Map<PanelId, { c: HTMLCanvasElement; sign: string }>();
  private room = 0;
  private running = false;
  private last = 0;
  private whenShut: (() => void) | null = null;
  private full = 0;
  private parts: { sign: string; box: CaseParts; lift: LiftParts; tall: number } | null = null;
  private cables = [new Cable(5, '#5a5a5b', true), new Cable(2, '#363637'), new Cable(1, '#7a7a7b')];
  /** Called on every step of a movement, so the view can follow. */
  private moved: () => void;
  /** Where the lift stands, in CSS pixels from the top. */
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
  /** How far the view has stepped aside for a settings panel. It holds still while one panel replaces another. */
  aside(): number { return ease(this.room); }
  /** Settings are out, or another panel is about to come out. */
  get busy(): boolean { return this.is('main') || !!this.whenShut; }

  set(id: PanelId, open: boolean, instant = false): void {
    const p = this.panels.get(id)!;
    p.to = open ? 1 : 0;
    if (instant || still.matches) p.k = p.to;
    p.el.inert = !open; // out of reach for the keyboard as soon as it leaves
    this.start();
  }
  /** Forgets the panel that was waiting to come out. */
  cancel(): void { this.whenShut = null; }
  /** Shuts the case, then runs `then`. */
  swap(then: () => void): void {
    const p = this.panels.get('main')!;
    if (p.k <= REST || still.matches) { this.whenShut = null; then(); return; }
    this.whenShut = then;
    this.set('main', false);
  }
  /** Call when something in a panel has moved or changed size. */
  start(): void { if (!this.running) { this.running = true; this.last = 0; document.body.dataset.moving = ''; requestAnimationFrame((t) => this.step(t)); } }

  private step(now: number): void {
    const dt = this.last ? Math.min(50, now - this.last) : 16;
    this.last = now;
    let busy = false;
    for (const p of this.panels.values()) {
      const main = p.id === 'main', low = main && this.whenShut ? REST : 0;
      if (p.to > p.k) { p.k = Math.min(1, p.k + dt / (main ? OPEN_MS : SLIDE_MS)); busy = true; } else if (p.to < p.k && p.k > low) { p.k = Math.max(low, p.k - dt / (main ? CLOSE_MS : SLIDE_MS)); busy = true; }
    }
    if (this.whenShut && this.panels.get('main')!.k <= REST) { const f = this.whenShut; this.whenShut = null; f(); busy = true; }
    const to = this.busy ? 1 : 0;
    if (still.matches) this.room = to;
    else if (this.room !== to) { this.room = to ? Math.min(1, this.room + dt / ROOM_MS) : Math.max(0, this.room - dt / ROOM_MS); busy = true; }
    for (const id of ['deck', 'photo'] as const) this.slide(this.panels.get(id)!);
    if (this.drawCase(still.matches ? 40 : Math.max(1, Math.round(dt / 8)))) busy = true;
    this.moved();
    if (busy) requestAnimationFrame((t) => this.step(t));
    else { this.running = false; delete document.body.dataset.moving; for (const p of this.panels.values()) if (p.k > 0) { snap(p.el); glow(p.el); } }
  }

  private slide(p: Panel): void {
    p.el.style.visibility = p.k > 0 ? 'visible' : 'hidden';
    if (!p.k) return;
    const w = Math.round(p.el.offsetWidth / ART), hh = Math.round(p.el.offsetHeight / ART), dy = Math.round((1 - ease(p.k)) * hh), m = this.metal.get(p.id)!;
    p.el.style.transform = dy ? `translateY(${dy * ART}px)` : '';
    const o = p.el.getBoundingClientRect(), boxes: Box2[] = [...p.el.querySelectorAll<HTMLElement>('[data-metal]')].map((e) => { const r = e.getBoundingClientRect(); return { kind: e.dataset.metal!, x: Math.round((r.left - o.left) / ART), y: Math.round((r.top - o.top) / ART), w: Math.round(r.width / ART), h: Math.round(r.height / ART) }; }).filter((q) => q.w > 8 && q.h > 8);
    const mode = p.el.dataset.mode ?? '', sign = `${w}x${hh}${mode}${JSON.stringify(boxes)}`;
    if (sign === m.sign || w < 40 || hh < 20) return;
    m.sign = sign;
    paintTo(m.c, consoleMetal(w, hh, mode, boxes));
    m.c.style.width = `${w * ART}px`; m.c.style.height = `${hh * ART}px`;
  }

  /** Draws the case and its lift. Returns whether anything is still moving. */
  private drawCase(ticks: number): boolean {
    const p = this.panels.get('main')!, el = p.el, body = el.querySelector<HTMLElement>('.body'), head = el.querySelector<HTMLElement>('.title'), c = this.rails;
    el.style.visibility = p.k > 0 ? 'visible' : 'hidden';
    c.style.visibility = el.style.visibility;
    if (!p.k || !body || !head) { this.full = 0; return false; }
    const x = Math.round(el.offsetLeft / ART), w = Math.round(el.offsetWidth / ART), top = Math.round(el.offsetTop / ART), bottom = Math.round((el.offsetTop + el.offsetHeight) / ART), want = bottom - top - HEAD, floor = Math.round(this.shoulder() / ART), H = Math.ceil(innerHeight / ART);
    // The case is as tall as its page, and grows or shrinks when that changes
    if (!this.full || p.k <= REST + 0.01 || still.matches || !p.to) this.full = p.to || !this.full ? want : this.full;
    else { const d = want - this.full; this.full = Math.abs(d) < 2 ? want : this.full + d * 0.35; }
    const rise = 1 - (1 - clamp(p.k / 0.45)) ** 3, o = clamp((p.k - REST) / (1 - REST)), s = 1.1, open = p.to ? (o ? 1 + (s + 1) * (o - 1) ** 3 + s * (o - 1) ** 2 : 0) : ease(o);
    const F = this.full / 2, up = bottom - F, mid = up + (1 - rise) * (floor + HEAD + 4 - up), half = Math.round(Math.min(F + 3, F * open)), y0 = Math.round(mid - half), y1 = Math.round(mid + half);

    const span = Math.min(180, w - 20), tall = Math.max(230, Math.ceil(want / 50) * 50 + 10), sign = `${w}`;
    if (this.parts?.sign !== sign || this.parts.tall < tall) this.parts = { sign, tall, box: caseParts(w, tall), lift: liftParts(span) };
    const { box, lift } = this.parts, W = w + 8;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = `${W * ART}px`; c.style.height = `${H * ART}px`; }
    c.style.left = `${(x - 4) * ART}px`;
    const g = c.getContext('2d')!, X = 4, E = X + w; // E is the right edge; the lift is placed from there
    g.clearRect(0, 0, W, H);
    const b0 = E - Math.min(29, (w - span) >> 1) - span, b1 = b0 + span; // the beam
    for (const at of [b0 + 5, b1 - 19]) for (let y = y1 + 10; y < floor + 10; y += 64) g.drawImage(lift.post, at, y);
    g.drawImage(lift.beam, b0, Math.min(y1 + 28, floor - 14));
    const under = y1 + 25, m = (b0 + b1) >> 1, ends = [[m + 1, m - 13], [m + 31, m + 25], [m + 41, m + 33]] as const;
    let move = 0;
    this.cables.forEach((q, i) => { q.pin(ends[i]![0], floor + 2, ends[i]![1], under); for (let t = 0; t < ticks - 1; t++) q.step(); move = Math.max(move, q.step()); if (under < floor) q.draw(g); });
    for (const at of [m - 23, m + 19]) g.drawImage(lift.foot, at, y1 + 21);
    if (half > 0) { const n = y1 - y0, cut = Math.min(n, tall); g.drawImage(box.middle, 0, 0, w, cut, X, y0, w, n); if (n > 16) { g.drawImage(box.lip, X, y0); g.drawImage(box.sill, X, y1 - 2); } }
    g.drawImage(box.top, X, y0 - HEAD); g.drawImage(box.bottom, X, y1 - 1);
    for (const at of [b0 - 3, b1 - 27]) g.drawImage(lift.sleeve, at, Math.max(floor - 36, Math.min(y1 + 26, floor - 8)));
    for (const at of [m - 9, m + 25]) g.drawImage(lift.foot, at, floor - 4);

    // The real controls: the title rides on the top cap, and the page shows as far as the case is open
    head.style.transform = y0 - HEAD === top ? '' : `translateY(${(y0 - HEAD - top) * ART}px)`;
    const a = Math.max(0, y0 - top - HEAD), z = Math.max(0, bottom - y1);
    body.style.clipPath = a || z ? `inset(${a * ART}px 0 ${z * ART}px)` : '';
    body.style.visibility = half > 5 ? '' : 'hidden'; head.style.visibility = p.k < 0.3 ? 'hidden' : '';
    return move > 0 || (p.to === 1 && this.full !== want);
  }
}

/** Moves labels and keys onto the pixel grid, so no dot is cut in half. */
export function snap(root: HTMLElement): void {
  const moved = new WeakMap<Element, [number, number]>();
  for (const q of ['button[data-skin], input[data-skin], .rail, .cap, .rocker, .slot, .pad, .shot', 'button[data-skin] > *, .t, .label, .knob > label, .switch > span, .presets button > span:last-child, h2, #timeline']) {
    const L = [...root.querySelectorAll<HTMLElement>(q)];
    const was = L.map((e) => (e.style.translate || '0px 0px').split(' ').map((v) => parseFloat(v)) as [number, number?]), at = L.map((e) => e.getBoundingClientRect());
    L.forEach((e, i) => {
      if (!at[i]!.width || moved.has(e)) return;
      const f = ([at[i]!.left, at[i]!.top] as const).map((v, k) => { const p = v - (was[i]![k] ?? 0); return Math.round((Math.round(p / ART) * ART - p) * 100) / 100; }) as [number, number];
      moved.set(e, f);
      const next = f[0] || f[1] ? `${f[0]}px ${f[1]}px` : '';
      if (e.style.translate !== next) e.style.translate = next;
    });
  }
}
