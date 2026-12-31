// Which knob lives in which panel. A test checks that every knob has a place at every scale.
import { SCHEMA, type Scale } from './schema.ts';

export interface Page { label: string; items: string[] }
/** `items` holds `section.key` names; `-` draws a groove between groups, `!name` places a special control. */
export interface Thing {
  id: string; label: string; icon: string; group: 'scene' | 'picture'; pages: Page[];
  scales?: readonly Scale[];
  /** What G, R and S act on, as named in controls.ts. */
  target?: string;
}

const all = (sk: string, skip: string[] = []): string[] => Object.keys(SCHEMA[sk]!.params).filter((k) => !skip.includes(k)).map((k) => `${sk}.${k}`);
const PLANET: Scale[] = ['ground', 'orbit', 'system'];

export const THINGS: Thing[] = [
  { id: 'ground', label: 'Terrain', icon: 'ground', group: 'scene', scales: ['ground'], target: 'ground', pages: [
    { label: 'Land', items: ['ground.relief', 'ground.detail', '-', 'ground.lat', 'ground.lon'] },
    { label: 'View', items: ['ground.altitude', 'ground.wide', 'ground.heading', 'ground.look'] }] },
  { id: 'hole', label: 'Black hole', icon: 'hole', group: 'scene', scales: ['blackhole'], target: 'hole', pages: [
    { label: 'Hole', items: ['blackhole.size', 'blackhole.jets', '-', 'blackhole.jet'] }] },
  { id: 'disc', label: 'Disc', icon: 'rings', group: 'scene', scales: ['blackhole'], target: 'disc', pages: [
    { label: 'Disc', items: ['blackhole.inner', 'blackhole.outer', 'blackhole.brightness', 'blackhole.opacity', '-', 'blackhole.swirl', 'blackhole.doppler', '-', 'blackhole.hot', 'blackhole.mid', 'blackhole.cool'] }] },
  { id: 'galaxy', label: 'Galaxy', icon: 'galaxy', group: 'scene', scales: ['galaxy'], target: 'view', pages: [
    { label: 'Shape', items: ['galaxy.arms', 'galaxy.twist', 'galaxy.sharpness', 'galaxy.bar', 'galaxy.bulge', 'galaxy.thickness'] },
    { label: 'Dust and colour', items: ['galaxy.dust', 'galaxy.knots', '-', 'galaxy.core', 'galaxy.arm', 'galaxy.knot'] }] },
  { id: 'cluster', label: 'Cluster', icon: 'cluster', group: 'scene', scales: ['cluster'], target: 'view', pages: [
    { label: 'Cluster', items: ['cluster.web', 'cluster.haze', 'cluster.scale', 'cluster.density', 'cluster.size', 'cluster.giant', 'cluster.lens', '-', 'cluster.warm', 'cluster.cool'] }] },
  { id: 'star', label: 'Star', icon: 'light', group: 'scene', scales: ['system'], target: 'star', pages: [
    { label: 'Star', items: ['system.starSize', '-', 'system.starColor'] }] },
  { id: 'orbits', label: 'Orbits', icon: 'rings', group: 'scene', scales: ['system'], target: 'orbits', pages: [
    { label: 'Orbits', items: ['system.planets', 'system.spacing', 'system.planetSize', 'system.orbits', 'system.belt'] }] },
  { id: 'body', label: 'Planet', icon: 'planet', group: 'scene', scales: PLANET, target: 'body', pages: [
    { label: 'Shape', items: ['body.type', 'body.size', 'body.relief', 'body.seaLevel', 'body.iceCaps', 'body.bands', 'body.storms'] },
    { label: 'Place', items: ['body.x', 'body.y', '-', 'body.spin', 'body.tilt'] },
    { label: 'Surface', items: ['body.cities', 'body.civilization', '-', 'body.ocean', 'body.low', 'body.mid', 'body.high', 'body.ice', 'body.cityColor'] },
    { label: 'Air', items: ['!atmosphere', '!clouds', 'atmosphere.density', 'clouds.cover', 'clouds.altitude', 'clouds.softness', 'clouds.shadow', '-', 'atmosphere.color', 'clouds.color'] }] },
  { id: 'light', label: 'Light', icon: 'light', group: 'scene', scales: PLANET, target: 'light', pages: [
    { label: 'Light', items: ['!pad', 'light.azimuth', 'light.elevation', '-', 'light.intensity', 'light.ambient', 'light.color'] }] },
  { id: 'moon', label: 'Moons', icon: 'moons', group: 'scene', scales: ['ground', 'orbit'], target: 'moon', pages: [
    { label: 'Moons', items: ['!moon', ...all('moon', ['color', 'angle', 'inclination']), '-', 'moon.angle', 'moon.inclination', 'moon.color'] }] },
  { id: 'satellites', label: 'Satellites', icon: 'sats', group: 'scene', scales: ['ground', 'orbit'], target: 'satellites', pages: [
    { label: 'Satellites', items: ['!satellites', ...all('satellites', ['color', 'inclination', 'spread']), '-', 'satellites.inclination', 'satellites.spread', 'satellites.color'] }] },
  { id: 'rings', label: 'Rings', icon: 'rings', group: 'scene', scales: ['ground', 'orbit'], target: 'rings', pages: [
    { label: 'Rings', items: ['!rings', ...all('rings', ['color']), '-', 'rings.color'] }] },
  { id: 'nebula', label: 'Nebula', icon: 'nebula', group: 'scene', scales: SCHEMA.nebula!.scales!, target: 'nebula', pages: [
    { label: 'Nebula', items: ['!nebula', ...all('nebula', ['outer', 'mid', 'core']), '-', 'nebula.outer', 'nebula.mid', 'nebula.core'] }] },
  { id: 'stars', label: 'Stars', icon: 'stars', group: 'scene', pages: [{ label: 'Stars', items: ['!stars', ...all('stars')] }] },
  { id: 'style', label: 'Style', icon: 'style', group: 'picture', pages: [
    { label: 'Pixels', items: ['style.mode', 'style.dither', 'style.pixel', 'style.ditherStrength', 'style.levels'] },
    { label: 'Palette', items: ['style.palette', '!sets'] },
    { label: 'Tone', items: ['style.exposure', 'style.contrast', 'style.saturation', 'style.vignette', 'style.grain', 'style.scanlines'] }] },
  { id: 'camera', label: 'Camera', icon: 'camera', group: 'picture', scales: SCHEMA.camera!.scales!, target: 'view', pages: [
    { label: 'Camera', items: ['camera.distance', 'camera.x', 'camera.y', '-', 'camera.yaw', 'camera.pitch', 'camera.roll', '!photo'] }] },
  { id: 'canvas', label: 'Canvas', icon: 'canvas', group: 'picture', pages: [
    { label: 'Canvas', items: [...all('canvas'), '-', '!photo'] }] },
  { id: 'animation', label: 'Motion', icon: 'motion', group: 'picture', pages: [
    { label: 'Motion', items: ['animation.motion', ...all('animation', ['motion']), '!gif'] }] },
];

