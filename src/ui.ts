// What is on the tablet's screen: object settings, presets, maths, YAML, sharing, random and shortcuts.
import { FUNCTIONS, SCHEMA, type Recipe } from './schema.ts';
import { MAX_FRAMES, gifLength } from './recipe.ts';
import { KINDS, presetsOf, type Kind } from './presets.ts';
import { turnScope } from './card.ts';
import type { ShaderError } from './renderer.ts';
import { isOn, thingsFor, type Thing } from './layout.ts';
import { icon } from './metal.ts';
import { h } from './dom.ts';
import type { KnobHost, Widget } from './controls-ui.ts';
import { choice, group, key, knob, layerSwitch, lightPad } from './crt.ts';
import { LIGHT } from './mode.ts';
import { ASPECT_LABELS, SURPRISE, type Aspect } from './random.ts';
import { COLOR_SETS } from './colors.ts';
import { REPO } from './sign.ts';
import { daily, dayOf, longDay } from './daily.ts';
import { facts } from './facts.ts';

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
  /** A small picture of a recipe. Null while something is being saved. */
  thumb(recipe: Recipe, size: number): HTMLCanvasElement | null;
  copyDay(day: string): void;
  openFile(): void;
  saveFile(): void;
  copy(kind: 'link' | 'yaml' | 'string'): void;
  /** Returns what went wrong, or null. */
  importText(text: string): Promise<string | null>;
  saver(): void;
  /** Starts saving, or stops it. */
  save(kind: 'card'): void;
  /** The ID card of the current recipe. Null while something is being saved. */
  card(note?: string): HTMLCanvasElement | null;
  /** Draws the picture on a large card as it is `seconds` further on. */
  moveCard(card: HTMLCanvasElement, seconds: number): void;
  give(c: HTMLCanvasElement, name: string, how: 'save' | 'copy'): void;
  /** Another page is showing. */
  turned(): void;
  shut(): void;
}

/** A page: its id, its name, and its icon in the menu. */
type Leaf = [id: string, label: string, icon?: string];
/** Parts that are not about one object. `direct` ones open on their first page, which leads to the others. The rest start with a menu when they have more than one page. */
export const TOOLS: Record<string, { label: string; icon: string; tip: string; pages: Leaf[]; direct?: boolean }> = {
  presets: { label: 'Presets', icon: 'presets', tip: 'Start from a finished picture, or from the planet of the day', pages: [['presets', 'Presets']] },
  random: { label: 'Random', icon: 'dice', tip: 'Roll a new object, or parts of one', pages: [['random', 'Random']] },
  card: { label: 'ID card', icon: 'card', tip: 'A card with the picture and the facts, to save or share', pages: [['card', 'ID card']] },
  share: { label: 'Share', icon: 'share', tip: 'Copy, share or import a recipe', pages: [['share', 'Share'], ['import', 'Import']], direct: true },
  maths: { label: 'Maths', icon: 'maths', tip: 'Edit the formulas and the YAML', pages: [['maths', 'Formulas', 'maths'], ['yaml', 'YAML', 'lines'], ['reference', 'Reference', 'list']] },
  help: { label: 'Help', icon: 'help', tip: 'Shortcuts, credits and license', pages: [['help', 'Shortcuts', 'keyboard'], ['about', 'About', 'info']] },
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
  ['C, or 0', 'Photo mode: frame it and save it'], ['P', 'Maximize: only the picture'], ['N', 'Open or close the settings'], ['Tab, in the view', 'Edit the maths'], ['Esc', 'Put the tablet away'],
  ['Space', 'Play or pause'], ['M', 'All sound on or off'], ['Ctrl + S / Ctrl + G', 'Save a PNG / GIF right away'], ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / redo'],
];

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Settings has the pages that change the place, and the maths behind it. Every other page has a key of its own on the console, and is not listed here. */
export const settingsPage = (id: string): boolean => !(id in TOOLS) || id === 'maths';
/** A large button with a picture on it. `job` is for what takes a while: its name then shows how far it is. */
const act = (label: string, ic: string, tip: string, click: () => void, o: { id?: string; lead?: boolean; job?: string } = {}): HTMLButtonElement => {
  const b = h('button', { type: 'button', class: o.lead ? 'tile lead' : 'tile', id: o.id, 'data-tip': tip, click }, icon(ic, true), h('span', {}, label));
  if (o.job) { b.dataset.job = o.job; b.dataset.label = label; }
  return b;
};
/** The icon of each part Random can change, and a section that only exists where there is such a part. */
const ASPECT_LOOK: Record<Aspect, [icon: string, section: string]> = { shape: ['shape', ''], colors: ['palette', ''], light: ['light', 'light'], camera: ['camera', 'camera'], sky: ['stars', 'stars'], extras: ['moon', 'moon'], style: ['pixels', ''] };
const MENU = -1;
export class Panel {
  /** `home`, an object id from layout.ts, or a key of TOOLS. */
  shown = 'home';
  private page = MENU;
  private root: HTMLElement;
  private host: PanelHost;
  private refreshers: (() => void)[] = [];
  private kind: Kind | 'daily' = 'best';
  private screen = h('div', { class: 'crt' });

