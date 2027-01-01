// Which knob lives in which page. A test checks that every knob has a place at every scale.
// The canvas has none: photo mode sets its shape and its size.
import { SCHEMA, type Recipe, type Scale } from './schema.ts';

export interface Page {
  label: string; /** In the menu. Without one it gets the icon of its thing. */ icon?: string; items: string[]; scales?: readonly Scale[];
  /** The layer this page can switch off, as named in SWITCHES. Its light is on the buttons that lead to it. */
  layer?: string;
  target?: string;
}
/** `items` holds `section.key` names; `-` leaves a gap between groups, `!name` places a special control. */
export interface Thing {
  id: string; label: string; /** For the key, when the name is too long for it. */ short?: string; icon: string; group: 'scene' | 'picture'; pages: Page[];
  scales?: readonly Scale[];
  /** What G, R and S act on, as named in controls.ts. */
  target?: string;
}

const all = (sk: string, skip: string[] = []): string[] => Object.keys(SCHEMA[sk]!.params).filter((k) => !skip.includes(k)).map((k) => `${sk}.${k}`);
const PLANET: Scale[] = ['ground', 'orbit', 'system'], NEAR: Scale[] = ['ground', 'orbit'];
const NEBULA: Page = { label: 'Nebula', icon: 'nebula', layer: 'nebula', target: 'nebula', items: [...all('nebula', ['outer', 'mid', 'core']), '-', '!nebula', 'nebula.outer', 'nebula.mid', 'nebula.core'] };

