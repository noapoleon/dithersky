// Demo: the interface as a cockpit. Screens on arms in the corners, keys under them, and nothing in the middle.
// The metal is pixel art that art/cockpit.py renders from a low-poly model. layout.json says where every screen and key is.
import './hull.css';
import layout from './hull/layout.json';
import tl from './hull/tl.png'; import tr from './hull/tr.png'; import tc from './hull/tc.png'; import bl from './hull/bl.png'; import br from './hull/br.png'; import bc from './hull/bc.png'; import tablet from './hull/tablet.png';
import trDown from './hull/tr-down.png'; import blDown from './hull/bl-down.png'; import brDown from './hull/br-down.png'; import bcDown from './hull/bc-down.png';
import { h } from './dom.ts';
import { facts } from './facts.ts';
import { ART, bare, icon, snugTimeline } from './metal.ts';
import { knob, type Widget } from './controls-ui.ts';
import { thingsFor } from './layout.ts';
import { TOOLS } from './ui.ts';
import type { PanelHost } from './ui.ts';
import type { Scale } from './schema.ts';

/** It needs a large window. A smaller one, or `?console` in the address, gets the console. */
export const fitsCockpit = (): boolean => innerWidth >= 1380 && innerHeight >= 740 && !new URLSearchParams(location.search).has('console');
export const COCKPIT = fitsCockpit();

type Part = keyof typeof layout;
const UP: Record<Part, string> = { tl, tr, tc, bl, br, bc, tablet }, DOWN: Partial<Record<Part, string>> = { tr: trDown, bl: blDown, br: brDown, bc: bcDown };
/** The size the parts were drawn for, in art pixels. */
const W = 480, H = 300;
type Box = readonly number[];
const px = (n: number): string => `${n * ART}px`;
const place = (el: HTMLElement, [x, y, w, hh]: Box): void => { Object.assign(el.style, { left: px(x!), top: px(y!), width: px(w!), height: px(hh!) }); };

export interface HullParts {
  deck: HTMLElement; main: HTMLElement; host: PanelHost; open(id: string): void;
  dialKeys: HTMLButtonElement[]; dialRange: HTMLInputElement; glyphs: Record<Scale, string>; timeline: HTMLElement; play: HTMLButtonElement; photoKey: HTMLButtonElement;
}
/** What the small screen at the right can turn. */
const VIEW: Record<string, string[]> = { ground: ['ground.altitude', 'ground.wide', 'ground.heading', 'ground.look'], other: ['camera.distance', 'camera.yaw', 'camera.pitch', 'camera.roll'] };
const SHORT: Record<string, string> = { 'camera.distance': 'Zoom', 'camera.yaw': 'Turn', 'camera.pitch': 'Tilt', 'camera.roll': 'Roll', 'ground.altitude': 'Height', 'ground.wide': 'Lens', 'ground.heading': 'Turn', 'ground.look': 'Tilt' };

export class Hull {
  private q: HullParts;
  private el = {} as Record<Part, HTMLElement>;
  private list = h('div', { class: 'facts' });
  private tiles = h('div', { class: 'places' });
  private view = h('div', { class: 'dials' });
  private name = h('div', { class: 'typename', 'aria-hidden': 'true' });
  private widgets: Widget[] = [];
  private scale = '';

  constructor(q: HullParts) {
    this.q = q;
    document.body.classList.add('cockpit');
    for (const p of ['tl', 'tc', 'tr', 'bc', 'bl', 'br'] as const) {
      const el = this.el[p] = h('div', { class: `hull hull-${p}` }), [, , w, hh] = layout[p].box as Box;
      el.style.width = px(w!); el.style.height = px(hh!); el.style.backgroundImage = `url(${UP[p]})`; q.deck.append(el);
    }
    const $ = <T extends HTMLElement>(s: string): T => document.querySelector(s) as T;

    // Top left: what this place is, and the help for whatever you point at
    const readout = $('#readout'); this.plain(readout); this.screen('tl', 'facts', readout); readout.querySelector('#kind')!.after(this.list);

    // Top middle: the type of place. A metal cap slides over the icons
    q.dialKeys.forEach((b, i) => { b.dataset.name = b.textContent!; b.setAttribute('aria-label', b.textContent!); b.replaceChildren(icon(q.glyphs[b.dataset.scale as Scale], true)); b.removeAttribute('style'); b.className = 'type'; b.style.left = px(4 + i * 14); });
    this.screen('tc', 'types', h('div', { class: 'types' }, ...q.dialKeys, q.dialRange)); this.el.tc.append(this.name);

    // Top right: music
    const tune = $('.tune'), kinds = $('#player .kinds'), rail = $<HTMLInputElement>('#player .rail');
    this.plain(tune); for (const b of kinds.querySelectorAll<HTMLElement>('button')) { this.plain(b); b.className = 'c word'; }
    this.screen('tr', 'music', h('div', { class: 'radio' }, tune, kinds));
    this.key('tr', 'music-play', $('#music-play')); this.key('tr', 'music-next', $('#music-next')); this.key('tr', 'music-mute', $('#sound'));
    rail.classList.replace('rail', 'meter'); this.put('tr', 'volume', rail, 'volume');

    // Bottom left: the parts of this place on the screen, and what goes for the whole picture on the keys
    this.screen('bl', 'place', this.tiles);
    const tool = (id: string, name: string, ic: string, tip: string, label = true): HTMLButtonElement => { const b = h('button', { type: 'button', id: `open-${id}`, 'data-tool': id, 'aria-label': name, 'aria-pressed': 'false', 'data-tip': tip, click: () => q.open(id) }, icon(ic, true), ...(label ? [h('span', {}, name)] : [])); document.getElementById(b.id)?.remove(); return b; };
    this.key('bl', 'open-style', tool('style', 'Style', 'style', 'Pixels, palette and tone'));
    this.key('bl', 'open-motion', tool('animation', 'Motion', 'motion', 'What moves, and how fast'));
    for (const id of ['presets', 'random'] as const) this.key('bl', `open-${id}`, tool(id, TOOLS[id]!.label, TOOLS[id]!.icon, TOOLS[id]!.tip));

    // Bottom right: the camera on the screen, and what leaves the cockpit on the keys
    this.screen('br', 'view', this.view);
    q.photoKey.querySelector('span')!.textContent = 'Photo'; this.key('br', 'open-photo', q.photoKey);
    this.key('br', 'undo', $('#undo')); this.key('br', 'redo', $('#redo'));
    for (const id of ['card', 'share', 'help', 'maths'] as const) this.key('br', id, tool(id, TOOLS[id]!.label, TOOLS[id]!.icon, TOOLS[id]!.tip, false));
    this.key('br', 'github', $('#github')); this.key('br', 'hide', $('#hide'));

    // Bottom middle: time
    this.key('bc', 'play', q.play); this.put('bc', 'time', q.timeline, 'time');

    // The tablet comes up behind all of it
    const t = layout.tablet, [x, y, w, hh] = t.slots.page as Box, [, , tw, th] = t.box as Box;
    q.main.style.cssText = `width:${px(tw!)};height:${px(th!)};padding:${px(y!)} ${px(tw! - x! - w!)} ${px(th! - y! - hh!)} ${px(x!)};background:url(${UP.tablet}) 0 0 / 100% 100% no-repeat;image-rendering:pixelated`;
    for (const s of ['#controls', '#info', '#sign', '#plate', '#rails']) $(s).classList.add('stowed');
    this.place();
  }

