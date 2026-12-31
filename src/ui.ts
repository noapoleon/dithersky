// What is inside the panels: object settings, presets, maths, YAML, sharing, random and shortcuts.
import { FUNCTIONS, SCHEMA } from './schema.ts';
import { MAX_FRAMES, gifLength } from './recipe.ts';
import { FEATURED, PRESETS, type Preset } from './presets.ts';
import type { ShaderError } from './renderer.ts';
import { thingsFor } from './layout.ts';
import { choice, h, key } from './dom.ts';
import { knob, layerSwitch, lightPad, type KnobHost, type Widget } from './controls-ui.ts';
import { skin, unskin } from './metal.ts';
import { glow } from './glow.ts';
import { ASPECT_LABELS, SURPRISE, type Aspect } from './random.ts';
import { COLOR_SETS } from './colors.ts';

export interface PanelHost extends KnobHost {
  text(): string;
  errors(): ShaderError[];
  problems(): string[];
  setText(text: string): void;
  loadPreset(text: string): void;
  colorSet(colors: string[]): void;
  randomAll(): void;
  randomize(aspects: Iterable<Aspect>): void;
  randomizeKnobs(paths: string[]): void;
  randomSeed(): void;
  openFile(): void;
  saveFile(): void;
  copy(kind: 'link' | 'yaml' | 'string'): void;
  /** Returns what went wrong, or null. */
  importText(text: string): Promise<string | null>;
  photo(): void;
  shut(): void;
}

/** Panels that are not about one object. */
export const TOOLS: Record<string, { label: string; pages: [string, string][]; wide?: boolean }> = {
  presets: { label: 'Presets', pages: [['presets', 'Pictures'], ['quick', 'Quick settings']] },
  maths: { label: 'Maths', pages: [['maths', 'Formulas'], ['yaml', 'YAML'], ['reference', 'What you can use']], wide: true },
  share: { label: 'Share', pages: [['share', 'Share'], ['import', 'Import']] },
  random: { label: 'Random', pages: [['random', 'Random']] },
  help: { label: 'Shortcuts', pages: [['help', 'Shortcuts']] },
};

const REFERENCE: [string, string][] = [
  ['t', 'Time in the loop, 0 to 1. Use sin(TAU*t) for a seamless GIF'],
  ['noise(p)', 'Smooth noise'],
  ['fbm(p, 5)', 'Layered noise: clouds, continents'],
  ['ridged(p, 5)', 'Sharp ridges: mountains, filaments'],
  ['billow(p, 5)', 'Puffy lumps'],
  ['cells(p)', 'Distance to the nearest random point'],
  ['cracks(p)', '0 along cell borders'],
  ['craters(p)', 'Impact craters, 0 = flat ground'],
  ['warp(p, 0.5)', 'Bends space, for swirls'],
  ['spiral(r, a, 2, 3, 2)', 'Arms, twist, sharpness'],
  ['body_seaLevel', 'Any knob, as section_name'],
];
const SHORTCUTS: [string, string][] = [
  ['Drag, or middle mouse', 'Orbit'], ['Shift + drag', 'Pan'], ['Wheel, or Ctrl + drag', 'Zoom'], ['1 / 3 / 7', 'Front, right and top view'], ['Home, or numpad .', 'Reset the view'],
  ['G / R / S', 'Move, rotate or scale the chosen object'], ['then X / Y', 'Lock to one axis'], ['then a number', 'Set an exact amount'], ['then Shift / Ctrl', 'Fine control / snap to steps'], ['then click or Enter / Esc', 'Keep / cancel'],
  ['C, or 0', 'Camera mode'], ['P', 'Picture mode: hide every panel'], ['N', 'Open or close the settings panel'], ['Tab, in the view', 'Edit the maths'], ['Esc', 'Send the panel back'],
  ['Space', 'Play or pause'], ['M', 'Sounds on or off'], ['Ctrl + S / Ctrl + G', 'Save PNG / GIF'], ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / redo'],
];

export class Panel {
  /** An object id from layout.ts, or a key of TOOLS. */
  shown = 'body';
  private page = 0;
  private pages = new Map<string, number>();
  private root: HTMLElement;
  private host: PanelHost;
  private refreshers: (() => void)[] = [];
  private more = false;
  private aspects = new Set<Aspect>(['colors']);

  constructor(root: HTMLElement, host: PanelHost) { this.root = root; this.host = host; }

