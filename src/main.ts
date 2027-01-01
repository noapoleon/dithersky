import { DIAL, FUNCTIONS, SCHEMA, type Recipe, type Scale, type Value } from './schema.ts';
import { docText, loopsToClose, parseRecipe, setInDoc, type Parsed } from './recipe.ts';
import { encodeLink, readImport, readLink, readYAML, stamp } from './link.ts';
import { CompileError, Renderer, type ShaderError } from './renderer.ts';
import { attachControls, targetsFor } from './controls.ts';
import { download, encodeGIF, exportPNG, slug } from './export.ts';
import { Panel, TOOLS, settingsPage } from './ui.ts';
import { BASES, PRESETS } from './presets.ts';
import { heldView, screenView, uvOnScreen, type View } from './view.ts';
import { Cabin, fitRows } from './cabin.ts';
import { facts } from './facts.ts';
import { glow } from './glow.ts';
import { attachFlicker } from './flicker.ts';
import { attachSounds, soundOn } from './sound.ts';
import { Photo } from './photo.ts';
import { thingsFor } from './layout.ts';
import { group, h, key } from './dom.ts';
import { ART, CELL, CELL0, cells, dots, icon, installSprites, skin, snugTimeline } from './metal.ts';
import { newSeed, randomRecipe, randomize, randomizeSections } from './random.ts';
import { applyColors } from './colors.ts';
import { Sign, rods } from './sign.ts';
import { tune } from './music.ts';
import { cardFrame, drawCard, movePicture } from './card.ts';
import { daily, dayOf, isDay, longDay } from './daily.ts';
import { encodeVideo } from './video.ts';
import { drawSheet } from './sheet.ts';
import { LIGHT } from './mode.ts';
import { Light } from './light.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const STORE = 'celestial-recipe';
const viewport = $('viewport'), canvas = $<HTMLCanvasElement>('canvas');
const narrow = matchMedia('(max-width: 999px)'), still = matchMedia('(prefers-reduced-motion: reduce)');

let state: Parsed = parseRecipe(PRESETS[0]!.text);
let text = PRESETS[0]!.text;       // what the YAML tab shows; may be mid-edit and invalid
let lastGood: Recipe = state.recipe; // last recipe whose shader compiled
let errors: ShaderError[] = [], problems: string[] = [];
let selected = 'body', time = 0, playing = false, busy = false;
let history: string[] = [], future: string[] = [], committed = '';

// ---------------------------------------------------------------- messages
let toastTimer = 0;
function toast(msg: string, error = false): void {
  const el = $('toast');
  el.textContent = msg; el.classList.toggle('error', error); el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, error ? 7000 : 2500);
}

let renderer: Renderer;
try {
  renderer = new Renderer(canvas);
} catch (e) {
  // Without WebGL 2 there is nothing to draw with, so show what it would look like
  document.body.append(h('div', { id: 'nogl' }, h('img', { src: './preview.png', alt: 'A pixel art planet made with Dithersky' }), h('p', {}, `${(e as Error).message} Dithersky needs it to draw. Try a recent Firefox, Chrome, Edge or Safari, or turn on graphics acceleration.`)));
  throw e;
}

// --------------------------------------------------------------- rendering
const PLAY_FPS = 30, DRAG_FPS = 60;
let queued = false, settle = 0, lastFrame = 0, drawnAt = 0;
/** Quick frame now, then an antialiased one once things stop moving. */
function draw(): void {
  delete canvas.dataset.ready;
  if (!queued) { queued = true; requestAnimationFrame(frame); }
}
/** What is on screen: the recipe, with a slow orbit added for the screensaver if its camera stands still. */
let saving = false;
function live(): Recipe {
  const r = state.recipe, an = r.values.animation!;
  return saving && an.camera === 'still' ? { ...r, values: { ...r.values, animation: { ...an, camera: 'orbit', cameraSpeed: 0.05 } } } : r;
}
function paint(aa: number): void {
  view = layoutView();
  drawnView = JSON.stringify(view);
  const opts = { time, aa, view };
  try {
    renderer.render(live(), opts);
    lastGood = state.recipe;
    if (errors.length) { errors = []; panel.refresh(); }
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    errors = e.errors;
    panel.refresh();
    // Keep the last working maths, but still follow the sliders
    try { renderer.render({ ...state.recipe, functions: lastGood.functions, helpers: lastGood.helpers }, opts); } catch { /* keep the old picture */ }
  }
  canvas.style.width = `${canvas.width / view.dpr}px`; canvas.style.height = `${canvas.height / view.dpr}px`;
  photo.place(view);
}
function frame(now: number): void {
  queued = false;
  if (busy) return;
  // Exports run at 5-30 fps, so previewing faster only burns power
  if (now - drawnAt < (playing ? 1000 / PLAY_FPS : 1000 / DRAG_FPS) - 3) { queued = true; requestAnimationFrame(frame); return; }
  drawnAt = now;
  if (playing) {
    const dur = (state.recipe.values.animation!.duration as number) * 1000;
    time = (time + Math.min(now - lastFrame, 100) / dur) % (loopsToClose(live()) ?? 1000);
    lastFrame = now;
    $<HTMLInputElement>('time').value = String(time % 1);
    fillTime();
  }
  paint(1);
  clearTimeout(settle);
  if (playing) draw();
  else if (state.recipe.values.style!.pixel === 1) settle = window.setTimeout(() => { if (!busy && !playing) { paint(2); canvas.dataset.ready = 'yes'; } }, 180);
  else canvas.dataset.ready = 'yes'; // the thumbnail script waits for this
}

