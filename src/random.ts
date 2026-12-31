// Random recipes. Plain ranges make ugly pictures, so each knob has a range that tends to look good.
import type { Document } from 'yaml';
import { SCALES, SCHEMA, type Recipe, type Scale, type Value } from './schema.ts';
import { docText, parseRecipe, setInDoc } from './recipe.ts';

export type Aspect = 'colors' | 'shape' | 'light' | 'camera' | 'sky' | 'extras' | 'style';
export const ASPECT_LABELS: [Aspect, string, string][] = [
  ['shape', 'Shape', 'A new seed, and new terrain, clouds, arms or disc'],
  ['colors', 'Colours', 'The palette and every scene colour'],
  ['light', 'Light', 'Where the light comes from'],
  ['camera', 'Camera', 'Angle and distance'],
  ['sky', 'Sky', 'Stars and nebula'],
  ['extras', 'Rings and moons', 'Rings, moons and satellites'],
  ['style', 'Pixel style', 'Pixel size, colour mode and dithering'],
];
/** What Surprise me changes. It keeps the scale, the camera and the pixel style. */
export const SURPRISE: Aspect[] = ['shape', 'colors', 'light', 'sky', 'extras'];

const SECTION_ASPECT: Record<string, Aspect> = {
  body: 'shape', atmosphere: 'shape', clouds: 'shape', galaxy: 'shape', system: 'shape', cluster: 'shape', blackhole: 'shape', comet: 'shape', pulsar: 'shape', remnant: 'shape', ringworld: 'shape', merger: 'shape', wormhole: 'shape',
  light: 'light', camera: 'camera', stars: 'sky', nebula: 'sky', rings: 'extras', moon: 'extras', satellites: 'extras', style: 'style',
};

