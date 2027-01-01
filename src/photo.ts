// Photo mode, the one place where pictures are made: a frame over the live view shows exactly what gets saved. Drag it, crop it,
// lock it to an aspect ratio, or ask for an exact size.
import { ASPECTS, SIZES, cropTo, frameRect, frameView, parseRatio, resizeRect, sideLimits, withAspect, withSize, type Canvas, type Handle, type Rect, type View } from './view.ts';
import { SCHEMA, type Recipe } from './schema.ts';
import { MAX_FRAMES, gifLength } from './recipe.ts';
import { canVideo } from './video.ts';
import { choice, h, key } from './dom.ts';
import { knob, type KnobHost, type Widget } from './controls-ui.ts';
import { skin } from './metal.ts';

export interface PhotoHost extends KnobHost {
  view(): View;
  setCanvas(c: Canvas, pixel?: number): void;
  /** The frame changed size or place without a drag: glide the view to it. */
  settle(): void;
  save(kind: Format): void;
  /** Something is being saved right now. */
  busy(): boolean;
  close(): void;
}
export type Format = 'png' | 'gif' | 'video' | 'sheet';
const FORMATS: [Format, string, string][] = [['png', 'PNG', 'A still picture'], ['gif', 'GIF', 'A looping GIF'], ['video', 'Video', 'A looping MP4'], ['sheet', 'Sprites', 'A sprite sheet of one loop, for games']];
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
type Guide = 'off' | 'thirds' | 'cross' | 'grid';

export class Photo {
  active = false;
  /** The view at the start of a drag. While it is set, the scene must not move. */
  held: View | null = null;
  private frame = document.getElementById('frame')!;
  private host: PhotoHost;
  private ratio: number | null = 1;
  /** Whether the ratios on the keys stand upright. */
  private tall = false;
  private fixed: { w: number; h: number; half: number } | null = null;
  private drags: 'frame' | 'scene' = 'frame';
  private aspect!: ReturnType<typeof choice<string>>;
  private size!: HTMLSelectElement;
  private w!: HTMLInputElement;
  private h!: HTMLInputElement;
  private custom!: HTMLInputElement;
  private info!: HTMLElement;
  private roll!: Widget;
  private format: Format = 'png';
  private formats!: ReturnType<typeof choice<Format>>;
  private button!: HTMLButtonElement;
  private framing!: HTMLElement;
  private sprites!: HTMLElement;
  /** How sprite sheets are made. */
  sheet = { frames: 16, clear: true };
  private lastWheel = 0;
  private sizes: typeof SIZES = [...SIZES, ['This screen', Math.round(screen.width * (devicePixelRatio || 1)), Math.round(screen.height * (devicePixelRatio || 1))]];

  constructor(root: HTMLElement, host: PhotoHost) {
    this.host = host;
    this.buildBar(root);
    this.buildFrame();
  }

  private canvas(): Canvas { return { ...(this.host.recipe().values.canvas as unknown as Canvas) }; }
  private pixel(): number { return this.host.recipe().values.style!.pixel as number; }