// ------------------------------------------------------------ what is on screen
let view!: View;
let drawnView = '', glide = { x: 0, y: 0 };
/** Fits the picture above the console. In photo mode the whole frame has to be visible. */
function layoutView(): View {
  const W = innerWidth, H = innerHeight, screen = { w: W, h: H, dpr: devicePixelRatio || 1 };
  if (photo.held) return heldView(state.recipe, photo.held);
  if (photo.active) {
    const m = narrow.matches ? 12 : 28, area = { x: m, y: m, w: W - 2 * m, h: Math.max(80, H - $('photo').offsetHeight - 2 * m) };
    return screenView(state.recipe, screen, area, { x: W / 2 + glide.x, y: area.y + area.h / 2 + glide.y });
  }
  const open = cabin.aside(), deck = standing() * cabin.out('deck');
  let x = W / 2, y = (H - deck) / 2;
  // Step aside for the settings, so the subject stays in sight. Every panel counts as the same size,
  // so going from one to the next leaves the view where it is.
  const m = $('main');
  if (LIGHT) y += ((m.offsetTop + (narrow.matches ? 0 : 96)) / 2 - y) * open; // above the pane
  else if (narrow.matches) y += (m.offsetTop / 2 - y) * open;
  else { const from = m.offsetLeft + m.offsetWidth; x += (Math.min((from + W) / 2, Math.max(from + 190, (from + W - 305) / 2)) - x) * open; } // between the tablet and the signs
  return screenView(state.recipe, screen, { x: 0, y: 0, w: W, h: H }, { x: x + glide.x, y: Math.max(y, 72) + glide.y });
}
function follow(): void {
  view = layoutView();
  if (JSON.stringify(view) !== drawnView) draw();
}
/** Moves the view smoothly from where the frame was to where it belongs. */
function settleView(): void {
  const from = { x: (view.ox + view.fw / 2) * (view.cell / view.dpr), y: (view.gridH - view.oy - view.fh / 2) * (view.cell / view.dpr) };
  glide = { x: 0, y: 0 };
  const to = layoutView(), s = to.cell / to.dpr, d = { x: from.x - (to.ox + to.fw / 2) * s, y: from.y - (to.gridH - to.oy - to.fh / 2) * s }, t0 = performance.now();
  const run = (now: number): void => {
    const k = photo.held ? 1 : Math.min(1, (now - t0) / 260), e = (1 - k) ** 3;
    glide = { x: d.x * e, y: d.y * e };
    if (k >= 1) glide = { x: 0, y: 0 };
    follow();
    if (k < 1) requestAnimationFrame(run);
  };
  if (still.matches) follow(); else run(t0);
}
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('The graphics driver reset. This formula may be too heavy.', true); });
canvas.addEventListener('webglcontextrestored', () => { renderer.init(); draw(); });

// ------------------------------------------------------------------- state
let saveTimer = 0;
function changed(rebuild = false): void {
  if (rebuild) { chrome(); panel.build(); } else panel.refresh();
  photo.refresh();
  glow($('deck'), $('photo'));
  draw();
}
function set(path: string[], value: Value): void {
  setInDoc(state.doc, path, value);
  text = docText(state.doc);
  const r = state.recipe;
  if (path[0] === 'functions') state.recipe = { ...r, functions: { ...r.functions, [path[1]!]: String(value).trim() ? String(value) : FUNCTIONS[path[1]!]!.def } };
  else if (path[0] === 'helpers') state.recipe = { ...r, helpers: String(value) };
  else if (path[0] === 'seed') r.seed = value as number;
  else r.values[path[0]!]![path[1]!] = value;
  problems = [];
  changed();
}
/** Applies YAML text. Returns false, and changes nothing but the text, when it does not parse. */
function setText(next: string, rebuild = false): boolean {
  text = next;
  const before = state.recipe.scale;
  try {
    state = parseRecipe(next);
    problems = state.warnings;
  } catch (e) {
    problems = [(e as Error).message];
    panel.refresh();
    return false;
  }
  if (rebuild || state.recipe.scale !== before) {
    chrome();
    if (panel.current === 'yaml' && !rebuild) panel.refresh(); else panel.build(); // do not steal focus while typing
    photo.refresh();
    draw();
  } else changed();
  return true;
}
/** One undo step. */
function commit(): void {
  if (text === committed) return;
  display();
  history.push(committed); future = [];
  if (history.length > 200) history.shift();
  committed = text;
  buttons();
  remember();
}
const buttons = (): void => { $<HTMLButtonElement>('undo').disabled = !history.length; $<HTMLButtonElement>('redo').disabled = !future.length; };
function remember(): void {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { try { localStorage.setItem(STORE, text); } catch { /* private mode */ } }, 300);
}
function step(from: string[], to: string[]): void {
  const prev = from.pop();
  if (prev === undefined) return;
  to.push(committed); committed = prev;
  (document.activeElement as HTMLElement | null)?.blur(); // so a focused editor also shows the old text
  setText(prev, true);
  display(); buttons(); remember();
}
function load(next: string): void {
  if (setText(next, true)) { commit(); if (problems.length) toast(problems[0]!, true); }
  else toast(`Could not read this recipe. ${problems[0]}`, true);
}
/** Changes the recipe through its YAML, as one undo step. */
function edit(change: () => void): void { change(); setText(docText(state.doc), true); commit(); }