  constructor(root: HTMLElement, host: PanelHost) { this.root = root; this.host = host; root.append(this.screen); }

  private things(): Thing[] { return thingsFor(this.host.recipe().scale); }
  private describe(): { label: string; direct?: boolean; pages: Leaf[]; items: string[][]; layers?: (string | undefined)[] } {
    if (this.shown === 'home') return { label: 'Settings', pages: [], items: [] };
    const t = TOOLS[this.shown];
    if (t) return { ...t, items: [] };
    const thing = this.things().find((x) => x.id === this.shown)!;
    return { label: thing.label, pages: thing.pages.map((p, i) => [String(i), p.label, p.icon ?? thing.icon]), items: thing.pages.map((p) => p.items), layers: thing.pages.map((p) => p.layer) };
  }
  exists(id: string): boolean { return id === 'home' || id in TOOLS || this.things().some((t) => t.id === id); }
  /** What G, R and S act on for the page that is showing. */
  get target(): string | undefined { const t = this.things().find((x) => x.id === this.shown); return t?.pages[this.page]?.target ?? t?.target; }
  get current(): string { return this.describe().pages[this.page]?.[0] ?? ''; }

  /** Without a page, it shows the menu of that part. */
  show(id: string, page?: string): void {
    this.shown = LIGHT && id === 'home' ? this.things()[0]!.id : id;
    const d = this.describe();
    this.page = page ? Math.max(0, d.pages.findIndex((p) => p[0] === page)) : d.pages.length === 1 || d.direct || LIGHT ? 0 : MENU;
    this.build();
  }
  /** The same, from a button on the screen itself. The focus stays on the screen. */
  private go(id: string, page?: string): void {
    const from = this.shown; this.show(id, page); this.host.turned();
    (this.root.querySelector<HTMLElement>(`[data-go="${LIGHT ? page ?? id : from}"]`) ?? this.root.querySelector<HTMLElement>('#panel-back, .tile'))?.focus({ preventScroll: true });
  }
  /** One level up: from a page to its menu, and from there to the first menu. */
  private back(): void { const d = this.describe(); if (this.page > 0 && d.direct) this.go(this.shown); else if (this.page !== MENU && d.pages.length > 1 && !d.direct) this.go(this.shown); else this.go('home'); }