  private buildBar(root: HTMLElement): void {
    const num = (label: string, side: 'w' | 'h'): HTMLInputElement => skin(h('input', { type: 'number', class: 'num', min: 64, max: 4096, step: 1, 'aria-label': label, 'data-tip': 'Exact size in pixels, 64 to 4096', change: (e) => {
      const v = (e.target as HTMLInputElement).valueAsNumber, c = this.canvas();
      if (!(v > 0)) { this.refresh(); return; }
      const n = Math.min(4096, Math.max(64, v));
      if (side === 'w') this.output(n, this.ratio ? n / this.ratio : c.height); else this.output(this.ratio ? n * this.ratio : c.width, n);
    } }), 'screen');
    this.w = num('Width in pixels', 'w'); this.h = num('Height in pixels', 'h');
    this.aspect = choice('Aspect ratio', [['free', 'Free', 'Drag any shape'], ...ASPECTS.map(([n]) => [n, n, `Lock the frame to ${n}`] as const)], (v) => { const a = ASPECTS.find((q) => q[0] === v)?.[1]; this.setRatio(a ? (this.tall ? 1 / a : a) : null); });
    this.custom = skin(h('input', { type: 'text', class: 'num', placeholder: '7:5', 'aria-label': 'Custom aspect ratio', 'data-tip': 'Your own ratio, such as 7:5 or 1.85', change: () => {
      const v = parseRatio(this.custom.value);
      if (v) this.setRatio(v); else this.refresh();
    } }), 'screen');
    this.size = skin(h('select', { id: 'photo-size', 'aria-label': 'Picture size', 'data-tip': 'An exact size. Cropping keeps it', change: () => {
      const s = this.size.value === '' ? undefined : this.sizes[Number(this.size.value)];
      if (s) { this.ratio = s[1] / s[2]; this.output(s[1], s[2]); } else { this.fixed = null; this.refresh(); }
    } }, h('option', { value: '' }, 'Size follows the crop'), ...this.sizes.map(([n, w, hh], i) => h('option', { value: i }, `${n}, ${w} × ${hh}`)), h('option', { value: 'own', hidden: true }, 'Exact size')), 'drop');
    const guides = choice<Guide>('Guides', [['off', 'None'], ['thirds', 'Thirds'], ['cross', 'Centre'], ['grid', 'Grid']], (v) => { this.frame.dataset.guide = v; guides.show(v); });
    const drags = choice<'frame' | 'scene'>('Dragging moves', [['frame', 'Frame', 'Dragging moves the frame. Wheel resizes it'], ['scene', 'Scene', 'Dragging turns the scene. Wheel zooms']], (v) => { this.drags = v; this.frame.dataset.drags = v; drags.show(v); });
    guides.show('thirds'); drags.show('frame'); this.frame.dataset.guide = 'thirds'; this.frame.dataset.drags = 'frame';
    this.roll = knob(this.host, 'camera', 'roll');
    this.info = h('p', { id: 'photo-info' });
    this.formats = choice<Format>('Save as', FORMATS, (v) => this.choose(v)); this.formats.el.id = 'photo-formats';
    this.button = key('Save PNG', () => this.host.save(this.format), { skin: 'main', icon: 'save', id: 'photo-save', job: 'png', tip: 'Save what is in the frame' });
    const frames = choice('Frames in one loop', ['8', '16', '32', '64'].map((n) => [n, n] as const), (v) => { this.sheet.frames = Number(v); frames.show(v); this.refresh(); }), back = choice('Background', [['clear', 'Clear'], ['space', 'Space']], (v) => { this.sheet.clear = v === 'clear'; back.show(v); });
    frames.show('16'); back.show('clear');
    this.framing = h('div', { class: 'group', 'data-metal': 'plate' }, h('span', { class: 'label' }, 'Guides'), guides.el, h('span', { class: 'label' }, 'Drag'), drags.el, this.roll.el);
    this.sprites = h('div', { class: 'group', 'data-metal': 'plate', hidden: true }, h('span', { class: 'label' }, 'Frames'), frames.el, h('span', { class: 'label' }, 'Background'), back.el);
    root.append(
      h('div', { class: 'bar' },
        h('div', { class: 'group', 'data-metal': 'plate' }, this.aspect.el, this.custom, key('', () => this.flip(), { icon: 'flip', id: 'photo-flip', tip: 'Turn the frame: landscape or portrait' })),
        h('div', { class: 'group', 'data-metal': 'plate' }, this.size, h('span', { class: 'by' }, this.w, '×', this.h), key('', () => this.center(), { icon: 'center', id: 'photo-center', tip: 'Centre the frame and reset the crop' })),
        this.framing, this.sprites),
      h('div', { class: 'bar end', 'data-metal': 'plate' }, skin(this.info, 'screen'),
        this.formats.el, h('div', { class: 'go' }, this.button, key('Done', () => this.host.close(), { id: 'photo-done', tip: 'Back to the panels' }))));
    this.choose('png');
  }

  /** What the Save key makes. */
  choose(v: Format): void {
    if (this.host.busy()) return;
    this.format = v; this.formats.show(v);
    const text = `Save ${v === 'video' || v === 'sheet' ? FORMATS.find((f) => f[0] === v)![1].toLowerCase() : v.toUpperCase()}`;
    this.button.dataset.job = v; this.button.dataset.label = text; this.button.querySelector('span')!.textContent = text; this.button.disabled = v === 'video' && !canVideo();
    this.framing.hidden = v === 'sheet'; this.sprites.hidden = v !== 'sheet';
    this.refresh();
  }