/** YAML from outside, which may come from another version. */
function loadFile(yaml: string): void { try { load(readYAML(yaml)); } catch (e) { toast(`Could not read this recipe. ${(e as Error).message}`, true); } }
function openFile(): void {
  const input = h('input', { type: 'file', accept: '.yaml,.yml,.json', change: async () => {
    const f = input.files?.[0];
    if (f) loadFile(await f.text());
  } });
  input.click();
}
const saveFile = (): void => download(new Blob([stamp(text)], { type: 'text/yaml' }), `${slug(state.recipe.name)}.yaml`);

// ------------------------------------------------------------------ copying
async function copy(kind: 'link' | 'yaml' | 'string'): Promise<void> {
  let packed = '';
  try { if (kind !== 'yaml') packed = await encodeLink(text, BASES); } catch { toast('Fix the recipe first, then copy it.', true); return; }
  // An untouched preset has a page of its own, which gives the link its ID card as a preview
  const url = packed.includes('=') ? `${location.origin}${location.pathname}#${packed}` : new URL(`./${packed}/`, location.origin + location.pathname).href;
  const done = { link: 'Link copied. It holds the whole recipe.', yaml: 'YAML copied.', string: 'String copied. Paste it in Share, Import.' }[kind];
  try { await navigator.clipboard.writeText(kind === 'yaml' ? stamp(text) : kind === 'string' ? packed : url); toast(done); } catch {
    if (kind === 'link') { replaceURL(url); toast('Copy the link from the address bar.'); } else toast('The browser blocked copying. Use Save file instead.', true);
  }
}
const replaceURL = (url: string): void => window.history.replaceState(null, '', url);
async function importText(input: string): Promise<string | null> {
  try { const next = await readImport(input, BASES); parseRecipe(next); load(next); if (!problems.length) toast(`Loaded ${state.recipe.name}`); return null; } catch (e) { return (e as Error).message; }
}