export const THINGS: Thing[] = [
  { id: 'ground', label: 'Terrain', icon: 'ground', group: 'scene', scales: ['ground'], target: 'ground', pages: [
    { label: 'Land', icon: 'ground', items: ['ground.relief', 'ground.detail', '-', 'ground.lat', 'ground.lon'] },
    { label: 'View', icon: 'camera', items: ['ground.follow', 'ground.altitude', 'ground.wide', 'ground.heading', 'ground.look'] }] },
  { id: 'hole', label: 'Black hole', short: 'Hole', icon: 'hole', group: 'scene', scales: ['blackhole'], target: 'hole', pages: [
    { label: 'Hole', items: ['blackhole.size', 'blackhole.jets', '-', 'blackhole.jet'] }] },
  { id: 'disc', label: 'Disc', icon: 'rings', group: 'scene', scales: ['blackhole'], target: 'disc', pages: [
    { label: 'Disc', items: ['blackhole.inner', 'blackhole.outer', 'blackhole.brightness', 'blackhole.opacity', '-', 'blackhole.swirl', 'blackhole.doppler', '-', 'blackhole.hot', 'blackhole.mid', 'blackhole.cool'] }] },
  { id: 'ringworld', label: 'Ring world', short: 'Ring', icon: 'ringworld', group: 'scene', scales: ['ringworld'], target: 'ringworld', pages: [
    { label: 'Land', icon: 'ground', items: ['ringworld.width', 'ringworld.relief', 'ringworld.detail', 'ringworld.seaLevel', 'ringworld.walls', 'ringworld.cities', '-', 'ringworld.ocean', 'ringworld.low', 'ringworld.mid', 'ringworld.high'] },
    { label: 'Sky', icon: 'cloud', items: ['ringworld.clouds', 'ringworld.haze', 'ringworld.nights', 'ringworld.sun', '-', 'ringworld.hazeColor', 'ringworld.sunColor', 'ringworld.wall', 'ringworld.cityColor'] }] },
  { id: 'wormhole', label: 'Wormhole', icon: 'wormhole', group: 'scene', scales: ['wormhole'], target: 'wormhole', pages: [
    { label: 'Mouth', items: ['wormhole.size', 'wormhole.tunnel', 'wormhole.rim', 'wormhole.shimmer', '-', 'wormhole.rimColor'] },
    { label: 'Far side', icon: 'stars', items: ['wormhole.gas', 'wormhole.stars', 'wormhole.planet', 'wormhole.sun', '-', 'wormhole.deep', 'wormhole.mid', 'wormhole.light', 'wormhole.planetColor'] }] },
  { id: 'merger', label: 'Merger', icon: 'merger', group: 'scene', scales: ['merger'], target: 'merger', pages: [
    { label: 'Merger', items: ['merger.distance', 'merger.size', 'merger.tilt', 'merger.tails', 'merger.reach', 'merger.bridge', 'merger.burst', '-', 'merger.second', 'merger.tail'] }] },
  { id: 'galaxy', label: 'Galaxy', icon: 'galaxy', group: 'scene', scales: ['galaxy', 'merger'], target: 'view', pages: [
    { label: 'Shape', icon: 'shape', items: ['galaxy.arms', 'galaxy.twist', 'galaxy.sharpness', 'galaxy.bar', 'galaxy.bulge', 'galaxy.thickness'] },
    { label: 'Dust and colour', icon: 'nebula', items: ['galaxy.dust', 'galaxy.knots', '-', 'galaxy.core', 'galaxy.arm', 'galaxy.knot'] }] },
  { id: 'cluster', label: 'Cluster', icon: 'cluster', group: 'scene', scales: ['cluster'], target: 'view', pages: [
    { label: 'Cluster', items: ['cluster.web', 'cluster.haze', 'cluster.scale', 'cluster.density', 'cluster.size', 'cluster.giant', 'cluster.lens', '-', 'cluster.warm', 'cluster.cool'] }] },
  { id: 'star', label: 'Star', icon: 'light', group: 'scene', scales: ['system'], target: 'star', pages: [
    { label: 'Star', items: ['system.starSize', '-', 'system.starColor'] }] },
  { id: 'orbits', label: 'Orbits', icon: 'rings', group: 'scene', scales: ['system'], target: 'orbits', pages: [
    { label: 'Orbits', items: ['system.planets', 'system.spacing', 'system.planetSize', 'system.orbits', 'system.belt'] }] },
  { id: 'body', label: 'Planet', icon: 'planet', group: 'scene', scales: PLANET, target: 'body', pages: [
    { label: 'Shape', icon: 'shape', items: ['body.type', 'body.size', 'body.relief', 'body.seaLevel', 'body.iceCaps', 'body.bands', 'body.storms'] },
    { label: 'Place', icon: 'place', items: ['body.x', 'body.y', '-', 'body.spin', 'body.tilt'] },
    { label: 'Surface', icon: 'ground', items: ['body.cities', 'body.civilization', '-', 'body.ocean', 'body.low', 'body.mid', 'body.high', 'body.ice', 'body.cityColor'] },
    { label: 'Air', icon: 'cloud', items: ['!atmosphere', '!clouds', 'atmosphere.density', 'clouds.cover', 'clouds.altitude', 'clouds.softness', 'clouds.shadow', '-', 'atmosphere.color', 'clouds.color'] }] },
  { id: 'light', label: 'Light', icon: 'light', group: 'scene', scales: PLANET, target: 'light', pages: [
    { label: 'Light', icon: 'light', items: ['!pad', 'light.azimuth', 'light.elevation', '-', 'light.intensity', 'light.ambient', 'light.color'] }] },
  { id: 'around', label: 'Orbit', icon: 'rings', group: 'scene', scales: NEAR, pages: [
    { label: 'Moons', icon: 'moon', layer: 'moon', target: 'moon', items: [...all('moon', ['color', 'angle', 'inclination']), 'animation.orbit', '-', '!moon', 'moon.angle', 'moon.inclination', 'moon.color'] },
    { label: 'Satellites', icon: 'satellite', layer: 'satellites', target: 'satellites', items: [...all('satellites', ['color', 'inclination', 'spread']), 'animation.satellites', '-', '!satellites', 'satellites.inclination', 'satellites.spread', 'satellites.color'] },
    { label: 'Rings', layer: 'rings', target: 'rings', items: [...all('rings', ['color']), '-', '!rings', 'rings.color'] }] },
  { id: 'comet', label: 'Comet', icon: 'comet', group: 'scene', scales: ['comet'], target: 'comet', pages: [
    { label: 'Tails', items: ['comet.gas', 'comet.dust', 'comet.length', 'comet.spread', 'comet.curve', 'comet.streaks', 'comet.grains', '-', 'comet.gasColor', 'comet.dustColor'] },
    { label: 'Head', icon: 'planet', items: ['comet.size', 'comet.coma', '-', 'comet.head', 'comet.rock'] }] },
  { id: 'pulsar', label: 'Pulsar', icon: 'pulsar', group: 'scene', scales: ['pulsar'], target: 'pulsar', pages: [
    { label: 'Star', items: ['pulsar.size', 'pulsar.tilt', 'pulsar.beam', 'pulsar.width', 'pulsar.flash', '-', 'pulsar.star', 'pulsar.beamColor'] },
    { label: 'Around it', icon: 'rings', items: ['pulsar.field', 'pulsar.wind', '-', 'pulsar.fieldColor', 'pulsar.windColor'] }] },
  { id: 'remnant', label: 'Remnant', icon: 'remnant', group: 'scene', scales: ['remnant'], target: 'remnant', pages: [
    { label: 'Shell', items: ['remnant.radius', 'remnant.thickness', 'remnant.brightness', 'remnant.filaments', 'remnant.lumps', 'remnant.warp'] },
    { label: 'Light', icon: 'light', items: ['remnant.rim', 'remnant.glow', 'remnant.star', '-', 'remnant.inner', 'remnant.mid', 'remnant.outer', 'remnant.rimColor'] }] },
  { id: 'nebula', label: 'Nebula', icon: 'nebula', group: 'scene', scales: ['nebula'], target: 'nebula', pages: [NEBULA] },
  { id: 'sky', label: 'Sky', icon: 'stars', group: 'scene', pages: [
    { label: 'Stars', icon: 'stars', layer: 'stars', items: ['!stars', ...all('stars')] },
    { ...NEBULA, scales: SCHEMA.nebula!.scales!.filter((s) => s !== 'nebula') }] },
  { id: 'style', label: 'Style', icon: 'style', group: 'picture', pages: [
    { label: 'Pixels', icon: 'pixels', items: ['style.mode', 'style.dither', 'style.pixel', 'style.ditherStrength', 'style.levels'] },
    { label: 'Palette', icon: 'palette', items: ['style.palette', '!sets'] },
    { label: 'Tone', icon: 'tone', items: ['style.exposure', 'style.contrast', 'style.saturation', 'style.vignette', 'style.grain', 'style.scanlines'] }] },
  { id: 'camera', label: 'Camera', icon: 'camera', group: 'picture', scales: SCHEMA.camera!.scales!, target: 'view', pages: [
    { label: 'Camera', items: ['camera.distance', 'camera.x', 'camera.y', '-', 'camera.yaw', 'camera.pitch', 'camera.roll'] }] },
  { id: 'animation', label: 'Motion', icon: 'motion', group: 'picture', pages: [
    { label: 'Scene', icon: 'planet', items: ['animation.motion', ...all('animation', ['motion', 'orbit', 'satellites', 'camera', 'cameraSpeed', 'cameraReach']), '!gif'] },
    { label: 'Camera', icon: 'camera', items: ['animation.camera', 'animation.cameraSpeed', 'animation.cameraReach', '!gif', '!saver'] }] },
];

/** Switches that turn a whole layer on and off: the knob they drive, and its value when first switched on. */
export const SWITCHES: Record<string, [key: string, label: string, on: number]> = {
  atmosphere: ['density', 'Air', 0.5], clouds: ['cover', 'Clouds', 0.4], rings: ['opacity', 'Rings', 0.8], moon: ['size', 'Moons', 0.1],
  satellites: ['count', 'Satellites', 8], nebula: ['density', 'Nebula', 0.5], stars: ['density', 'Stars', 0.5],
};

/** Is this layer in the picture? */
export const isOn = (r: Recipe, layer: string): boolean => (r.values[layer]![SWITCHES[layer]![0]] as number) > 0;

const has = (item: string, scale: Scale): boolean => {
  const sk = item.startsWith('!') ? item.slice(1) : item.split('.')[0]!, only = SCHEMA[sk]?.scales;
  return !only || only.includes(scale);
};
export const thingsFor = (scale: Scale): Thing[] =>
  THINGS.filter((t) => !t.scales || t.scales.includes(scale)).map((t) => ({ ...t, pages: t.pages.filter((p) => !p.scales || p.scales.includes(scale)).map((p) => ({ ...p, items: p.items.filter((i) => i === '-' || has(i, scale)) })) }));