  /** Rebuilds the screen: needed when the scale, the object or the page changes. */
  build(): void {
    if (LIGHT && this.shown === 'home') { this.show('home'); return; }
    const d = this.describe(), home = this.shown === 'home';
    this.page = Math.min(this.page, d.pages.length - 1);
    const menu = this.page === MENU, leaf = d.pages[this.page], items = menu ? undefined : d.items[this.page], knobs = items?.filter((i) => i.includes('.')) ?? [], deep = !LIGHT && !menu && d.pages.length > 1 && leaf![1] !== d.label;
    this.refreshers = [];
    this.root.dataset.shown = this.shown; this.root.dataset.page = menu ? 'menu' : leaf![0];
    const content = home ? this.home() : menu ? this.menu(d) : items ? this.knobs(items) : this.tool(leaf![0]);
    this.screen.replaceChildren(h('div', { class: LIGHT && settingsPage(this.shown) ? 'plate sides' : 'plate' }, h('header', { class: 'title' },
      ...(!LIGHT && !home && settingsPage(this.shown) ? [group('heads', key('', () => this.back(), { icon: 'back', id: 'panel-back', tip: 'Back' }), key('', () => this.go('home'), { icon: 'home', id: 'panel-home', tip: 'All settings' }))] : deep ? [group('heads', key('', () => this.back(), { icon: 'back', id: 'panel-back', tip: 'Back' }))] : []),
      deep ? h('h2', { class: 'deep' }, h('span', {}, d.label), h('b', { class: 'amber' }, leaf![1])) : h('h2', { class: 'display amber' }, d.label),
      // The pane of light shows the pages of a part beside its name, and the other parts at the left
      ...(LIGHT && d.pages.length > 1 ? [group('tabs', ...d.pages.map(([id, label], i) => { const b = key(label, () => this.go(this.shown, id), { tip: label, pressed: i === this.page }); b.classList.add('word'); b.dataset.go = id; return b; }))] : []),
      group('heads end', ...(knobs.length ? [key('', () => this.host.randomizeKnobs(knobs), { icon: 'dice', id: 'panel-dice', tip: 'Random values for this page' })] : []),
        key('', () => this.host.shut(), { icon: 'close', id: 'panel-shut', tip: 'Put the tablet away' }))), ...(LIGHT && settingsPage(this.shown) ? [this.nav()] : []),
    h('div', { class: items && items.length > 10 ? 'content dense' : 'content' }, ...content)));
    this.refresh();
  }
  /** A button of a menu, with a light for each layer it can switch off. */
  private tile(id: string, label: string, ic: string, tip: string, click: () => void, layers: string[] = []): HTMLElement {
    const lamps = layers.map((l) => { const e = h('i', { class: 'led', 'data-layer': l }); this.refreshers.push(() => e.classList.toggle('off', !isOn(this.host.recipe(), l))); return e; });
    const b = act(label, ic, tip, click); b.dataset.go = id;
    if (lamps.length) b.append(h('span', { class: 'leds' }, ...lamps));
    return b;
  }
  /** Every part, at the left of the pane of light. */
  private nav(): HTMLElement {
    const m = TOOLS.maths!, one = (id: string, label: string, ic: string, layers: string[] = []): HTMLElement => { const b = this.tile(id, label, ic, label, () => this.go(id), layers); if (id === this.shown) b.setAttribute('aria-current', 'true'); return b; };
    return h('nav', { class: 'nav', 'aria-label': 'Parts' }, ...this.things().map((t) => one(t.id, t.short ?? t.label, t.icon, t.pages.flatMap((p) => p.layer ?? []))), one('maths', m.label, m.icon));
  }
  /** What is out there, then how it is shown. */
  private home(): Node[] {
    const all = this.things(), m = TOOLS.maths!, thing = (t: Thing): HTMLElement => this.tile(t.id, t.short ?? t.label, t.icon, t.pages.length > 1 ? t.pages.map((p) => p.label).join(', ') : `Change ${t.label.toLowerCase()}`, () => this.go(t.id), t.pages.flatMap((p) => p.layer ?? []));
    return [h('span', { class: 'label' }, 'The place'), group('tiles', ...all.filter((t) => t.group === 'scene').map(thing)),
      h('span', { class: 'label' }, 'The picture'), group('tiles', ...all.filter((t) => t.group === 'picture').map(thing), this.tile('maths', m.label, m.icon, m.tip, () => this.go('maths')))];
  }
  private menu(d: { pages: Leaf[]; layers?: (string | undefined)[] }): Node[] {
    return [group('tiles', ...d.pages.map(([id, label, ic], i) => this.tile(id, label, ic!, label, () => this.go(this.shown, id), d.layers?.[i] ? [d.layers[i]!] : [])))];
  }
  /** Copies the current values into the existing widgets. Cheap enough to run on every change. */
  refresh(): void { for (const f of this.refreshers) f(); }