// ------------------------------------------------------------------- panels
installSprites();
let ready = false; // set once there is a view to follow
const host = { recipe: () => state.recipe, set, commit };
const panel = new Panel($('main'), {
  ...host, text: () => text, errors: () => errors, problems: () => problems, setText, loadPreset: load, openFile, saveFile, copy: (k) => void copy(k), importText,
  colorSet: (c) => edit(() => applyColors(state.doc, state.recipe, c)),
  turned: () => { note(); selected = panel.target ?? selected; marks(); cabin.start(); },
  randomAll: () => load(randomRecipe(state.recipe)),
  randomize: (a) => edit(() => randomize(state.doc, state.recipe, a)),
  randomizeKnobs: (paths) => edit(() => randomizeSections(state.doc, state.recipe, paths)),
  randomSeed: () => { set(['seed'], newSeed()); commit(); },
  thumb: (r, n) => {
    if (busy) return null;
    const s = structuredClone(r), k = 1024 / n, c = h('canvas', { width: n, height: n });
    s.values.canvas!.width = s.values.canvas!.height = n; s.values.style!.pixel = Math.max(1, Math.round((s.values.style!.pixel as number) / k));
    renderer.render(s, { time: 0 });
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(renderer.read().data.buffer), n, n), 0, 0);
    return c;
  },
  copyDay: (day) => { const url = `${location.origin}${location.pathname}#day=${day}`; navigator.clipboard.writeText(url).then(() => toast('Link copied.'), () => { replaceURL(url); toast('Copy the link from the address bar.'); }); },
  shut: () => shut(), saver: () => saver(), save: (k) => void run(k),
  card: () => { if (busy || errors.length) return null; const day = dayOf(); return drawCard(renderer, state.recipe, time, text === daily(day).text ? longDay(day) : undefined); },
  moveCard: (c, seconds) => { if (!busy && !errors.length) movePicture(c, renderer, state.recipe, (time + seconds / (state.recipe.values.animation!.duration as number)) % (loopsToClose(state.recipe) ?? 1000)); },
  give: (c, name, how) => void give(c, name, how),
});
async function give(c: HTMLCanvasElement, name: string, how: 'save' | 'copy'): Promise<void> {
  const blob = new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The browser could not make the image.'))), 'image/png'));
  try {
    if (how === 'save') { download(await blob, `${slug(name)}.png`); toast('Card saved.'); } else { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Image copied.'); }
  } catch { toast(how === 'copy' ? 'The browser blocked copying. Save the card instead.' : 'Could not save the card.', true); }
}
const cabin = new Cabin(() => { if (ready) follow(); });
const photo = new Photo($('photo'), {
  ...host, view: () => view, save: (k) => void run(k), busy: () => busy, close: () => camera(false), settle: settleView,
  setCanvas: (c, pixel) => {
    for (const [k, v] of Object.entries(c)) if (state.recipe.values.canvas![k] !== v) { setInDoc(state.doc, ['canvas', k], v); state.recipe.values.canvas![k] = v; }
    if (pixel && state.recipe.values.style!.pixel !== pixel) { setInDoc(state.doc, ['style', 'pixel'], pixel); state.recipe.values.style!.pixel = pixel; }
    text = docText(state.doc); problems = [];
    changed();
  },
});

const LABELS = Object.fromEntries(DIAL.map((d) => [d.scale, d.label])) as Record<Scale, string>;
const setScale = (s: Scale): void => edit(() => setInDoc(state.doc, ['scale'], s));
const dialKeys = DIAL.map(({ scale, label }, i) => h('button', { type: 'button', class: i % 2 ? 't low' : 't', 'data-scale': scale, 'data-tip': `${label} scale`, 'aria-pressed': 'false', click: () => setScale(scale) }, label));
const dialRange = h('input', { type: 'range', class: 'dial-range', min: 0, max: DIAL.length - 1, step: 1, 'aria-label': 'Scale', 'data-tip': 'From the ground up to black holes', change: () => commit(), // one drag is one step to undo
  input: () => { setInDoc(state.doc, ['scale'], DIAL[dialRange.valueAsNumber]!.scale); setText(docText(state.doc), true); } });
const scaleMenu = skin(h('select', { id: 'scale-menu', 'aria-label': 'Scale', change: () => setScale(scaleMenu.value as Scale) }, ...DIAL.map((d) => h('option', { value: d.scale }, d.label))), 'drop');
const dial = h('nav', { id: 'dial', 'data-metal': 'dial', 'aria-label': 'Scale' }, h('div', { id: 'scales', role: 'group', 'aria-label': 'Scale' }, ...dialKeys), h('i', { class: 'dial-mark' }), dialRange);

/** A large key with an icon and a name. */
function pad(label: string, ic: string, tip: string, click: () => void, short = label): HTMLButtonElement {
  return skin(h('button', { type: 'button', class: 'k padkey', 'data-tip': tip, 'aria-label': label, 'aria-pressed': 'false', click }, icon(ic, true), h('span', {}, short)), 'pad');
}
/** The scale. */
function chrome(): void {
  const scale = state.recipe.scale, targets = targetsFor(scale);
  if (!(selected in targets)) selected = Object.keys(targets)[0]!;
  if (!panel.exists(panel.shown)) panel.show('home');
  dialKeys.forEach((b, i) => { const on = DIAL[i]!.scale === scale; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('amber', on); });
  const stop = DIAL.findIndex((d) => d.scale === scale); dial.classList.toggle('odd', stop % 2 === 1); dialRange.value = String(stop); dialRange.setAttribute('aria-valuetext', LABELS[scale]); dial.style.setProperty('--n', dialRange.value); scaleMenu.value = scale;
  marks();
}
/** Which key is lit: the one that brought the page. */
function marks(): void {
  const at = !cabin.is('main') ? '' : settingsPage(panel.shown) ? 'home' : panel.shown;
  for (const b of $('deck').querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === at));
  display();
}
/** Chosen by clicking the scene or with a shortcut: the open settings follow, but nothing opens by itself. */
function select(id: string): void {
  selected = id;
  if (cabin.is('main') && settingsPage(panel.shown) && panel.target !== id) for (const t of thingsFor(state.recipe.scale)) {
    const i = t.pages.findIndex((p) => (p.target ?? t.target) === id);
    if (i >= 0) { open(t.id, String(i)); return; }
  }
  marks();
}
/** The page of settings that was last open. Settings brings it back, whatever else was on the tablet since. */
let last: [id: string, page?: string] = ['home'];
const note = (): void => { if (settingsPage(panel.shown)) last = [panel.shown, panel.current || undefined]; };
/** Shows a page on the tablet. */
function open(id: string, page?: string): void { panel.show(id, page); note(); selected = panel.target ?? selected; cabin.set('main', true); place(); marks(); }
function shut(): void {
  const had = $('main').contains(document.activeElement), id = settingsPage(panel.shown) ? 'home' : panel.shown;
  cabin.set('main', false);
  marks(); place();
  if (had) $(`open-${id}`).focus({ preventScroll: true });
}
const settings = (): void => { if (cabin.is('main') && settingsPage(panel.shown)) shut(); else { const [id, page] = panel.exists(last[0]) ? last : ['home']; open(id, page); }; };
const toggle = (id: string): void => { if (cabin.is('main') && panel.shown === id) shut(); else open(id); };
const phone = (): boolean => narrow.matches && (innerWidth < 640 || innerHeight < 560);
/** In a small window the two parts share one frame, and only the keys stay while the tablet is out. */
const folded = (): boolean => narrow.matches && cabin.is('main');
/** Puts each name under its mark on the scale, and moves neighbours apart where they would touch. */
function names(): void {
  const D = dial.clientWidth - (dial.clientWidth % 2), gap = 6;
  for (const row of [0, 1]) {
    const seen = dialKeys.map((b, i) => ({ b, i, w: b.offsetWidth })).filter((q) => q.w && q.i % 2 === row);
    if (!seen.length) continue;
    const at = seen.map((q) => 37 + ((D - 93) * q.i) / (DIAL.length - 1) - q.w / 2);
    for (let i = at.length - 1; i >= 0; i--) at[i] = Math.min(at[i]!, i === at.length - 1 ? D - 12 - seen[i]!.w : at[i + 1]! - gap - seen[i]!.w);
    for (let i = 0; i < at.length; i++) at[i] = Math.max(at[i]!, i ? at[i - 1]! + seen[i - 1]!.w + gap : 12);
    // Where there is little room, the same gap everywhere looks better than names at different distances
    const even = (D - 24 - seen.reduce((n, q) => n + q.w, 0)) / (seen.length - 1);
    if (seen.length > 1 && even < 16) { let x = 12; seen.forEach((q, i) => { at[i] = x; x += q.w + even; }); }
    seen.forEach((q, i) => { q.b.style.left = `${Math.round(at[i]! / 2) * 2}px`; });
  }
}
/** How much of the window the console takes, from the bottom. */
const standing = (): number => (LIGHT ? (narrow.matches ? 90 : 0) : $('deck').offsetHeight);
/** Lays out the console for this window, and stands the tablet on its left part. */
function place(): void {
  if (LIGHT) { light?.place(); fitRows($('photo')); signs(hidden || photo.active); cabin.start(); return; }
  const W = innerWidth, H = innerHeight, deck = $('deck'), main = $('main'), small = narrow.matches, low = small && H < 560, folds = folded(), six = (n: number): number => Math.floor(n / 6) * 6;
  deck.dataset.mode = small && !low ? 'stack' : 'wide';
  for (const [c, on] of Object.entries({ stack: small && !low, low, fold: folds, one: folds, tiny: phone() })) deck.classList.toggle(c, on);
  photoKey.querySelector('span')!.textContent = small ? 'Photo' : 'Photo mode';
  if ((photoKey.parentElement === keypad) !== small) (small ? keypad : beside).append(photoKey);
  const w = !small ? six(Math.min(1440, W)) : six(Math.min(folds ? 540 : low ? 846 : 618, W - 6)), x = Math.floor((W - w) / 6) * 3;
  deck.style.width = `${w}px`; deck.style.left = `${x}px`;
  // Whole cells fill the timeline, and the play key takes what is left of the row
  const line = timeline.parentElement!, room = Math.floor(line.clientWidth / ART) * ART - 9;
  if (line.clientWidth) { const long = snugTimeline(room - 54); play.style.width = `${room - long}px`; timeline.style.width = `${long}px`; }
  for (const q of [deck, $('photo')]) fitRows(q);
  names();
  // One size for every page, and the same width as what it stands on. The lift holds it up, where the window is high enough
  const lift = H < 700 ? 0 : 51, free = cabin.shoulder() - 9 - lift, tall = Math.floor(Math.max(180, Math.min(540, free, low || !small ? free : H * 0.56)) / ART) * ART, mw = small ? six(Math.min(540, W - 6)) : $('info').offsetWidth;
  main.style.width = `${mw}px`; main.style.height = `${tall}px`;
  main.style.left = `${small ? Math.floor((W - mw) / 6) * 3 : x + 9}px`; main.style.top = `${Math.ceil((cabin.shoulder() - lift - tall) / ART) * ART}px`;
  signs(folds || hidden || photo.active);
  cabin.start();
}
/** Pulls the signs up. An open panel that reaches one sends it away too, so neither hides the other. */
function signs(away: boolean): void {
  if (LIGHT) { const m = $('main'), s = $('sign'); document.body.classList.remove('tight'); document.body.classList.toggle('tight', cabin.is('main') && m.offsetTop < s.offsetTop + s.offsetHeight + 6 && m.offsetLeft + m.offsetWidth > s.offsetLeft - 6); sign.away(away); return; }
  const m = $('main'), hit = (q: HTMLElement): boolean => cabin.is('main') && m.offsetTop < q.offsetHeight + 6 && m.offsetLeft < q.offsetLeft + q.offsetWidth + 6 && m.offsetLeft + m.offsetWidth > q.offsetLeft - 6;
  sign.away(away || hit($('sign'))); const up = away || hit(plate) || folded(); plate.classList.toggle('away', up);
}
cabin.shoulder = () => innerHeight - $('deck').offsetHeight + $('info').offsetTop;