/** Upright faders, for loose values you nudge by eye. Everything else is a slider. */
export const FADERS = new Set(['body.spin', 'body.tilt', 'light.intensity', 'light.ambient', 'moon.angle', 'moon.inclination', 'satellites.inclination',
  'satellites.spread', 'camera.yaw', 'camera.pitch', 'camera.roll', 'blackhole.swirl', 'blackhole.doppler']);

/** Rockers that turn a whole layer on and off: the knob they drive, and its value when first switched on. */
export const SWITCHES: Record<string, [key: string, label: string, on: number]> = {
  atmosphere: ['density', 'Air', 0.5], clouds: ['cover', 'Clouds', 0.4], rings: ['opacity', 'Rings', 0.8], moon: ['size', 'Moons', 0.1],
  satellites: ['count', 'Satellites', 8], nebula: ['density', 'Nebula', 0.5], stars: ['density', 'Stars', 0.5],
};

const has = (item: string, scale: Scale): boolean => {
  const sk = item.startsWith('!') ? item.slice(1) : item.split('.')[0]!, only = SCHEMA[sk]?.scales;
  return !only || only.includes(scale);
};
export const thingsFor = (scale: Scale): Thing[] =>
  THINGS.filter((t) => !t.scales || t.scales.includes(scale)).map((t) => ({ ...t, pages: t.pages.map((p) => ({ ...p, items: p.items.filter((i) => i === '-' || has(i, scale)) })) }));