  private buildFrame(): void {
    const f = this.frame;
    for (const at of HANDLES) f.append(h('span', { class: `handle ${at}`, 'data-at': at }));
    let from: { x: number; y: number; at: Handle | null; rect: Rect; view: View; moved: boolean } | null = null;
    f.addEventListener('pointerdown', (e) => {
      const at = ((e.target as HTMLElement).dataset.at as Handle | undefined) ?? null;
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || (!at && this.drags === 'scene')) return; // the viewport handles these
      e.stopPropagation();
      f.focus({ preventScroll: true });
      const view = this.host.view();
      from = { x: e.clientX, y: e.clientY, at, view, rect: this.cells(view), moved: false };
      this.held = view;
      f.setPointerCapture(e.pointerId);
    });
    f.addEventListener('pointermove', (e) => {
      if (!from) return;
      const s = from.view.dpr / from.view.cell, dx = (e.clientX - from.x) * s, dy = (e.clientY - from.y) * s, b = from.rect;
      if (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 3) return;
      from.moved = true;
      this.apply(from.view, from.at ? resizeRect(b, from.at, dx, dy, this.ratio, sideLimits(this.host.recipe(), from.view)) : { ...b, x: b.x + Math.round(dx), y: b.y + Math.round(dy) });
    });
    for (const n of ['pointerup', 'pointercancel']) f.addEventListener(n, () => {
      if (!from) return;
      const moved = from.moved;
      from = null;
      if (moved) this.done(); else this.held = null;
    });
    f.addEventListener('wheel', (e) => {
      if (this.drags === 'scene' || e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      this.scale(Math.exp(Math.max(-100, Math.min(100, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY)) * 0.001));
      clearTimeout(this.lastWheel);
      this.lastWheel = window.setTimeout(() => this.done(), 250);
    }, { passive: false });
    f.addEventListener('dblclick', (e) => { if (this.drags === 'frame' && !(e.target as HTMLElement).dataset.at) this.center(); });
    f.addEventListener('keydown', (e) => {
      const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const v = (this.held ??= this.host.view()), b = this.cells(v), n = Math.max(1, Math.round(v.fw / 100));
      this.apply(v, e.shiftKey ? resizeRect(b, d[0] ? 'e' : 's', d[0] * n, d[1] * n, this.ratio, sideLimits(this.host.recipe(), v)) : { ...b, x: b.x + d[0] * n, y: b.y + d[1] * n });
      clearTimeout(this.lastWheel);
      this.lastWheel = window.setTimeout(() => this.done(), 500);
    });
  }

  /** The frame in cells of the view, from the top left. */
  private cells(v: View): Rect { const c = this.held ? this.host.view() : v; return { x: c.ox, y: c.gridH - c.oy - c.fh, w: c.fw, h: c.fh }; }
  private apply(v: View, b: Rect): void {
    this.host.setCanvas(cropTo(this.host.recipe(), v, { ox: b.x, oy: v.gridH - b.y - b.h, fw: b.w, fh: b.h }, this.ratio));
  }
  private scale(f: number): void {
    const v = (this.held ??= this.host.view()), b = this.cells(v), [min, max] = sideLimits(this.host.recipe(), v), r = b.w / b.h;
    const w = Math.min(Math.min(max, max * r), Math.max(Math.max(min, min * r), b.w * f));
    this.apply(v, { x: b.x + (b.w - w) / 2, y: b.y + (b.h - w / r) / 2, w, h: w / r });
  }
  /** After a crop: go back to the exact size if one was chosen, and recentre. */
  private done(): void {
    this.held = null;
    if (this.fixed) this.output(this.fixed.w, this.fixed.h, this.fixed.half);
    else { this.host.commit(); this.host.settle(); }
  }
  /** `half` is the detail to aim for, remembered so that repeated crops do not drift. */
  private output(w: number, hh: number, half = frameView(this.host.recipe()).half): void {
    const n = withSize(this.canvas(), 1, w, hh).canvas, p = this.pixel();
    this.fixed = { w: n.width, h: n.height, half };
    this.host.setCanvas(n, p === 1 ? 1 : Math.min(32, Math.max(2, Math.round(Math.min(n.width, n.height) / 2 / n.size / half))));
    this.host.commit(); this.host.settle();
  }
  private setRatio(v: number | null): void {
    const c = this.canvas();
    this.ratio = v;
    this.fixed = null;
    if (this.ratio) { this.host.setCanvas(withAspect(c, this.ratio)); this.host.commit(); }
    this.host.settle();
  }
  private flip(): void {
    const c = this.canvas();
    this.tall = c.width === c.height ? !this.tall : c.width > c.height;
    if (this.ratio) this.ratio = 1 / this.ratio;
    if (this.fixed) this.fixed = { ...this.fixed, w: this.fixed.h, h: this.fixed.w };
    this.host.setCanvas({ ...c, width: c.height, height: c.width }); this.host.commit(); this.host.settle();
  }
  private center(): void {
    const c = this.canvas();
    if (this.fixed) { this.host.setCanvas({ ...c, x: 0, y: 0, size: 1 }); this.output(this.fixed.w, this.fixed.h, this.fixed.half); return; }
    // Undo the crop at the same detail: the frame grows back, and so does the picture
    const k = 1 / c.size, fit = Math.min(k, 4096 / Math.max(c.width, c.height)), p = this.pixel();
    const w = Math.max(64, Math.round(c.width * fit)), hh = Math.max(64, Math.round(c.height * fit));
    this.host.setCanvas({ width: w, height: hh, x: 0, y: 0, size: 1 }, p); this.host.commit(); this.host.settle();
  }