// --------------------------------------------------------------------- deck
let light: Light | undefined;
const sign = new Sign($('sign'), { picture: () => picture(true) });
const kindEl = h('p', { id: 'kind' }), title = h('p', { id: 'name' }), plate = h('section', { id: 'plate', class: 'sign', 'aria-hidden': 'true' }), plateName = h('b', { class: 'amber' }), plateKind = h('span', {}), statusEl = h('p', { id: 'status' }), glyph = h('span', { id: 'glyph' });
/** The sign for each kind of place. */
const GLYPHS: Record<Scale, string> = { ground: 'ground', ringworld: 'ringworld', orbit: 'planet', comet: 'comet', system: 'system', nebula: 'nebula', remnant: 'remnant', galaxy: 'galaxy', merger: 'merger', cluster: 'cluster', blackhole: 'hole', pulsar: 'pulsar', wormhole: 'wormhole' };
let tip = '', busyWith: string | null = null; // a move in progress, from the controls
function display(): void {
  const name = busyWith ? 'Enter keeps, Esc cancels' : state.recipe.name;
  title.replaceChildren(h('b', { class: `t amber${name.length < 11 && !busyWith ? ' display' : ''}` }, name));
  title.classList.toggle('long', name.length >= 11 || !!busyWith); plateName.textContent = name;
  tune(state.recipe.seed); sign.refresh();
  const sc = state.recipe.scale; if (glyph.dataset.scale !== sc) { glyph.dataset.scale = sc; glyph.replaceChildren(icon(GLYPHS[sc], true)); }
  const say = busyWith ?? tip, f = facts(state.recipe);
  kindEl.textContent = f.kind; plateKind.textContent = f.kind;
  statusEl.textContent = say; statusEl.hidden = !say; kindEl.hidden = seedLine.hidden = !!say;
  const seed = $<HTMLInputElement>('seed');
  if (seed && document.activeElement !== seed) seed.value = String(state.recipe.seed);
  light?.refresh(f);
  glow($('deck'));
}
/** The keys that bring up the tablet. Nothing on the tablet leads to another one of these, so there is one way to everything. */
const keypad = group('well', ...(['home', 'presets', 'random', 'card', 'share', 'help'] as const).map((id) => {
  const t = id === 'home' ? { label: 'Settings', icon: 'tune', tip: 'Everything you can change in this place' } : TOOLS[id]!, b = pad(t.label, t.icon, t.tip, () => (id === 'home' ? settings() : toggle(id)));
  b.id = `open-${id}`; b.dataset.tool = id; return b;
}));
keypad.id = 'keypad'; keypad.dataset.metal = 'well';
/** It has a place of its own in a wide window, and joins the other keys in a small one. */
const photoKey = skin(h('button', { type: 'button', class: 'k padkey', id: 'open-photo', 'aria-label': 'Photo mode', 'data-tip': 'Frame the picture, then save it as a PNG, GIF, video or sprites', click: () => camera(true) }, icon('camera', true), h('span', {}, 'Photo mode')), 'main');
const beside = group('spot', photoKey); beside.dataset.metal = 'tray';
const play = key('', () => togglePlay(), { skin: 'flat', icon: 'play', id: 'play', tip: 'Play or pause' });
const slider = h('input', { id: 'time', type: 'range', min: 0, max: 1, step: 0.001, value: 0, 'aria-label': 'Time in the loop', 'data-tip': 'Time in the loop', input: () => {
  time = Math.floor(time) + Math.min(slider.valueAsNumber, 0.999); fillTime(); if (playing) togglePlay(); draw();
} });
const lit = skin(h('div', { class: 'lit' }), 'segments'), timeline = skin(h('div', { id: 'timeline' }, lit, slider), 'segments');
const seedInput = skin(h('input', { id: 'seed', class: 'num', type: 'number', min: 0, max: 999999, step: 1, 'aria-label': 'Seed', 'data-tip': 'The seed. The same number always gives the same place', change: () => {
  if (Number.isFinite(seedInput.valueAsNumber)) { set(['seed'], Math.min(999_999, Math.max(0, Math.round(seedInput.valueAsNumber)))); commit(); }
  seedInput.value = String(state.recipe.seed);
} }), 'screen');
function mute(): void { sign.mute(soundOn()); toast(soundOn() ? 'Sound on' : 'Sound off'); }
const seedLine = h('div', { class: 'seedline' }, h('label', { for: 'seed', class: 't' }, 'Seed'), seedInput, glyph);
$('deck').append(
  h('div', { id: 'controls', 'data-metal': 'controls' }, dial,
    h('div', { class: 'line' }, h('div', { class: 'run', 'data-metal': 'tray' }, play, timeline), scaleMenu,
      h('div', { class: 'steps', 'data-metal': 'tray', 'data-grid': '' }, key('', () => step(history, future), { icon: 'undo', id: 'undo', tip: 'Undo' }), key('', () => step(future, history), { icon: 'redo', id: 'redo', tip: 'Redo' })), beside)),
  h('div', { id: 'info', 'data-metal': 'info' },
    h('div', { class: 'about' }, skin(h('div', { id: 'readout' }, title, kindEl, seedLine, statusEl), 'screen')),
    keypad));