type Pick = [number, number] | { chance: number; off: number; on: [number, number] };
const some = (chance: number, on: [number, number], off = 0): Pick => ({ chance, on, off });
const RANGES: Record<string, Pick> = {
  'style.pixel': [1.6, 4.4], 'style.ditherStrength': [0.5, 1], 'style.levels': [4, 8], 'style.exposure': [0.9, 1.2], 'style.contrast': [0.9, 1.25],
  'style.saturation': [0.8, 1.2], 'style.vignette': some(0.3, [0.2, 0.5]), 'style.grain': some(0.15, [0.03, 0.1]), 'style.scanlines': some(0.1, [0.2, 0.5]),
  'camera.yaw': [-180, 180], 'camera.pitch': [-15, 40], 'camera.roll': [-25, 25], 'camera.distance': [2.8, 5.5], 'camera.x': [-0.25, 0.25], 'camera.y': [-0.15, 0.15],
  'ground.altitude': [0.06, 0.3], 'ground.relief': [0.1, 0.26], 'ground.detail': [0.3, 0.9], 'ground.heading': [-180, 180], 'ground.look': [-4, 6],
  'ground.lat': [-50, 50], 'ground.lon': [-180, 180], 'ground.wide': [0.4, 0.8],
  'light.azimuth': [-75, 75], 'light.elevation': [5, 45], 'light.intensity': [1, 1.5], 'light.ambient': [0.01, 0.06],
  'body.x': [0, 0], 'body.y': [0, 0], 'body.size': [0.9, 1.15], 'body.spin': [-180, 180], 'body.tilt': [-30, 30], 'body.relief': [0.15, 0.6], 'body.seaLevel': [0.35, 0.6],
  'body.iceCaps': [0, 0.35], 'body.bands': [4, 12], 'body.storms': [0.2, 0.9], 'body.cities': some(0.25, [0.5, 1]), 'body.civilization': [0.2, 0.7],
  'atmosphere.density': [0.2, 1], 'clouds.cover': [0, 0.55], 'clouds.softness': [0.03, 0.15], 'clouds.altitude': [0.03, 0.12], 'clouds.shadow': [0.3, 0.7],
  'rings.opacity': some(0.3, [0.6, 0.95]), 'rings.inner': [1.25, 1.6], 'rings.outer': [1.9, 2.7], 'rings.detail': [8, 30],
  'moon.count': [1, 4], 'moon.size': some(0.45, [0.05, 0.16]), 'moon.distance': [1.7, 2.8], 'moon.angle': [-180, 180], 'moon.inclination': [-35, 35],
  'satellites.count': some(0.25, [3, 12]), 'satellites.altitude': [1.2, 1.6], 'satellites.size': [0.8, 1.6], 'satellites.inclination': [-40, 40], 'satellites.trails': [0.1, 0.6],
  'stars.density': [0.25, 0.7], 'stars.brightness': [0.7, 1.2], 'stars.glints': [0.1, 0.7], 'stars.size': [0.8, 1.4], 'stars.tint': [0, 0.5], 'stars.galaxies': [0, 0.35],
  'nebula.density': some(0.75, [0.3, 0.9]), 'nebula.coverage': [0.4, 0.65], 'nebula.scale': [1.4, 3], 'nebula.warp': [0.3, 1.1], 'nebula.dust': [0.1, 0.5], 'nebula.x': [-1.5, 1.5], 'nebula.y': [-1.5, 1.5],
  'galaxy.arms': [2, 5], 'galaxy.twist': [2, 5], 'galaxy.sharpness': [1, 3.5], 'galaxy.bar': some(0.4, [0.4, 0.9]), 'galaxy.bulge': [0.3, 0.7], 'galaxy.thickness': [0.03, 0.1], 'galaxy.dust': [0.3, 0.9], 'galaxy.knots': [0.3, 0.9],
  'system.planets': [3, 8], 'system.spacing': [0.32, 0.5], 'system.planetSize': [0.8, 1.6], 'system.starSize': [0.25, 0.5], 'system.orbits': [0.2, 0.6], 'system.belt': some(0.6, [0.3, 0.8]),
  'cluster.density': [0.4, 0.9], 'cluster.size': [0.7, 1.5], 'cluster.giant': some(0.25, [0.3, 0.8]), 'cluster.lens': some(0.12, [0.15, 0.45]), 'cluster.web': [0.6, 1.2], 'cluster.haze': [0.2, 1], 'cluster.scale': [0.6, 1.6],
  'blackhole.size': [0.2, 0.4], 'blackhole.inner': [2.4, 3.6], 'blackhole.outer': [6, 13], 'blackhole.brightness': [0.7, 1.5], 'blackhole.opacity': [0.6, 0.95],
  'blackhole.swirl': [3, 10], 'blackhole.doppler': [0.3, 0.8], 'blackhole.jets': some(0.3, [0.6, 1.2]),
  'comet.size': [0.05, 0.14], 'comet.coma': [0.5, 1.2], 'comet.gas': [0.5, 1.4], 'comet.dust': [0.5, 1.4], 'comet.length': [0.7, 1.3], 'comet.curve': [-1, 1], 'comet.spread': [0.3, 0.9], 'comet.streaks': [0.4, 1], 'comet.grains': [0.1, 0.8],
  'pulsar.size': [0.12, 0.28], 'pulsar.tilt': [20, 70], 'pulsar.beam': [0.7, 1.4], 'pulsar.width': [0.1, 0.4], 'pulsar.flash': [0.4, 1], 'pulsar.field': some(0.7, [0.3, 0.8]), 'pulsar.wind': some(0.7, [0.4, 1.1]),
  'ringworld.width': [0.3, 0.8], 'ringworld.relief': [0.08, 0.24], 'ringworld.detail': [0.3, 0.9], 'ringworld.seaLevel': [0.38, 0.58], 'ringworld.walls': [0.3, 1], 'ringworld.clouds': [0.1, 0.6], 'ringworld.haze': [0.3, 1], 'ringworld.nights': [2, 5], 'ringworld.cities': some(0.6, [0.4, 1]), 'ringworld.sun': [0.3, 0.8],
  'merger.distance': [0.8, 1.6], 'merger.size': [0.45, 1], 'merger.tilt': [-70, 70], 'merger.tails': [0.5, 1.2], 'merger.reach': [0.4, 0.9], 'merger.bridge': [0.2, 1], 'merger.burst': [0.3, 1],
  'wormhole.size': [0.6, 1.1], 'wormhole.tunnel': [0, 0.8], 'wormhole.rim': [0.3, 1], 'wormhole.shimmer': [0, 0.5], 'wormhole.gas': [0.5, 1.2], 'wormhole.stars': [0.4, 1], 'wormhole.planet': some(0.7, [0.3, 0.8]), 'wormhole.sun': some(0.7, [0.4, 1]),
  'remnant.radius': [1, 1.5], 'remnant.thickness': [0.2, 0.6], 'remnant.brightness': [0.8, 1.4], 'remnant.filaments': [0.5, 1], 'remnant.lumps': [0.3, 1], 'remnant.warp': [0.2, 1], 'remnant.rim': [0, 0.9], 'remnant.glow': [0.1, 0.7], 'remnant.star': some(0.7, [0.5, 1]),
};
/** The nebula is the subject here, so it has to be there. */
const NEBULA_SCENE: Record<string, Pick> = { 'nebula.density': [0.8, 1.2], 'nebula.coverage': [0.45, 0.6], 'camera.distance': [3, 4], 'camera.pitch': [-40, 40] };
const TILTED: Record<string, Pick> = { 'camera.pitch': [18, 60] };
const PER_SCALE: Partial<Record<Scale, Record<string, Pick>>> = {
  nebula: NEBULA_SCENE,
  galaxy: { ...TILTED, 'camera.distance': [2.4, 3.4], 'nebula.density': [0, 0] },
  system: { 'camera.pitch': [15, 50], 'camera.distance': [3, 4.2] },
  blackhole: { 'camera.pitch': [5, 28], 'camera.distance': [4, 6] },
  cluster: { 'camera.distance': [3, 5] },
  ringworld: { 'camera.yaw': [-28, 28], 'camera.pitch': [-22, 6], 'camera.roll': [-12, 12], 'camera.distance': [2, 7], 'camera.x': [0, 0], 'camera.y': [0, 0], 'nebula.density': some(0.4, [0.2, 0.6]) },
  merger: { ...TILTED, 'camera.distance': [2.8, 3.6], 'camera.x': [0, 0], 'camera.y': [0, 0], 'nebula.density': [0, 0] },
  wormhole: { 'camera.yaw': [-20, 20], 'camera.pitch': [-15, 15], 'camera.distance': [3, 5] },
  comet: { 'camera.yaw': [-50, 50], 'camera.pitch': [-30, 30], 'camera.roll': [-60, 60], 'camera.distance': [3.6, 4.6], 'camera.x': [0, 0], 'camera.y': [0, 0], 'nebula.density': some(0.4, [0.2, 0.5]) },
  pulsar: { 'camera.pitch': [5, 45], 'camera.distance': [3.2, 4.8], 'nebula.density': some(0.4, [0.2, 0.5]) },
  remnant: { 'camera.pitch': [-40, 40], 'camera.distance': [3.6, 4.6], 'nebula.density': [0, 0] },
};