  open(): void {
    const c = this.canvas(), r = c.width / c.height;
    this.active = true; this.frame.hidden = false;
    if (!this.ratio || Math.abs(this.ratio / r - 1) > 0.01) this.ratio = this.known(r);
    this.tall = Math.abs(r - 1) < 0.01 ? innerHeight > innerWidth : r < 1; // a square frame says nothing, so the window decides
    this.refresh();
  }
  close(): void { this.active = false; this.held = null; this.frame.hidden = true; }
  private known(r: number): number | null { for (const [, a] of ASPECTS) for (const v of [a, 1 / a]) if (Math.abs(v / r - 1) < 0.01) return v; return null; }

  /** Names the ratio keys the way the frame lies: 16:9, or 9:16 when it stands. */
  private upright(): void {
    [...this.aspect.el.children].slice(1).forEach((b, i) => {
      const n = ASPECTS[i]![0], text = this.tall ? n.split(':').reverse().join(':') : n, t = b.querySelector('span')!;
      if (t.textContent !== text) { t.textContent = text; (b as HTMLElement).dataset.tip = `Lock the frame to ${text}`; }
    });
  }

  /** Puts the frame where the view draws it. */
  place(v: View): void {
    if (!this.active) return;
    const b = frameRect(v), s = this.frame.style;
    s.left = `${b.x}px`; s.top = `${b.y}px`; s.width = `${b.w}px`; s.height = `${b.h}px`;
  }

  /** The second line of the screen: what the file will be like. */
  private about(r: Recipe, still: string): string {
    if (this.format === 'png') return still;
    if (this.format === 'sheet') { const cols = Math.ceil(Math.sqrt(this.sheet.frames)); return `${this.sheet.frames} frames, ${cols} columns`; }
    if (this.format === 'video' && !canVideo()) return 'Not in this browser';
    const g = gifLength(r);
    return !g ? 'Would jump: see Motion' : this.format === 'gif' && g.frames > MAX_FRAMES ? `Too long: ${g.frames} frames` : `Loops every ${Number(g.seconds.toFixed(1))} s`;
  }
  refresh(): void {
    if (!this.active) return;
    const r = this.host.recipe(), c = this.canvas(), actual = c.width / c.height, p = this.pixel();
    if (!this.held) {
      if (this.fixed && (this.fixed.w !== c.width || this.fixed.h !== c.height)) this.fixed = null;
      if (this.ratio && Math.abs(this.ratio / actual - 1) > 0.03) this.ratio = this.known(actual);
    }
    const is = (v: number): string | undefined => ASPECTS.find(([, a]) => Math.abs(a / v - 1) < 0.001)?.[0], name = this.ratio ? is(this.ratio) ?? is(1 / this.ratio) : 'free';
    this.aspect.show(name ?? null);
    if (this.ratio && Math.abs(this.ratio - 1) > 0.01) this.tall = this.ratio < 1;
    this.upright();
    if (document.activeElement !== this.custom) this.custom.value = name === undefined ? String(Number(this.ratio!.toFixed(3))) : '';
    const preset = this.fixed ? this.sizes.findIndex(([, w, hh]) => w === this.fixed!.w && hh === this.fixed!.h) : -1;
    this.size.value = this.fixed ? (preset < 0 ? 'own' : String(preset)) : '';
    if (document.activeElement !== this.w) this.w.value = String(c.width);
    if (document.activeElement !== this.h) this.h.value = String(c.height);
    const f = frameView(r);
    this.info.replaceChildren(h('b', { class: 'amber' }, `${c.width} × ${c.height}`), h('span', {}, this.about(r, p === 1 ? 'Smooth' : `${f.fw} × ${f.fh} art pixels`)));
    this.roll.el.hidden = !SCHEMA.camera!.scales!.includes(r.scale);
    this.roll.refresh();
  }
}