plate.append(rods(), skin(h('div', { class: 'plate' }, skin(h('div', { class: 'nameplate' }, plateName, plateKind), 'screen')), 'sign')); $('sign').after(plate);
if (LIGHT) light = new Light({ deck: $('deck'), main: $('main'), host, narrow, open: () => cabin.is('main'), dialKeys, dialRange, scaleMenu, glyphs: GLYPHS, readout: $('readout'), play, timeline, photoKey });
for (const n of ['pointerover', 'focusin']) document.addEventListener(n, (e) => {
  if (n === 'focusin' && !(e.target as Element).matches(':focus-visible')) return;
  const next = (e.target as Element).closest?.<HTMLElement>('[data-tip]')?.dataset.tip ?? '';
  if (next !== tip) { tip = next; display(); }
});

/** Lights the cells up to the current moment. */
function fillTime(): void {
  const n = cells(dots(timeline.offsetWidth)), on = Math.min(n, Math.floor((time % 1) * n + 1e-6) + 1);
  lit.style.clipPath = `inset(0 calc(100% - ${(CELL0 + on * CELL) * ART}px) 0 0)`;
  timeline.style.setProperty('--at', `${on * CELL * ART}px`);
  if (lit.dataset.on !== String(on)) { lit.dataset.on = String(on); glow($('deck')); }
}
function togglePlay(): void {
  playing = !playing; lastFrame = performance.now();
  play.firstElementChild!.replaceWith(icon(playing ? 'pause' : 'play'));
  draw();
}