  private use(w: Widget): HTMLElement { this.refreshers.push(w.refresh); return w.el; }
  /** One row for each setting. Colours share theirs. A dash in the list leaves a gap. */
  private knobs(items: string[]): Node[] {
    const out: HTMLElement[] = [];
    let part: HTMLElement | null = null, colours: HTMLElement | null = null;
    const put = (el: HTMLElement): void => { colours = null; if (!part) { part = h('div', { class: 'part' }); out.push(part); } part.append(el); };
    for (const item of items) {
      if (item === '-') { part = colours = null; continue; }
      if (item === '!pad') { out.push(this.use(lightPad(this.host))); continue; }
      if (item === '!sets') { part = null; out.push(...this.colorSets()); continue; }
      if (item === '!gif') { part = null; out.push(this.gifNote()); continue; }
      if (item === '!saver') { part = null; out.push(h('div', { class: 'offer' }, key('Screensaver', () => this.host.saver(), { id: 'saver', tip: 'Full screen, with the camera moving' }), h('p', { class: 'hint' }, 'Full screen, no panels, always moving. Click or press Escape to leave.'))); continue; }
      if (item.startsWith('!')) { put(this.use(layerSwitch(this.host, item.slice(1)))); continue; }
      const [sk, k] = item.split('.') as [string, string], w = this.use(knob(this.host, sk, k));
      if (SCHEMA[sk]!.params[k]!.kind !== 'color') { put(w); continue; }
      if (!colours) { const box = h('div', { class: 'colours' }); put(box); colours = box; }
      (colours as HTMLElement).append(w);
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
    return [h('span', { class: 'label' }, 'Colour sets, for the whole scene'), group('sets', ...COLOR_SETS.map(([name, colors]) => {
      const b = key(name, () => this.host.colorSet(colors), { tip: `Colour everything with ${name}` });
      b.prepend(h('span', { class: 'swatch' }, ...colors.map((c) => h('i', { style: `background:${c}` }))));
      return b;
    }))];
  }

  private tool(id: string): Node[] {
    return ({ card: () => this.card(), about: () => this.about(), presets: () => this.presets(), maths: () => this.maths(), yaml: () => this.yaml(), reference: () => this.reference(), share: () => this.share(), import: () => this.import(), random: () => this.random(), help: () => this.help() } as Record<string, () => Node[]>)[id]!();
  }

  /** The planet of the day. */
  private daily(): Node[] {
    const day = dayOf(), { text, recipe } = daily(day), f = facts(recipe), pic = this.host.thumb(recipe, 256);
    if (pic) pic.className = 'pic';
    return [h('div', { class: 'daily' }, h('div', { class: 'frame' }, pic ?? ''),
      h('div', { class: 'about' }, h('span', { class: 'hint' }, longDay(day)), h('b', { class: 'amber', id: 'day-name' }, recipe.name), h('span', {}, f.kind), h('div', { class: 'part' }, ...f.rows.slice(0, 5).map(([k, v]) => h('p', { class: 'fact' }, h('span', {}, k), v))))),
    h('div', { class: 'keys' }, key('Open it', () => this.host.loadPreset(text), { skin: 'main', id: 'day-open', tip: 'Load this planet' }), key('Copy link', () => this.host.copyDay(day), { icon: 'link', id: 'day-link', tip: 'Copy a link to this day' }))];
  }

  private presets(): Node[] {
    const grid = h('div', { class: 'presets' }), show = (kind: Kind | 'daily'): void => {
      this.kind = kind; kinds.show(kind);
      // In a low window the kinds are one long row: keep the chosen one in the middle
      const on = kinds.el.querySelector<HTMLElement>('[aria-pressed=true]'); if (on) kinds.el.scrollLeft = on.offsetLeft - kinds.el.offsetLeft - (kinds.el.clientWidth - on.offsetWidth) / 2;
      grid.className = kind === 'daily' ? 'today' : 'presets';
      if (kind === 'daily') grid.replaceChildren(...this.daily()); else grid.replaceChildren(...presetsOf(kind).map((p) => h('button', { type: 'button', 'data-tip': p.about || `Load ${p.name}`, click: () => this.host.loadPreset(p.text) },
        h('span', { class: 'shot' }, h('img', { src: `./thumbs/${p.id}.png`, alt: '', width: 160, height: 160, loading: 'lazy' })), h('span', { class: 'name' }, p.name))));
    }, kinds = choice<Kind | 'daily'>('Kind of preset', [['daily', 'Daily', 'One planet a day, the same for everyone'], ...KINDS], (k) => { show(k); this.host.turned(); });
    kinds.el.classList.add('kinds');
    kinds.el.addEventListener('wheel', (e) => { if (kinds.el.scrollWidth > kinds.el.clientWidth + 6 && !e.deltaX) { e.preventDefault(); kinds.el.scrollLeft += e.deltaY; } }, { passive: false });
    show(this.kind);
    return [kinds.el, grid];
  }

  private card(): Node[] {
    const box = h('div', { class: 'shot card' });
    let seen = '', wait = 0, made: HTMLCanvasElement | null = null, last = 0, opened = 0;
    const draw = (): void => { if (!box.isConnected) return; made = this.host.card(); if (made) { made.className = 'pic'; box.replaceChildren(made); } else seen = ''; };
    this.refreshers.push(() => { const t = this.host.text(); if (t !== seen) { seen = t; clearTimeout(wait); wait = window.setTimeout(draw, box.firstChild ? 250 : 0); } });
    // The drawing of the place turns slowly, here and on the large card. On the large one the picture moves too
    const large = h('canvas', { class: 'large', width: 1200, height: 630 }), view = h('dialog', { id: 'big-card', 'aria-label': 'ID card', click: () => view.close() }, large, key('Close', () => view.close(), { icon: 'close', id: 'card-close' }));
    view.addEventListener('keydown', (e) => e.stopPropagation()); // Escape closes the card, and nothing under it
    view.addEventListener('close', () => view.remove());
    const run = (now: number): void => {
      if (!box.isConnected) { view.remove(); return; }
      requestAnimationFrame(run);
      if (!made || now - last < (view.open ? 40 : 66) || document.hidden || (still.matches && last)) return;
      last = now; turnScope(made, this.host.recipe(), (now / 12000) % 1);
      if (view.open) { large.getContext('2d')!.drawImage(made, 0, 0); if (!still.matches) this.host.moveCard(large, (now - opened) / 1000); }
    };
    requestAnimationFrame(run);
    const enlarge = (): void => {
      if (!made) return;
      // Above its own size the card grows in halves, which keeps every pixel square
      const fit = Math.min((innerWidth - 24) / 1200, (innerHeight - 96) / 630), k = fit >= 1 ? Math.floor(fit * 2) / 2 : fit;
      large.style.width = `${Math.round(1200 * k)}px`; large.style.imageRendering = fit >= 1 ? 'pixelated' : 'auto';
      large.getContext('2d')!.drawImage(made, 0, 0); opened = performance.now(); document.body.append(view); view.showModal();
    };
    const name = `${this.host.recipe().name} card`, give = (how: 'save' | 'copy') => (): void => { if (made) this.host.give(made, name, how); };
    return [box, group('tiles', act('PNG', 'save', 'Save the card as an image, 1200 × 630 pixels', give('save'), { id: 'card-save', lead: true }), act('GIF', 'film', 'Save the card with a moving picture, at half the size', () => this.host.save('card'), { id: 'card-gif', job: 'card' }),
      act('Copy', 'copy', 'Copy the card as an image', give('copy'), { id: 'card-copy' }), act('Enlarge', 'maximize', 'See the card as large as the screen allows', enlarge, { id: 'card-large' }))];
  }

  private about(): Node[] {
    const link = (text: string, href: string): HTMLElement => h('a', { href, target: '_blank', rel: 'noopener' }, text);
    return [h('p', {}, `Dithersky ${__VERSION__}`), h('p', { class: 'hint' }, 'Planets, nebulae and galaxies from maths and shaders. Made by Noapoleon. The pictures you make are yours.'),
      h('div', { class: 'keys' }, key('Star on GitHub', () => window.open(REPO, '_blank', 'noopener'), { id: 'star' })),
      h('p', {}, link('Report a problem', `${REPO}/issues`)), h('p', {}, link('License: PolyForm Noncommercial', `${REPO}/blob/main/LICENSE`)), h('p', {}, link('Fonts and libraries', './licenses.txt'))];
  }


  private maths(): Node[] {
    const r = this.host.recipe();
    const editor = (id: string, label: string, sig: string, help: string, get: () => string, set: (v: string) => void): HTMLElement => {
      const area = h('textarea', { id: `f-${id}`, rows: 2, spellcheck: 'false', 'aria-describedby': `h-${id} e-${id}`, input: () => set(area.value), change: () => this.host.commit() });
      const err = h('p', { class: 'error-text', id: `e-${id}` }), lamp = h('i', { class: 'led' });
      this.refreshers.push(() => {
        if (document.activeElement !== area) area.value = get();
        const e = this.host.errors().find((x) => x.fn === id);
        err.textContent = e?.message ?? ''; lamp.classList.toggle('bad', !!e);
        area.setAttribute('aria-invalid', String(!!e));
      });
      return h('div', { class: 'fn' }, h('label', { for: `f-${id}` }, lamp, label, h('code', {}, sig)), h('p', { id: `h-${id}`, class: 'hint' }, help), h('div', { class: 'glass' }, area), err);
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
    return [h('p', { class: 'hint' }, 'This is the whole picture. The controls edit it, and it edits the controls. Anything you leave out uses its default.'), h('div', { class: 'glass' }, area), msg,
      h('div', { class: 'keys' }, key('Open file', () => this.host.openFile()), key('Save file', () => this.host.saveFile()), key('Copy YAML', () => this.host.copy('yaml')))];
  }

  private share(): Node[] {
    const copy = (kind: 'link' | 'string' | 'yaml', label: string, ic: string, tip: string): HTMLElement => act(label, ic, tip, () => this.host.copy(kind), { id: `copy-${kind}`, lead: kind === 'link' });
    return [h('span', { class: 'label' }, 'Copy'), group('tiles', copy('link', 'Link', 'link', 'A link that opens this picture here'), copy('string', 'String', 'text', 'The whole recipe as one short piece of text, to paste in Import'), copy('yaml', 'YAML', 'lines', 'The recipe as text you can read and edit')),
      h('span', { class: 'label' }, 'File'), group('tiles', act('Save', 'save', 'Save the recipe as a YAML file', () => this.host.saveFile(), { id: 'save-file' }), act('Import', 'load', 'Load a link, a string, YAML or a file', () => this.go('share', 'import'), { id: 'open-import' }))];
  }
  private import(): Node[] {
    const area = h('textarea', { id: 'import', spellcheck: 'false', rows: 7, 'aria-label': 'Paste a recipe', placeholder: 'Paste a link, a string or YAML' }), msg = h('p', { class: 'error-text', role: 'alert' });
    return [h('p', { class: 'hint' }, 'This replaces the current picture. Undo brings it back.'), h('div', { class: 'glass' }, area), msg,
      h('div', { class: 'keys' }, key('Load', () => void this.host.importText(area.value).then((e) => { msg.textContent = e ?? ''; }), { skin: 'main', id: 'import-load' }), key('Open file', () => this.host.openFile()))];
  }

  private random(): Node[] {
    const scale = this.host.recipe().scale, has = (section: string): boolean => SCHEMA[section]?.scales?.includes(scale) ?? true;
    const only = ASPECT_LABELS.filter(([a]) => has(ASPECT_LOOK[a][1]));
    return [h('span', { class: 'label' }, 'A new place'), group('tiles', act('All', 'dice', 'A completely new object, of any type', () => this.host.randomAll(), { id: 'random-all', lead: true }),
      act('Remix', 'gift', 'New everything, but the same type, camera and style', () => this.host.randomize(SURPRISE), { id: 'random-surprise' }), act('Seed', 'number', 'The same settings with a new seed', () => this.host.randomSeed(), { id: 'random-seed' })),
      h('span', { class: 'label' }, 'Only change'), group('tiles', ...only.map(([a, label, tip]) => act(label, ASPECT_LOOK[a][0], tip, () => this.host.randomize([a]), { id: `random-${a}` })))];
  }
}
