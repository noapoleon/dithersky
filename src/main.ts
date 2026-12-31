import { FUNCTIONS, SCALES, SCHEMA, type Recipe, type Scale, type Value } from './schema.ts';
import { decodeShare, docText, encodeShare, loopsToClose, parseRecipe, readImport, setInDoc, type Parsed } from './recipe.ts';
import { CompileError, Renderer, type ShaderError } from './renderer.ts';
import { attachControls, targetsFor } from './controls.ts';
import { download, encodeGIF, exportPNG, slug } from './export.ts';
import { Panel, TOOLS } from './ui.ts';
import { PRESETS } from './presets.ts';
import { heldView, screenView, uvOnScreen, type View } from './view.ts';
import { Cabin } from './cabin.ts';
import { glow } from './glow.ts';
import { attachFlicker } from './flicker.ts';
import { attachSounds, setSound, soundOn } from './sound.ts';
import { Photo } from './photo.ts';
import { SWITCHES, thingsFor } from './layout.ts';
import { h, key } from './dom.ts';
import { ART, CELL, cells, icon, installSprites, skin, unskin } from './metal.ts';
import { newSeed, randomRecipe, randomize, randomizeSections } from './random.ts';
import { applyColors } from './colors.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const STORE = 'celestial-recipe';
const viewport = $('viewport'), canvas = $<HTMLCanvasElement>('canvas');
const narrow = matchMedia('(max-width: 999px)'), wide = matchMedia('(min-width: 1320px)'), still = matchMedia('(prefers-reduced-motion: reduce)');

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
  toast((e as Error).message, true);
  clearTimeout(toastTimer);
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
function paint(aa: number): void {
  view = layoutView();
  drawnView = JSON.stringify(view);
  const opts = { time, aa, view };
  try {
    renderer.render(state.recipe, opts);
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
    time = (time + Math.min(now - lastFrame, 100) / dur) % (loopsToClose(state.recipe) ?? 1000);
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
const SETTINGS = 540; // the case and its margin
/** Fits the picture above the console. In camera mode the whole frame has to be visible. */
function layoutView(): View {
  const W = innerWidth, H = innerHeight, screen = { w: W, h: H, dpr: devicePixelRatio || 1 };
  if (photo.held) return heldView(state.recipe, photo.held);
  if (photo.active) {
    const m = narrow.matches ? 12 : 28, area = { x: m, y: m, w: W - 2 * m, h: Math.max(80, H - $('photo').offsetHeight - 2 * m) };
    return screenView(state.recipe, screen, area, { x: W / 2 + glide.x, y: area.y + area.h / 2 + glide.y });
  }
  const open = cabin.aside(), deck = $('deck').offsetHeight * cabin.out('deck');
  let x = W / 2, y = (H - deck) / 2;
  // Step aside for the settings, so the subject stays in sight. Every panel counts as the same size,
  // so going from one to the next leaves the view where it is.
  if (narrow.matches) y -= (H * 0.36 * open) / 2;
  else x -= ((SETTINGS + Math.max(0, (W - 1440) / 2)) / 2) * open;
  return screenView(state.recipe, screen, { x: 0, y: 0, w: W, h: H }, { x: x + glide.x, y: Math.max(y, H * 0.12) + glide.y });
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
  lamps(); glow($('main'), $('deck'), $('photo'));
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

function openFile(): void {
  const input = h('input', { type: 'file', accept: '.yaml,.yml,.json', change: async () => {
    const f = input.files?.[0];
    if (f) load(await f.text());
  } });
  input.click();
}
const saveFile = (): void => download(new Blob([text], { type: 'text/yaml' }), `${slug(state.recipe.name)}.yaml`);

// ------------------------------------------------------------------ copying
async function copy(kind: 'link' | 'yaml' | 'string'): Promise<void> {
  const packed = kind === 'yaml' ? '' : await encodeShare(text), url = `${location.origin}${location.pathname}#r=${packed}`;
  const done = { link: 'Link copied. It holds the whole recipe.', yaml: 'YAML copied.', string: 'String copied. Paste it in Share, Import.' }[kind];
  try { await navigator.clipboard.writeText(kind === 'yaml' ? text : kind === 'string' ? packed : url); toast(done); } catch {
    if (kind === 'link') { replaceURL(url); toast('Copy the link from the address bar.'); } else toast('The browser blocked copying. Use Save file instead.', true);
  }
}
const replaceURL = (url: string): void => window.history.replaceState(null, '', url);
async function importText(input: string): Promise<string | null> {
  try { const next = await readImport(input); parseRecipe(next); load(next); if (!problems.length) toast(`Loaded ${state.recipe.name}`); return null; } catch (e) { return (e as Error).message; }
}

// ------------------------------------------------------------------- panels
installSprites();
let ready = false; // set once there is a view to follow
const host = { recipe: () => state.recipe, set, commit };
const panel = new Panel($('main'), {
  ...host, text: () => text, errors: () => errors, problems: () => problems, setText, loadPreset: load, openFile, saveFile, copy: (k) => void copy(k), importText,
  colorSet: (c) => edit(() => applyColors(state.doc, state.recipe, c)),
  randomAll: () => load(randomRecipe(state.recipe)),
  randomize: (a) => edit(() => randomize(state.doc, state.recipe, a)),
  randomizeKnobs: (paths) => edit(() => randomizeSections(state.doc, state.recipe, paths)),
  randomSeed: () => { set(['seed'], newSeed()); commit(); },
  photo: () => camera(true), shut: () => shut(),
});
const cabin = new Cabin(() => { if (ready) follow(); });
const photo = new Photo($('photo'), {
  ...host, view: () => view, save: (k) => void run(k), close: () => camera(false), settle: settleView,
  setCanvas: (c, pixel) => {
    for (const [k, v] of Object.entries(c)) if (state.recipe.values.canvas![k] !== v) { setInDoc(state.doc, ['canvas', k], v); state.recipe.values.canvas![k] = v; }
    if (pixel && state.recipe.values.style!.pixel !== pixel) { setInDoc(state.doc, ['style', 'pixel'], pixel); state.recipe.values.style!.pixel = pixel; }
    text = docText(state.doc); problems = [];
    changed();
  },
});

const LABELS: Record<Scale, string> = { ground: 'Ground', orbit: 'Orbit', system: 'System', nebula: 'Nebula', galaxy: 'Galaxy', cluster: 'Cluster', blackhole: 'Black hole' };
const setScale = (s: Scale): void => edit(() => setInDoc(state.doc, ['scale'], s));
const dialKeys = SCALES.map((k, i) => h('button', { type: 'button', class: 't', style: `--n:${i}`, 'data-tip': `${LABELS[k]} scale`, 'aria-pressed': 'false', click: () => setScale(k) }, LABELS[k]));
const dialRange = h('input', { type: 'range', class: 'dial-range', min: 0, max: SCALES.length - 1, step: 1, 'aria-label': 'Scale', 'data-tip': 'From the ground up to galaxy clusters', input: () => setScale(SCALES[dialRange.valueAsNumber]!) });
const scaleMenu = skin(h('select', { id: 'scale-menu', 'aria-label': 'Scale', change: () => setScale(scaleMenu.value as Scale) }, ...SCALES.map((s) => h('option', { value: s }, LABELS[s]))), 'drop');
const dial = h('nav', { id: 'dial', 'data-metal': 'dial', 'aria-label': 'Scale' }, h('div', { id: 'scales', role: 'group', 'aria-label': 'Scale' }, ...dialKeys), h('i', { class: 'dial-mark' }), h('i', { class: 'dial-mark low' }), dialRange);
const keypad = h('nav', { id: 'keypad', 'data-metal': 'keypad', 'aria-label': 'What to change' });

/** A large key with an icon, a name and, for layers you can switch off, a lamp. */
function pad(label: string, ic: string, tip: string, click: () => void): HTMLButtonElement {
  return skin(h('button', { type: 'button', class: 'k padkey', 'data-tip': tip, 'aria-label': label, 'aria-pressed': 'false', click }, icon(ic, true), h('span', {}, label)), 'flat');
}
let listedFor = '';
/** The scale and the keypad. What is in the scene comes first; the picture's own settings keep their place at the end. */
function chrome(): void {
  const scale = state.recipe.scale, targets = targetsFor(scale);
  if (!(selected in targets)) selected = Object.keys(targets)[0]!;
  if (!panel.exists(panel.shown)) panel.show(thingsFor(scale)[0]!.id);
  dialKeys.forEach((b, i) => { const on = SCALES[i] === scale; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('amber', on); });
  dialRange.value = String(SCALES.indexOf(scale)); dialRange.setAttribute('aria-valuetext', LABELS[scale]); dial.style.setProperty('--n', dialRange.value); scaleMenu.value = scale;
  if (listedFor !== scale) {
    listedFor = scale;
    const things = thingsFor(scale), keys = things.map((t) => {
      const b = pad(t.label, t.icon, `Change ${t.label.toLowerCase()}`, () => { if (t.target) selected = t.target; toggle(t.id); });
      b.dataset.thing = t.id; if (t.target) b.dataset.target = t.target;
      if (t.id in SWITCHES) b.append(h('i', { class: 'lamp' }));
      return b;
    }), scene = things.filter((t) => t.group === 'scene').length, presets = pad('Presets', 'presets', 'Start from a finished picture', () => toggle('presets'));
    presets.dataset.tool = 'presets'; presets.id = 'open-presets';
    const blanks = Array.from({ length: Math.max(0, 11 - things.length) }, () => skin(h('div', { class: 'padkey', 'aria-hidden': 'true' }), 'blank'));
    unskin(keypad);
    keypad.replaceChildren(...keys.slice(0, scene), ...blanks, ...keys.slice(scene), presets);
  }
  lamps(); marks();
}
/** Lamps on the keypad: is this layer in the picture? */
function lamps(): void {
  for (const b of keypad.querySelectorAll<HTMLElement>('[data-thing]')) {
    const s = SWITCHES[b.dataset.thing!];
    if (s) b.querySelector('.lamp')!.classList.toggle('off', !((state.recipe.values[b.dataset.thing!]![s[0]] as number) > 0));
  }
}
/** Which keys are lit. */
function marks(): void {
  const open = cabin.is('main') ? panel.shown : '';
  for (const b of keypad.querySelectorAll<HTMLElement>('[data-thing]')) {
    b.setAttribute('aria-pressed', String(b.dataset.thing === open));
  }
  for (const b of $('deck').querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === open));
  display();
}
/** Chosen by clicking the scene or with a shortcut: the open settings follow, but nothing opens by itself. */
function select(id: string): void {
  selected = id;
  const t = thingsFor(state.recipe.scale).find((x) => x.target === id);
  if (t && cabin.is('main') && !(panel.shown in TOOLS) && panel.shown !== t.id) open(t.id); else marks();
}
/** Brings a panel out. If another one is out, that one goes back first. */
function open(id: string, page?: string): void {
  const swap = panel.shown !== id, out = (): void => { panel.show(id, page); place(); cabin.set('main', true); marks(); };
  cabin.cancel();
  if (swap) cabin.swap(out); else out();
}
function shut(): void {
  const had = $('main').contains(document.activeElement), id = panel.shown;
  cabin.cancel(); cabin.set('main', false);
  marks();
  if (had) (document.querySelector<HTMLElement>(`[data-thing="${id}"], [data-tool="${id}"]`) ?? viewport).focus({ preventScroll: true });
}
const toggle = (id: string): void => { if (cabin.is('main') && panel.shown === id) shut(); else open(id); };
/** Lays out the console for this window, and stands the case on it. */
function place(): void {
  const W = innerWidth, H = innerHeight, deck = $('deck'), main = $('main'), mode = wide.matches ? 'wide' : narrow.matches ? 'narrow' : 'mid';
  const w = Math.floor((mode === 'wide' ? Math.min(1440, W) : mode === 'mid' ? W : Math.min(660, W)) / 4) * 4, x = Math.floor((W - w) / 4) * 2;
  if (deck.dataset.mode !== mode) { deck.dataset.mode = mode; deck.classList.toggle('tiny', false); }
  deck.classList.toggle('tiny', mode === 'narrow' && w < 640);
  deck.style.width = `${w}px`; deck.style.left = `${x}px`;
  const shoulder = H - deck.offsetHeight + (mode === 'wide' ? 60 : 4);
  // Low windows get a shorter lift, so the page keeps as much room as possible
  const small = mode === 'narrow', least = small ? 76 : 88;
  main.style.maxHeight = `${Math.floor(Math.max(220, small ? Math.min(shoulder - least - 8, H * 0.46) : shoulder - least - 8) / 2) * 2}px`;
  const lift = Math.floor(Math.max(least, Math.min(small ? 76 : 174, shoulder - 8 - main.offsetHeight)) / 2) * 2;
  main.style.top = `${Math.round((shoulder - lift - main.offsetHeight) / 2) * 2}px`;
  const mw = main.offsetWidth;
  main.style.left = `${Math.round(Math.min(W - mw - 4, small ? (W - mw) / 2 : x + w - mw - (mode === 'wide' ? 72 : 16)) / 2) * 2}px`;
  cabin.start();
}
cabin.shoulder = () => innerHeight - $('deck').offsetHeight + (wide.matches ? 60 : 4);

// --------------------------------------------------------------------- deck
const title = h('p', { id: 'name' }), statusEl = h('p', { id: 'status' }), scaleName = h('span', { class: 't' });
let tip = '', busyWith: string | null = null; // a move in progress, from the controls
function display(): void {
  const name = busyWith ? 'Enter keeps, Esc cancels' : state.recipe.name;
  title.replaceChildren(h('b', { class: `t amber${name.length < 11 && !busyWith ? ' display' : ''}` }, name));
  title.classList.toggle('long', name.length >= 11 || !!busyWith);
  scaleName.textContent = LABELS[state.recipe.scale];
  statusEl.textContent = busyWith ?? (tip || `Drag to turn\nG R S: ${targetsFor(state.recipe.scale)[selected]?.label ?? 'View'}`);
  const seed = $<HTMLInputElement>('seed');
  if (seed && document.activeElement !== seed) seed.value = String(state.recipe.seed);
  glow($('deck'));
}
const tool = (id: string, ic: string, tipText: string): HTMLButtonElement => { const b = key(TOOLS[id]!.label, () => toggle(id), { icon: ic, tip: tipText, id: `open-${id}`, pressed: false }); b.dataset.tool = id; return b; };
const play = key('', () => togglePlay(), { skin: 'flat', icon: 'play', id: 'play', tip: 'Play or pause' });
const slider = h('input', { id: 'time', type: 'range', min: 0, max: 1, step: 0.001, value: 0, 'aria-label': 'Time in the loop', 'data-tip': 'Time in the loop', input: () => {
  time = Math.floor(time) + Math.min(slider.valueAsNumber, 0.999); fillTime(); if (playing) togglePlay(); draw();
} });
const lit = skin(h('div', { class: 'lit' }), 'segments'), timeline = skin(h('div', { id: 'timeline' }, lit, slider), 'segments');
const seedInput = skin(h('input', { id: 'seed', class: 'num', type: 'number', min: 0, max: 999999, step: 1, 'aria-label': 'Seed', 'data-tip': 'The seed. The same number always gives the same place', change: () => {
  if (Number.isFinite(seedInput.valueAsNumber)) { set(['seed'], Math.min(999_999, Math.max(0, Math.round(seedInput.valueAsNumber)))); commit(); }
  seedInput.value = String(state.recipe.seed);
} }), 'screen');
const sound = key('', () => mute(), { skin: 'flat', icon: soundOn() ? 'sound' : 'mute', id: 'sound', tip: 'Sounds on or off' });
function mute(): void { setSound(!soundOn()); sound.firstElementChild!.replaceWith(icon(soundOn() ? 'sound' : 'mute')); toast(soundOn() ? 'Sounds on' : 'Sounds off'); }
const seedLabel = h('label', { for: 'seed', class: 't' }, 'Seed');
$('deck').append(
  h('div', { id: 'info', 'data-metal': 'info' },
    skin(h('div', { id: 'readout' }, title, h('div', { class: 'seedline' }, seedLabel, seedInput, scaleName), statusEl), 'screen'),
    key('New seed', () => { set(['seed'], newSeed()); commit(); }, { skin: 'flat', icon: 'dice', id: 'new-seed', tip: 'New seed: same settings, another place' }), key('', () => picture(true), { skin: 'flat', icon: 'eye', id: 'hide', tip: 'Hide every panel' })),
  dial, scaleMenu, keypad,
  h('div', { id: 'controls', 'data-metal': 'controls' },
    h('div', { class: 'row', 'data-metal': 'bay' }, play, timeline),
    h('div', { class: 'row tools', 'data-metal': 'bay' },
      key('', () => step(history, future), { skin: 'flat', icon: 'undo', id: 'undo', tip: 'Undo' }), key('', () => step(future, history), { skin: 'flat', icon: 'redo', id: 'redo', tip: 'Redo' }),
      tool('random', 'dice', 'Roll a new object, or parts of one'), tool('maths', 'maths', 'Edit the formulas and the YAML'), tool('share', 'link', 'Copy, share or import a recipe'), tool('help', 'help', 'Every shortcut'), sound),
    h('div', { class: 'row', 'data-metal': 'bay' }, key('Save PNG', () => void run('png'), { skin: 'main', icon: 'save', id: 'png', tip: 'Save the picture' }), key('GIF', () => void run('gif'), { skin: 'flat', id: 'gif', class: 'gif', tip: 'Save a looping GIF' }),
      key('Crop', () => camera(true), { skin: 'flat', icon: 'canvas', id: 'open-photo', tip: 'Camera mode: crop and frame the picture' }))));
for (const n of ['pointerover', 'focusin']) document.addEventListener(n, (e) => {
  const next = (e.target as Element).closest?.<HTMLElement>('[data-tip]')?.dataset.tip ?? '';
  if (next !== tip) { tip = next; display(); }
});

/** Lights the cells up to the current moment. */
function fillTime(): void {
  const n = cells(Math.round(timeline.offsetWidth / ART)), on = Math.min(n, Math.floor((time % 1) * n + 1e-6) + 1);
  lit.style.clipPath = `inset(0 calc(100% - ${(2 + on * CELL) * ART}px) 0 0)`;
  if (lit.dataset.on !== String(on * CELL - 1)) { lit.dataset.on = String(on * CELL - 1); glow($('deck')); }
}
function togglePlay(): void {
  playing = !playing; lastFrame = performance.now();
  play.firstElementChild!.replaceWith(icon(playing ? 'pause' : 'play'));
  draw();
}

/** Every panel out of the way, then back as they were. */
let before: { main: boolean } | null = null;
function retract(away: boolean): void {
  if (away) { before ??= { main: cabin.busy }; cabin.cancel(); for (const id of ['main', 'deck'] as const) cabin.set(id, false); } else {
    cabin.set('deck', true);
    if (before) cabin.set('main', before.main);
    before = null;
  }
  marks();
}
let hidden = false;
function picture(on: boolean): void {
  if (on === hidden || photo.active) return;
  hidden = on; retract(on);
  if (on) { viewport.focus({ preventScroll: true }); toast('Press P or Escape, or click, to bring the panels back'); } else $('toast').hidden = true;
}
function camera(on: boolean): void {
  if (on === photo.active) return;
  if (hidden) { hidden = false; }
  if (on) { photo.open(); $('frame').focus({ preventScroll: true }); } else { photo.close(); viewport.focus({ preventScroll: true }); }
  retract(on); cabin.set('photo', on);
  draw();
}

let cancelGif = false;
async function run(kind: 'png' | 'gif'): Promise<void> {
  if (busy) { if (kind === 'gif') cancelGif = true; return; }
  if (errors.length) { toast('Fix the formula error before saving.', true); return; }
  busy = true; cancelGif = false;
  const recipe = structuredClone(state.recipe), png = ['png', 'photo-png'].map((id) => $<HTMLButtonElement>(id)), gif = ['gif', 'photo-gif'].map((id) => $(id).querySelector('span')!);
  for (const b of png) b.disabled = true;
  try {
    if (kind === 'png') {
      await exportPNG(renderer, recipe, time);
      toast(`Saved, ${recipe.values.canvas!.width} × ${recipe.values.canvas!.height} pixels`);
    } else {
      const bytes = await encodeGIF(renderer, recipe, (x) => { for (const g of gif) g.textContent = `Stop ${Math.round(x * 100)}%`; }, () => cancelGif);
      if (bytes) {
        download(new Blob([bytes], { type: 'image/gif' }), `${slug(recipe.name)}.gif`);
        toast(`GIF saved, ${(bytes.length / 1e6).toFixed(1)} MB`);
      }
    }
  } catch (e) {
    toast(`Could not save. ${(e as Error).message}`, true);
  } finally {
    busy = false; for (const g of gif) g.textContent = 'GIF'; for (const b of png) b.disabled = false;
    lastFrame = performance.now();
    draw();
  }
}

// ----------------------------------------------------------- mouse and keys
viewport.addEventListener('pointerdown', (e) => { if (hidden && e.button === 0) { e.stopImmediatePropagation(); picture(false); } }, true);
attachControls(viewport, {
  recipe: () => state.recipe, set, commit, selected: () => selected, select,
  view: () => uvOnScreen(view),
  status: (s) => { busyWith = s; display(); },
  action: (name) => {
    if (name === 'sound') return mute();
    if (name === 'png' || name === 'gif') void run(name);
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
      if (name === 'panel') toggle(panel.shown);
      else if (name === 'math') { open('maths', 'maths'); setTimeout(() => $('main').querySelector('textarea')?.focus({ preventScroll: true }), still.matches ? 0 : 450); }
      else if (name === 'help') toggle('help');
    }
  },
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) load(await f.text()); });

async function fromHash(): Promise<string | null> {
  const m = /^#r=(.+)$/.exec(location.hash);
  if (!m) return null;
  replaceURL(location.pathname + location.search);
  try { return await decodeShare(m[1]!); } catch { toast('This link is damaged, so the recipe could not be opened.', true); return null; }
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
if (!returning && !linked && !narrow.matches) open('presets');
draw();