  private describe(): { label: string; wide?: boolean; pages: [string, string][]; items: string[][] } {
    const t = TOOLS[this.shown];
    if (t) return { ...t, items: [] };
    const thing = thingsFor(this.host.recipe().scale).find((x) => x.id === this.shown)!;
    return { label: thing.label, pages: thing.pages.map((p, i) => [String(i), p.label]), items: thing.pages.map((p) => p.items) };
  }
  exists(id: string): boolean { return id in TOOLS || thingsFor(this.host.recipe().scale).some((t) => t.id === id); }
  get current(): string { return this.describe().pages[this.page]?.[0] ?? ''; }

  show(id: string, page?: string): void {
    this.shown = id;
    const names = this.describe().pages.map((p) => p[0]);
    this.page = page ? Math.max(0, names.indexOf(page)) : Math.min(this.pages.get(id) ?? 0, names.length - 1);
    this.build();
  }

  /** Rebuilds the panel: needed when the scale, the object or the page changes. */
  build(): void {
    const d = this.describe(), old = this.root.querySelector('.plate');
    this.page = Math.min(this.page, d.pages.length - 1);
    this.pages.set(this.shown, this.page);
    if (old) { unskin(old); old.remove(); }
    this.refreshers = [];
    this.root.classList.toggle('wide', !!d.wide);
    this.root.dataset.shown = this.shown;
    const id = d.pages[this.page]![0], items = d.items[this.page], knobs = items?.filter((i) => i.includes('.')) ?? [];
    const plate = h('div', { class: 'plate' }, h('header', { class: 'title' }, h('h2', { class: 'display amber' }, d.label),
      ...(knobs.length ? [key('', () => this.host.randomizeKnobs(knobs), { icon: 'dice', id: 'panel-dice', tip: 'Random values for this page' })] : []),
      key('', () => this.host.shut(), { icon: 'close', id: 'panel-shut', tip: 'Send the panel back' })));
    const body = h('div', { class: 'body' });
    if (d.pages.length > 1) {
      const c = choice('Page', d.pages, (p) => { this.show(this.shown, p); this.root.querySelector<HTMLElement>('.pages [aria-pressed=true]')?.focus(); });
      c.show(id); c.el.classList.add('pages');
      body.append(c.el);
    }
    const content = items ? this.knobs(items) : this.tool(id);
    body.append(h('div', { class: 'content', scroll: () => glow(this.root) }, ...content)); plate.append(body);
    this.root.append(plate);
    this.refresh();
  }
  /** Copies the current values into the existing widgets. Cheap enough to run on every change. */
  refresh(): void { for (const f of this.refreshers) f(); }

  private use(w: Widget): HTMLElement { this.refreshers.push(w.refresh); return w.el; }
  /** Sliders go two by two; faders, rockers and colour keys share a row. */
  private knobs(items: string[]): Node[] {
    const out: HTMLElement[] = [];
    let open: { kind: string; el: HTMLElement } | null = null, tray: HTMLElement | null = null;
    /** Groups sit in trays; a groove in the list starts a new one. */
    const put = (el: HTMLElement): void => { if (!tray) { tray = skin(h('div', { class: 'tray' }), 'tray'); out.push(tray); } tray.append(el); };
    const add = (kind: string, el: HTMLElement): void => {
      if (open?.kind !== kind) { open = { kind, el: h('div', { class: kind }) }; put(open.el); }
      open.el.append(el);
    };
    for (const item of items) {
      if (item === '-') { open = null; tray = null; continue; }
      if (item === '!pad') { add('sliders', this.use(lightPad(this.host))); continue; }
      if (item === '!sets') { tray = null; out.push(...this.colorSets()); continue; }
      if (item === '!gif') { tray = null; out.push(this.gifNote()); continue; }
      if (item === '!photo') { tray = null; out.push(h('div', { class: 'keys' }, key('Camera mode', () => this.host.photo(), { icon: 'camera', tip: 'Crop and frame the picture' }))); open = null; continue; }
      if (item.startsWith('!')) { add('loose', this.use(layerSwitch(this.host, item.slice(1)))); continue; }
      const [sk, k] = item.split('.') as [string, string], w = knob(this.host, sk, k), kind = SCHEMA[sk]!.params[k]!.kind;
      this.refreshers.push(w.refresh);
      if (w.wide) { put(w.el); open = null; } else add(kind === 'range' && !w.el.classList.contains('upright') ? 'sliders' : 'loose', w.el);
    }
    return out;
  }
  private gifNote(): HTMLElement {
    const p = h('p', { class: 'hint' });
    this.refreshers.push(() => {
      const g = gifLength(this.host.recipe());
      p.textContent = !g ? 'These rotations never line up, so a GIF would jump. Use multiples of 0.05, or swing.'
        : `The GIF will run ${Number(g.seconds.toFixed(1))} s (${g.frames} frames) to loop cleanly.${g.frames > MAX_FRAMES ? ` The limit is ${MAX_FRAMES} frames.` : ''}`;
    });
    return p;
  }
  private colorSets(): HTMLElement[] {
    return [h('span', { class: 'label' }, 'Colour sets, for the whole scene'), h('div', { class: 'sets' }, ...COLOR_SETS.map(([name, colors]) => {
      const b = key(name, () => this.host.colorSet(colors), { tip: `Colour everything with ${name}` });
      b.prepend(h('span', { class: 'swatch' }, ...colors.map((c) => h('i', { style: `background:${c}` }))));
      return b;
    }))];
  }