type Rnd = () => number;
const between = (rnd: Rnd, [a, b]: [number, number]): number => a + rnd() * (b - a);
export const newSeed = (rnd: Rnd = Math.random): number => Math.floor(rnd() * 1_000_000);

function hsl(hue: number, s: number, l: number): string {
  const f = (n: number): string => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

const allowed = (sk: string, r: Recipe): boolean => !SCHEMA[sk]!.scales || SCHEMA[sk]!.scales!.includes(r.scale);

function rollColors(doc: Document, r: Recipe, rnd: Rnd, sections?: string[]): void {
  const hue = rnd() * 360, second = hue + (rnd() < 0.5 ? between(rnd, [20, 60]) : between(rnd, [150, 210]));
  const at = (d: number, s: number, l: number): string => hsl((d + 720) % 360, s, l);
  const colors: Record<string, Record<string, Value>> = {
    style: { palette: [at(hue, 0.3, 0.045), at(hue, 0.55, 0.2), at(hue, 0.65, 0.47), at(second, 0.75, 0.7), at(second, 0.6, 0.93)] },
    light: { color: at(second, 0.6, 0.95) },
    body: { ocean: at(second, 0.55, 0.22), low: at(hue, 0.4, 0.33), mid: at(hue + 20, 0.4, 0.5), high: at(hue + 35, 0.35, 0.78), ice: at(second, 0.4, 0.95), cityColor: at(hue + 40, 0.95, 0.7) },
    atmosphere: { color: at(second, 0.75, 0.68) },
    clouds: { color: at(second, 0.3, 0.96) },
    rings: { color: at(hue + 30, 0.35, 0.75) },
    moon: { color: at(hue + 10, 0.15, 0.75) },
    satellites: { color: at(second, 0.4, 0.92) },
    nebula: { outer: at(hue, 0.6, 0.15), mid: at(hue + 15, 0.65, 0.5), core: at(second, 0.8, 0.9) },
    galaxy: { core: at(second, 0.8, 0.85), arm: at(hue, 0.75, 0.72), knot: at(hue + 60, 0.8, 0.7) },
    system: { starColor: at(second, 0.9, 0.72) },
    blackhole: { hot: at(second, 0.8, 0.92), mid: at(second, 0.85, 0.6), cool: at(hue, 0.7, 0.3), jet: at(hue, 0.9, 0.78) },
    cluster: { warm: at(second, 0.8, 0.76), cool: at(hue, 0.8, 0.76) },
    comet: { head: at(second, 0.6, 0.94), gasColor: at(hue, 0.85, 0.62), dustColor: at(second, 0.8, 0.78), rock: at(hue, 0.12, 0.5) },
    pulsar: { star: at(second, 0.6, 0.95), beamColor: at(second, 0.85, 0.75), fieldColor: at(hue, 0.7, 0.6), windColor: at(hue + 20, 0.75, 0.55) },
    ringworld: { ocean: at(second, 0.55, 0.22), low: at(hue, 0.4, 0.33), mid: at(hue + 20, 0.4, 0.5), high: at(hue + 35, 0.35, 0.85), hazeColor: at(second, 0.75, 0.68), sunColor: at(second, 0.7, 0.92), wall: at(hue, 0.12, 0.55), cityColor: at(hue + 40, 0.95, 0.7) },
    merger: { second: at(second, 0.8, 0.75), tail: at(hue, 0.75, 0.65) },
    wormhole: { deep: at(second, 0.6, 0.16), mid: at(second + 20, 0.65, 0.5), light: at(second + 40, 0.8, 0.86), planetColor: at(hue + 30, 0.6, 0.62), rimColor: at(hue, 0.8, 0.8) },
    remnant: { inner: at(second, 0.8, 0.8), mid: at(second, 0.85, 0.6), outer: at(hue, 0.7, 0.45), rimColor: at(hue + 40, 0.8, 0.6) },
  };
  for (const [sk, group] of Object.entries(colors)) {
    if (!allowed(sk, r) || (sections && !sections.includes(sk))) continue;
    for (const [k, v] of Object.entries(group)) setInDoc(doc, [sk, k], v);
  }
}

function rollKnobs(doc: Document, r: Recipe, rnd: Rnd, sk: string, keys?: string[]): void {
  if (!allowed(sk, r)) return;
  for (const [k, p] of Object.entries(SCHEMA[sk]!.params)) {
    if (keys && !keys.includes(k)) continue;
    if (sk === 'style' && p.kind === 'select') {
      const mode = k === 'mode' ? ['ramp', 'ramp', 'ramp', 'nearest', 'posterize'] : ['bayer4', 'bayer4', 'bayer8', 'checker', 'noise'];
      setInDoc(doc, [sk, k], mode[Math.floor(rnd() * mode.length)]!);
    } else if (sk === 'body' && k === 'type') {
      setInDoc(doc, [sk, k], r.scale === 'orbit' ? (['rocky', 'rocky', 'rocky', 'gas', 'gas', 'star'][Math.floor(rnd() * 6)]!) : 'rocky');
    }
    const pick = PER_SCALE[r.scale]?.[`${sk}.${k}`] ?? RANGES[`${sk}.${k}`];
    if (p.kind !== 'range' || !pick) continue;
    const v = Array.isArray(pick) ? between(rnd, pick) : rnd() < pick.chance ? between(rnd, pick.on) : pick.off;
    setInDoc(doc, [sk, k], p.step >= 1 ? Math.round(v) : Number(v.toFixed(2)));
  }
}

/** Rerolls the chosen aspects and leaves everything else, including comments and formulas. */
export function randomize(doc: Document, recipe: Recipe, aspects: Iterable<Aspect>, rnd: Rnd = Math.random): void {
  const on = new Set(aspects);
  if (on.has('shape')) setInDoc(doc, ['seed'], newSeed(rnd));
  if (on.has('colors')) rollColors(doc, recipe, rnd);
  for (const [sk, aspect] of Object.entries(SECTION_ASPECT)) if (on.has(aspect)) rollKnobs(doc, recipe, rnd, sk);
  // On the ground, the terrain and the viewpoint share one section
  if (on.has('shape')) rollKnobs(doc, recipe, rnd, 'ground', ['relief', 'detail']);
  if (on.has('camera')) rollKnobs(doc, recipe, rnd, 'ground', ['altitude', 'heading', 'look', 'lat', 'lon', 'wide']);
}

/** Rerolls the knobs and colours of some sections only. */
export function randomizeSections(doc: Document, recipe: Recipe, paths: string[], rnd: Rnd = Math.random): void {
  const groups = new Map<string, string[]>();
  for (const p of paths) { const [sk, k] = p.split('.') as [string, string]; groups.set(sk, [...(groups.get(sk) ?? []), k]); }
  for (const [sk, keys] of groups) rollKnobs(doc, recipe, rnd, sk, keys);
  rollColors(doc, recipe, rnd, [...groups.keys()]);
}

export const defaultRecipe = (): Recipe => parseRecipe('').recipe;
/** A completely new recipe, at any scale unless one is given. Only the size of the picture is kept. */
export function randomRecipe(from: Recipe, rnd: Rnd = Math.random, only?: Scale): string {
  const scale = only ?? SCALES[Math.floor(rnd() * SCALES.length)]!, a = ['Kor', 'Vel', 'Tha', 'Ori', 'Zeph', 'Nyx', 'Cal', 'Ume'], b = ['va', 'dris', 'mon', 'eth', 'ara', 'ix', 'oon', 'is'];
  const one = (l: string[]): string => l[Math.floor(rnd() * l.length)]!;
  const { doc, recipe } = parseRecipe(`name: ${one(a)}${one(b)} ${1 + Math.floor(rnd() * 98)}\nseed: 1\nscale: ${scale}\n`);
  const c = from.values.canvas!;
  for (const k of ['width', 'height']) if (c[k] !== 1024) setInDoc(doc, ['canvas', k], c[k]!);
  randomize(doc, recipe, ASPECT_LABELS.map((x) => x[0]), rnd);
  return docText(doc);
}