/** The way back from the bare picture. It fades while nothing happens, and comes back with any touch or movement. */
const restore = key('', () => picture(false), { skin: 'flat', icon: 'restore', id: 'restore', tip: 'Bring the panels back' });
let idle = 0;
function wake(): void { if (!hidden || saving) return; restore.classList.remove('idle'); clearTimeout(idle); idle = window.setTimeout(() => restore.classList.add('idle'), 2500); }
restore.hidden = true; document.body.append(restore);
for (const n of ['pointerdown', 'pointermove', 'focusin']) addEventListener(n, wake, true);
/** Every panel out of the way, then back as they were. */
let before: { main: boolean } | null = null;
function retract(away: boolean): void {
  if (away) { before ??= { main: cabin.is('main') }; for (const id of ['main', 'deck'] as const) cabin.set(id, false); } else {
    cabin.set('deck', true);
    if (before) cabin.set('main', before.main);
    before = null;
  }
  marks();
  signs(away || folded());
}
let hidden = false;
function picture(on: boolean): void {
  if (on === hidden || photo.active) return;
  hidden = on; retract(on); restore.hidden = !on || saving; wake();
  if (!on && saving) { saving = false; document.body.classList.remove('saver'); if (document.fullscreenElement) void document.exitFullscreen(); if (playing !== wasPlaying) togglePlay(); draw(); }
  if (on) { viewport.focus({ preventScroll: true }); if (matchMedia('(pointer: fine)').matches) toast('Press P or Escape to bring the panels back'); } else $('toast').hidden = true;
}
/** Picture mode in full screen, playing, with a camera that always moves. */
let wasPlaying = false;
function saver(): void {
  if (saving) return;
  wasPlaying = playing; saving = true;
  picture(true);
  document.body.classList.add('saver');
  document.documentElement.requestFullscreen?.().catch(() => {}); // not on iPhones: it still fills the window
  if (!playing) togglePlay();
}
// Keys that scroll sideways take their glow along
$('deck').addEventListener('scroll', () => { glow($('deck')); cabin.start(); }, { capture: true, passive: true });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && saving) picture(false); });
function camera(on: boolean): void {
  if (on === photo.active) return;
  if (hidden) { hidden = false; restore.hidden = true; }
  if (on) { photo.open(); fitRows($('photo')); $('frame').focus({ preventScroll: true }); } else { photo.close(); viewport.focus({ preventScroll: true }); }
  retract(on); cabin.set('photo', on);
  draw();
}

let cancelGif = false;
type Job = 'png' | 'gif' | 'video' | 'sheet' | 'card';
let job: Job | null = null;
/** The same key starts a job and stops it. */
async function run(kind: Job): Promise<void> {
  if (busy) { if (kind === job && kind !== 'png') cancelGif = true; else toast('Wait until the current file is done.'); return; }
  if (errors.length) { toast('Fix the formula error before saving.', true); return; }
  busy = true; cancelGif = false; job = kind;
  const recipe = structuredClone(state.recipe), keys = (): NodeListOf<HTMLButtonElement> => document.querySelectorAll(`[data-job=${kind}]`), cancelled = (): boolean => cancelGif;
  const progress = (x: number): void => { for (const b of keys()) b.querySelector('span')!.textContent = `Stop ${Math.round(x * 100)}%`; };
  if (kind === 'png') for (const b of keys()) b.disabled = true;
  try {
    if (kind === 'png') {
      await exportPNG(renderer, recipe, time);
      toast(`Saved, ${recipe.values.canvas!.width} × ${recipe.values.canvas!.height} pixels`);
    } else if (kind === 'sheet') {
      const s = await drawSheet(renderer, recipe, photo.sheet, progress, cancelled);
      if (s) {
        const blob = await new Promise<Blob | null>((ok) => s.canvas.toBlob(ok, 'image/png'));
        if (!blob) throw new Error('The browser could not make an image this large.');
        download(blob, `${slug(recipe.name)}-${s.w}x${s.h}.png`);
        toast(`Sprite sheet saved, ${s.cols} columns of ${s.w} × ${s.h}`);
      }
    } else if (kind === 'video') {
      const bytes = await encodeVideo(renderer, recipe, progress, cancelled);
      if (bytes) { download(new Blob([bytes], { type: 'video/mp4' }), `${slug(recipe.name)}.mp4`); toast(`Video saved, ${(bytes.length / 1e6).toFixed(1)} MB`); }
    } else if (kind === 'card') {
      const day = dayOf(), note = text === daily(day).text ? longDay(day) : undefined, bytes = await encodeGIF(renderer, recipe, progress, cancelled, (t) => cardFrame(renderer, recipe, t, note));
      if (bytes) { download(new Blob([bytes], { type: 'image/gif' }), `${slug(recipe.name)}-card.gif`); toast(`Card saved, ${(bytes.length / 1e6).toFixed(1)} MB`); }
    } else {
      const bytes = await encodeGIF(renderer, recipe, progress, cancelled);
      if (bytes) {
        download(new Blob([bytes], { type: 'image/gif' }), `${slug(recipe.name)}.gif`);
        toast(`GIF saved, ${(bytes.length / 1e6).toFixed(1)} MB`);
      }
    }
  } catch (e) {
    toast(`Could not save. ${(e as Error).message}`, true);
  } finally {
    busy = false; job = null;
    for (const b of keys()) { b.disabled = false; b.querySelector('span')!.textContent = b.dataset.label!; }
    lastFrame = performance.now();
    draw();
  }
}