  private tool(id: string): Node[] {
    return ({ presets: () => this.presets(), quick: () => this.quick(), maths: () => this.maths(), yaml: () => this.yaml(), reference: () => this.reference(), share: () => this.share(), import: () => this.import(), random: () => this.random(), help: () => this.help() } as Record<string, () => Node[]>)[id]!();
  }

  private presets(): Node[] {
    const grid = (list: Preset[]): HTMLElement => h('div', { class: 'presets' }, ...list.map((p) =>
      h('button', { type: 'button', 'data-tip': p.about || `Load ${p.name}`, click: () => this.host.loadPreset(p.text) },
        skin(h('span', { class: 'shot' }, h('img', { src: `./thumbs/${p.id}.png`, alt: '', width: 160, height: 160, loading: 'lazy' })), 'shot'), h('span', {}, p.name))));
    const rest = grid(PRESETS.filter((p) => !FEATURED.includes(p.id)));
    rest.hidden = !this.more;
    const more = key(this.more ? 'Fewer presets' : 'More presets', () => { this.more = !this.more; rest.hidden = !this.more; more.querySelector('span')!.textContent = this.more ? 'Fewer presets' : 'More presets'; more.setAttribute('aria-expanded', String(this.more)); });
    more.setAttribute('aria-expanded', String(this.more));
    return [grid(PRESETS.filter((p) => FEATURED.includes(p.id))), rest, h('div', { class: 'keys' }, more)];
  }
  private quick(): Node[] {
    const r = this.host.recipe(), out: Node[] = [];
    for (const [sk, sec] of Object.entries(SCHEMA)) {
      const items = Object.entries(sec.params).filter(([, p]) => p.basic).map(([k]) => `${sk}.${k}`);
      if ((sec.scales && !sec.scales.includes(r.scale)) || !items.length) continue;
      out.push(h('span', { class: 'label strong' }, sec.label), ...this.knobs(items));
    }
    return out;
  }