  /** Takes the drawn look off a control. Here its metal is part of the picture. */
  private plain(el: HTMLElement): void { bare(el); el.removeAttribute('style'); }
  private put(p: Part, slot: string, el: HTMLElement, cls: string): HTMLElement {
    const box = (layout[p].slots as Record<string, Box>)[slot]!, s = h('div', { class: `slot slot-${cls}` }, el); place(s, box); this.el[p].append(s); return s;
  }
  private screen(p: Part, slot: string, el: HTMLElement): void { this.put(p, slot, el, 'screen').classList.add('tube'); }
  /** A key shows the picture of its part with every key pressed, cut to its own size. */
  private key(p: Part, slot: string, b: HTMLButtonElement): void {
    const box = (layout[p].slots as Record<string, Box>)[slot]!, [, , w, hh] = layout[p].box as Box;
    this.plain(b); b.className = 'cap3'; place(b, box); b.style.setProperty('--down', `url(${DOWN[p]})`); b.style.backgroundSize = `${px(w!)} ${px(hh!)}`; b.style.backgroundPosition = `${-box[0]! * ART}px ${-box[1]! * ART}px`;
    this.el[p].append(b);
  }

  /** Keeps every part at its own edge of the window, on whole art pixels. */
  place(): void {
    const w = innerWidth, hh = innerHeight, mid = Math.round((w / ART - W) / 2);
    for (const [p, el] of Object.entries(this.el) as [Part, HTMLElement][]) {
      const [x, y, bw, bh] = layout[p].box as Box;
      el.style.left = p[1] === 'l' ? px(x!) : p[1] === 'r' ? `${w - (W - x!) * ART}px` : px(mid + x!);
      el.style.top = p[0] === 't' ? px(y!) : `${hh - (H - y!) * ART}px`;
      el.style.setProperty('--away', p[0] === 't' ? px(-(y! + bh!)) : px(H - y!)); void bw;
    }
    const [x, y] = layout.tablet.box as Box; this.q.main.style.left = px(mid + x!); this.q.main.style.top = `${hh - (H - y!) * ART}px`;
    const time = this.q.timeline; time.style.width = `${snugTimeline((layout.bc.slots.time as Box)[2]! * ART)}px`;
  }

  /** Called on every change of the recipe. */
  refresh(): void {
    const r = this.q.host.recipe(), f = facts(r), s = r.scale;
    const rows = f.rows.slice(0, 3); this.list.replaceChildren(...rows.map(([a, b]) => h('div', {}, h('span', {}, a), h('b', {}, b))));
    if (s !== this.scale) {
      this.scale = s;
      const all = thingsFor(s).filter((t) => t.group === 'scene'); this.tiles.dataset.n = String(all.length);
      this.tiles.replaceChildren(...all.map((t) => h('button', { type: 'button', class: 'spot2', 'data-tool': t.id, 'aria-pressed': 'false', 'data-tip': t.pages.length > 1 ? t.pages.map((p) => p.label).join(', ') : `Change ${t.label.toLowerCase()}`, click: () => this.q.open(t.id) }, icon(t.icon, true), h('span', {}, t.short ?? t.label))));
      const items = VIEW[s] ?? VIEW.other!; this.widgets = items.map((i) => { const [a, b] = i.split('.') as [string, string], k = knob(this.q.host, a, b); k.el.querySelector('label')!.textContent = SHORT[i]!; const range = k.el.querySelector<HTMLInputElement>('[type=range]')!; range.classList.replace('rail', 'meter'); range.id = `v-${range.id}`; k.el.querySelector('label')!.htmlFor = range.id; return k; });
      this.view.replaceChildren(...this.widgets.map((k) => k.el));
      const i = this.q.dialKeys.findIndex((b) => b.dataset.scale === s); this.name.textContent = this.q.dialKeys[i]!.dataset.name!; this.name.style.left = px((layout.tc.slots.types as Box)[0]! + 4 + i * 14 + 7);
    }
    for (const k of this.widgets) k.refresh();
  }
}