// ----------------------------------------------------------- mouse and keys
viewport.addEventListener('pointerdown', (e) => { if (saving && e.button === 0) { e.stopImmediatePropagation(); picture(false); } }, true);
attachControls(viewport, {
  recipe: () => state.recipe, set, commit, selected: () => selected, select,
  view: () => uvOnScreen(view),
  status: (s) => { busyWith = s; display(); },
  action: (name) => {
    if (name === 'sound') return mute();
    if (name === 'png') void run(name);
    else if (name === 'gif') { photo.choose('gif'); camera(true); void run(name); } // where its progress shows
    else if (name === 'play') togglePlay();
    else if (name === 'undo') step(history, future);
    else if (name === 'redo') step(future, history);
    else if (name === 'picture') picture(!hidden);
    else if (name === 'photo') camera(!photo.active);
    else if (name === 'escape') { if (hidden) picture(false); else if (photo.active) camera(false); else if (cabin.is('main')) shut(); }
    else if (name === 'frame') {
      const sec = state.recipe.scale === 'ground' ? 'ground' : 'camera';
      for (const [k, p] of Object.entries(SCHEMA[sec]!.params)) if (p.kind === 'range' && !['relief', 'detail', 'lat', 'lon', 'wide'].includes(k)) set([sec, k], p.def);
      commit();
    } else if (!photo.active) { // these need the panels
      picture(false);
      if (name === 'panel') { if (cabin.is('main')) shut(); else settings(); }
      else if (name === 'math') { open('maths', 'maths'); setTimeout(() => $('main').querySelector('textarea')?.focus({ preventScroll: true }), still.matches ? 0 : 450); }
      else if (name === 'help') toggle('help');
    }
  },
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('dragstart', (e) => { if (!(e.target as Element).closest?.('input, textarea')) e.preventDefault(); });
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) loadFile(await f.text()); });

async function fromHash(): Promise<string | null> {
  const day = /^#day=(.+)$/.exec(location.hash)?.[1];
  if (day && isDay(day)) {
    replaceURL(location.pathname + location.search);
    if (day <= dayOf()) return daily(day).text;
    toast('That planet of the day is still to come.', true);
    return null;
  }
  const hash = location.hash.slice(1);
  try {
    const found = await readLink(hash, BASES);
    if (found !== null) replaceURL(location.pathname + location.search);
    return found;
  } catch (e) { replaceURL(location.pathname + location.search); toast((e as Error).message, true); return null; }
}
addEventListener('hashchange', async () => { const s = await fromHash(); if (s) load(s); });

// -------------------------------------------------------------------- start
const linked = await fromHash();
let start = linked, returning = false;
try { const kept = localStorage.getItem(STORE); returning = !!kept; start ??= kept; } catch { /* private mode */ }
await Promise.all(['20px "Dock Seven"', '37px "Jersey 10"'].map((f) => document.fonts.load(f))).catch(() => {}); // panels are measured with it
view = layoutView();
if (start && !setText(start, true)) setText(PRESETS[0]!.text, true);
committed = text; history = [];
ready = true;
buttons(); chrome(); panel.build(); fillTime();
const resized = new ResizeObserver(() => requestAnimationFrame(place));
resized.observe($('main')); resized.observe($('deck'));
new ResizeObserver(fillTime).observe(timeline);
attachSounds(); attachFlicker();
addEventListener('resize', () => { place(); marks(); follow(); });
cabin.set('deck', true, true); cabin.set('main', false, true); cabin.set('photo', false, true);
place(); marks();
if (!returning && !linked && !narrow.matches && !LIGHT) open('presets');
draw();
// Everything moves from the start. The scripts add ?still, because they need the same picture every time
if (!still.matches && !new URLSearchParams(location.search).has('still')) togglePlay();