  private maths(): Node[] {
    const r = this.host.recipe();
    const editor = (id: string, label: string, sig: string, help: string, get: () => string, set: (v: string) => void): HTMLElement => {
      const area = h('textarea', { id: `f-${id}`, rows: 2, spellcheck: 'false', 'aria-describedby': `h-${id} e-${id}`, input: () => set(area.value), change: () => this.host.commit() });
      const err = h('p', { class: 'error-text', id: `e-${id}` }), lamp = h('i', { class: 'lamp' });
      this.refreshers.push(() => {
        if (document.activeElement !== area) area.value = get();
        const e = this.host.errors().find((x) => x.fn === id);
        err.textContent = e?.message ?? ''; lamp.classList.toggle('bad', !!e);
        area.setAttribute('aria-invalid', String(!!e));
      });
      return h('div', { class: 'fn' }, h('label', { for: `f-${id}` }, lamp, label, h('code', {}, sig)), h('p', { id: `h-${id}`, class: 'hint' }, help), skin(h('div', { class: 'glass' }, area), 'screen'), err);
    };
    const general = h('p', { class: 'error-text' });
    this.refreshers.push(() => { general.textContent = this.host.errors().filter((e) => !e.fn).map((e) => e.message).join('\n'); });
    const out: Node[] = [h('p', { class: 'hint' }, 'Type a formula and it renders as you go. A mistake keeps the last working picture. For full GLSL, write several lines and end with return.'), general];
    for (const [k, f] of Object.entries(FUNCTIONS)) {
      if (f.scales && !f.scales.includes(r.scale)) continue;
      out.push(editor(k, f.label, `${k}(${f.args.replace(/\b(vec3|vec2|float) /g, '')})`, `${f.help}`, () => this.host.recipe().functions[k]!, (v) => this.host.set(['functions', k], v)));
    }
    out.push(editor('helpers', 'Helper functions', 'GLSL', 'Your own functions, usable in all the formulas above.', () => this.host.recipe().helpers, (v) => this.host.set(['helpers'], v)));
    return out;
  }
  private reference(): Node[] { return [h('dl', {}, ...REFERENCE.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))]; }
  private help(): Node[] { return [h('dl', {}, ...SHORTCUTS.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))]; }

  private yaml(): Node[] {
    const area = h('textarea', { id: 'yaml', spellcheck: 'false', 'aria-label': 'Recipe as YAML', input: () => this.host.setText(area.value), change: () => this.host.commit() });
    const msg = h('p', { class: 'error-text' });
    this.refreshers.push(() => {
      if (document.activeElement !== area) area.value = this.host.text();
      msg.textContent = this.host.problems().join('\n');
    });
    return [h('p', { class: 'hint' }, 'This is the whole picture. The controls edit it, and it edits the controls. Anything you leave out uses its default.'), skin(h('div', { class: 'glass' }, area), 'screen'), msg,
      h('div', { class: 'keys' }, key('Open file', () => this.host.openFile()), key('Save file', () => this.host.saveFile()), key('Copy YAML', () => this.host.copy('yaml')))];
  }

  private share(): Node[] {
    const row = (kind: 'link' | 'string' | 'yaml', label: string, about: string): Node[] => [h('div', { class: 'offer' }, key(label, () => this.host.copy(kind), { id: `copy-${kind}`, icon: kind === 'link' ? 'link' : undefined, skin: kind === 'link' ? 'main' : 'key' }), h('p', { class: 'hint' }, about))];
    return [...row('link', 'Copy link', 'Opens this picture in the generator. It holds the whole recipe.'), ...row('string', 'Copy string', 'The same recipe as one short piece of text, to paste in Import.'),
      ...row('yaml', 'Copy YAML', 'Readable text you can edit.'), h('div', { class: 'offer' }, key('Save file', () => this.host.saveFile()), h('p', { class: 'hint' }, 'The YAML as a file.'))];
  }
  private import(): Node[] {
    const area = h('textarea', { id: 'import', spellcheck: 'false', rows: 7, 'aria-label': 'Paste a recipe', placeholder: 'Paste a link, a string or YAML' }), msg = h('p', { class: 'error-text', role: 'alert' });
    return [h('p', { class: 'hint' }, 'This replaces the current picture. Undo brings it back.'), skin(h('div', { class: 'glass' }, area), 'screen'), msg,
      h('div', { class: 'keys' }, key('Load', () => void this.host.importText(area.value).then((e) => { msg.textContent = e ?? ''; }), { skin: 'main', id: 'import-load' }), key('Open file', () => this.host.openFile()))];
  }

  private random(): Node[] {
    const chosen = key('Randomize these', () => this.host.randomize(this.aspects), { id: 'random-chosen' }), keys = ASPECT_LABELS.map(([a, label, tip]) => {
      const b = key(label, () => { if (!this.aspects.delete(a)) this.aspects.add(a); show(); }, { tip, pressed: false, class: 'toggle' });
      b.dataset.aspect = a;
      return b;
    });
    const show = (): void => { for (const b of keys) b.setAttribute('aria-pressed', String(this.aspects.has(b.dataset.aspect as Aspect))); chosen.disabled = !this.aspects.size; };
    show();
    return [
      h('div', { class: 'offer' }, key('Everything', () => this.host.randomAll(), { skin: 'main', icon: 'dice', id: 'random-all' }), h('p', { class: 'hint' }, 'A completely new object, at any scale.')),
      h('div', { class: 'offer' }, key('Surprise me', () => this.host.randomize(SURPRISE), { id: 'random-surprise' }), h('p', { class: 'hint' }, 'Keeps the scale, camera and pixel style.')),
      h('div', { class: 'offer' }, key('New seed', () => this.host.randomSeed(), { id: 'random-seed' }), h('p', { class: 'hint' }, 'The same settings, a different place.')),
      h('span', { class: 'label' }, 'Only change what is pressed in'), h('div', { class: 'aspects' }, ...keys), h('div', { class: 'keys' }, chosen)];
  }
}
