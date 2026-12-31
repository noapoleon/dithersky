// Single source of truth: every knob is declared here once. The UI, the YAML
// defaults and the shader uniforms (`section_key`) are all derived from it.

/** The shader numbers the scales in this order, so new ones go at the end. */
export const SCALES = ['ground', 'orbit', 'system', 'nebula', 'galaxy', 'cluster', 'blackhole', 'comet', 'pulsar', 'remnant', 'ringworld', 'merger', 'wormhole'] as const;
export type Scale = (typeof SCALES)[number];
/** The stops of the scale slider, small to large. Every second one has its name below the line. */
export const DIAL: readonly { scale: Scale; label: string }[] = [
  { scale: 'ground', label: 'Ground' }, { scale: 'ringworld', label: 'Ring world' }, { scale: 'orbit', label: 'Orbit' }, { scale: 'comet', label: 'Comet' }, { scale: 'system', label: 'System' }, { scale: 'pulsar', label: 'Pulsar' },
  { scale: 'nebula', label: 'Nebula' }, { scale: 'remnant', label: 'Remnant' }, { scale: 'galaxy', label: 'Galaxy' }, { scale: 'merger', label: 'Merger' }, { scale: 'cluster', label: 'Cluster' }, { scale: 'wormhole', label: 'Wormhole' }, { scale: 'blackhole', label: 'Black hole' },
];

export type Param =
  | { kind: 'range'; label: string; def: number; min: number; max: number; step: number; basic?: boolean; log?: boolean }
  | { kind: 'color'; label: string; def: string; basic?: boolean }
  | { kind: 'select'; label: string; def: string; options: readonly string[]; basic?: boolean }
  | { kind: 'palette'; label: string; def: readonly string[]; basic?: boolean };

export interface Section {
  label: string;
  scales?: readonly Scale[];
  params: Record<string, Param>;
}

const r = (label: string, def: number, min: number, max: number, step = 0.01, basic = false): Param =>
  ({ kind: 'range', label, def, min, max, step, basic });
const c = (label: string, def: string, basic = false): Param => ({ kind: 'color', label, def, basic });
const s = (label: string, def: string, options: readonly string[], basic = false): Param =>
  ({ kind: 'select', label, def, options, basic });

const PLANET = ['ground', 'orbit', 'system'] as const;

export const SCHEMA: Record<string, Section> = {
  style: {
    label: 'Style',
    params: {
      mode: s('Colour mode', 'ramp', ['smooth', 'posterize', 'ramp', 'nearest'], true),
      pixel: r('Pixel size', 3, 1, 32, 1, true),
      palette: { kind: 'palette', label: 'Palette', def: ['#0A0A0D', '#6E1027', '#E0284F', '#F4C9D2', '#ECE8E1'], basic: true },
      dither: s('Dither', 'bayer4', ['none', 'checker', 'bayer4', 'bayer8', 'noise'], true),
      ditherStrength: r('Dither strength', 0.8, 0, 1.5),
      levels: r('Posterize levels', 5, 2, 16, 1),
      exposure: r('Exposure', 1, 0.1, 4),
      contrast: r('Contrast', 1, 0.3, 2.5),
      saturation: r('Saturation', 1, 0, 2),
      vignette: r('Vignette', 0, 0, 1),
      grain: r('Grain', 0, 0, 0.5),
      scanlines: r('Scanlines', 0, 0, 1),
    },
  },
  canvas: {
    label: 'Canvas',
    params: {
      width: r('Width', 1024, 64, 4096, 1),
      height: r('Height', 1024, 64, 4096, 1),
      x: r('Frame X', 0, -4, 4, 0.001),
      y: r('Frame Y', 0, -4, 4, 0.001),
      size: r('Frame size', 1, 0.05, 4, 0.001),
    },
  },
  camera: {
    label: 'Camera',
    scales: SCALES.filter((x) => x !== 'ground'),
    params: {
      yaw: r('Orbit', 0, -180, 180, 0.5),
      pitch: r('Pitch', 0, -90, 90, 0.5),
      roll: r('Roll', 0, -180, 180, 0.5),
      distance: r('Distance', 4, 0.4, 20, 0.01),
      x: r('Shift X', 0, -2, 2),
      y: r('Shift Y', 0, -2, 2),
    },
  },
  ground: {
    label: 'Ground view',
    scales: ['ground'],
    params: {
      altitude: r('Altitude', 0.14, 0.01, 0.8, 0.005, true),
      relief: r('Terrain height', 0.12, 0, 0.4, 0.005, true),
      detail: r('Fine detail', 0.5, 0, 1.5),
      heading: r('Heading', 0, -180, 180, 0.5),
      look: r('Look up/down', 0, -60, 60, 0.5),
      lat: r('Latitude', 30, -90, 90, 0.5),
      lon: r('Longitude', 0, -180, 180, 0.5),
      wide: r('Wide angle', 0.6, 0, 1),
      follow: s('Follow', 'land', ['land', 'sky']),
    },
  },
  light: {
    label: 'Light',
    scales: PLANET,
    params: {
      azimuth: r('Azimuth', 50, -180, 180, 1, true),
      elevation: r('Elevation', 30, -90, 90, 1, true),
      intensity: r('Intensity', 1.1, 0, 3),
      ambient: r('Ambient', 0.03, 0, 0.6),
      color: c('Colour', '#FFF4E6'),
    },
  },
  body: {
    label: 'Planet',
    scales: PLANET,
    params: {
      type: s('Type', 'rocky', ['rocky', 'gas', 'star'], true),
      x: r('Position X', 0, -2, 2),
      y: r('Position Y', 0, -2, 2),
      size: r('Size', 1, 0.1, 3),
      spin: r('Spin', 0, -180, 180, 0.5),
      tilt: r('Axial tilt', 15, -90, 90, 0.5),
      relief: r('Surface relief', 0.25, 0, 1),
      seaLevel: r('Sea level', 0.5, 0, 1, 0.005, true),
      iceCaps: r('Ice caps', 0.12, 0, 1, 0.01, true),
      bands: r('Gas bands', 6, 1, 20, 0.5),
      storms: r('Turbulence', 0.4, 0, 1.5),
      cities: r('City brightness', 0, 0, 1),
      civilization: r('Civilization', 0.35, 0, 1),
      ocean: c('Ocean / deep', '#14406B', true),
      low: c('Lowland', '#3F7D3A', true),
      mid: c('Midland', '#9A7B4A', true),
      high: c('Highland', '#CDBFA8', true),
      ice: c('Ice', '#F2F6FA'),
      cityColor: c('City colour', '#FFC46B'),
    },
  },
  atmosphere: {
    label: 'Atmosphere',
    scales: PLANET,
    params: {
      density: r('Density', 0.5, 0, 2, 0.01, true),
      color: c('Colour', '#6FB4FF', true),
    },
  },
  clouds: {
    label: 'Clouds',
    scales: PLANET,
    params: {
      cover: r('Cover', 0.4, 0, 1, 0.01, true),
      softness: r('Softness', 0.08, 0.005, 0.4, 0.005),
      altitude: r('Altitude', 0.07, 0.005, 0.4, 0.005),
      shadow: r('Shadow', 0.5, 0, 1),
      color: c('Colour', '#FFFFFF'),
    },
  },
  rings: {
    label: 'Rings',
    scales: ['ground', 'orbit'],
    params: {
      opacity: r('Opacity', 0, 0, 1, 0.01, true),
      inner: r('Inner radius', 1.35, 1.02, 4),
      outer: r('Outer radius', 2.2, 1.1, 5),
      detail: r('Ringlets', 14, 1, 60, 1),
      color: c('Colour', '#D9C7A8'),
    },
  },
  moon: {
    label: 'Moons',
    scales: ['ground', 'orbit'],
    params: {
      count: r('Number', 1, 1, 8, 1),
      size: r('Size', 0, 0, 0.6),
      distance: r('Distance', 2.2, 1.2, 6),
      angle: r('Orbit angle', 40, -180, 180, 1),
      inclination: r('Inclination', 25, -90, 90, 1),
      color: c('Colour', '#C9C4BC'),
    },
  },
  satellites: {
    label: 'Satellites',
    scales: ['ground', 'orbit'],
    params: {
      count: r('Number', 0, 0, 24, 1, true),
      altitude: r('Orbit radius', 1.35, 1.05, 3),
      size: r('Size', 1, 0.2, 4),
      inclination: r('Inclination', 20, -90, 90, 1),
      spread: r('Orbit variety', 0.4, 0, 1),
      trails: r('Trails', 0.3, 0, 1),
      blink: r('Blinking light', 0.7, 0, 1),
      color: c('Colour', '#ECE8E1'),
    },
  },
  stars: {
    label: 'Stars',
    params: {
      density: r('Density', 0.5, 0, 1, 0.01, true),
      brightness: r('Brightness', 0.9, 0, 2),
      glints: r('Glints', 0.4, 0, 1),
      size: r('Size', 1, 0.5, 4),
      tint: r('Colour variety', 0.3, 0, 1),
      galaxies: r('Distant galaxies', 0.1, 0, 1),
    },
  },
  nebula: {
    label: 'Nebula',
    scales: SCALES.filter((x) => x !== 'cluster'),
    params: {
      density: r('Density', 0.5, 0, 2, 0.01, true),
      coverage: r('Coverage', 0.5, 0, 1, 0.01, true),
      scale: r('Scale', 2, 0.3, 8),
      warp: r('Warp', 0.6, 0, 2),
      dust: r('Dark dust', 0.3, 0, 1),
      x: r('Offset X', 0, -3, 3),
      y: r('Offset Y', 0, -3, 3),
      outer: c('Outer', '#3B0A1C', true),
      mid: c('Middle', '#C2224A', true),
      core: c('Core', '#FFD9DF', true),
    },
  },
  galaxy: {
    label: 'Galaxy',
    scales: ['galaxy', 'merger'],
    params: {
      arms: r('Arms', 2, 1, 8, 1, true),
      twist: r('Twist', 3.2, -8, 8, 0.05, true),
      sharpness: r('Arm sharpness', 2, 0.3, 8, 0.05),
      bar: r('Central bar', 0, 0, 1),
      bulge: r('Core size', 0.45, 0, 1.5, 0.01, true),
      thickness: r('Thickness', 0.06, 0.01, 0.4, 0.005),
      dust: r('Dust lanes', 0.6, 0, 1.5),
      knots: r('Star nurseries', 0.5, 0, 1.5),
      core: c('Core colour', '#FFE2B0', true),
      arm: c('Arm colour', '#7FA7FF', true),
      knot: c('Knot colour', '#FF6FA0', true),
    },
  },
  system: {
    label: 'System',
    scales: ['system'],
    params: {
      planets: r('Planets', 6, 1, 10, 1, true),
      spacing: r('Spacing', 0.42, 0.15, 1, 0.01, true),
      planetSize: r('Planet size', 1, 0.3, 2.5),
      starSize: r('Star size', 0.36, 0.05, 1, 0.01, true),
      starColor: c('Star colour', '#FFC861', true),
      orbits: r('Orbit lines', 0.35, 0, 1),
      belt: r('Asteroid belt', 0.5, 0, 1),
    },
  },
  cluster: {
    label: 'Galaxy cluster',
    scales: ['cluster'],
    params: {
      density: r('Density', 0.6, 0, 1, 0.01, true),
      size: r('Galaxy size', 1, 0.3, 3, 0.01, true),
      giant: r('Central giant', 0, 0, 1.5, 0.01, true),
      lens: r('Lensing', 0, 0, 0.9, 0.01, true),
      web: r('Strings', 0.8, 0, 1.5, 0.01, true),
      haze: r('Clouds', 0.5, 0, 1.5, 0.01, true),
      scale: r('Bubble size', 1, 0.4, 2.5, 0.01, true),
      warm: c('Old galaxies', '#FFC98F', true),
      cool: c('Young galaxies', '#8FB4FF', true),
    },
  },
  blackhole: {
    label: 'Black hole',
    scales: ['blackhole'],
    params: {
      size: r('Size', 0.3, 0.05, 1, 0.01, true),
      inner: r('Disc inner edge', 2.8, 1.5, 8, 0.05),
      outer: r('Disc outer edge', 9, 3, 20, 0.1, true),
      brightness: r('Disc brightness', 1, 0, 3, 0.01, true),
      opacity: r('Disc opacity', 0.8, 0, 1),
      swirl: r('Swirl', 6, 0, 20, 0.1),
      doppler: r('Doppler beaming', 0.6, 0, 1),
      jets: r('Jets', 0, 0, 2, 0.01, true),
      hot: c('Inner disc', '#FFF3D6', true),
      mid: c('Middle disc', '#FF9A3C', true),
      cool: c('Outer disc', '#8A1E12', true),
      jet: c('Jet colour', '#8FB4FF'),
    },
  },
  comet: {
    label: 'Comet',
    scales: ['comet'],
    params: {
      size: r('Nucleus size', 0.09, 0.02, 0.4, 0.01, true),
      coma: r('Glow', 0.8, 0, 2, 0.01, true),
      gas: r('Gas tail', 1, 0, 2, 0.01, true),
      dust: r('Dust tail', 1, 0, 2, 0.01, true),
      length: r('Tail length', 1, 0.3, 2),
      curve: r('Tail curve', 0.6, -1.5, 1.5),
      spread: r('Tail width', 0.5, 0.1, 1.2),
      streaks: r('Streaks', 0.7, 0, 1),
      grains: r('Sparkle', 0.4, 0, 1),
      head: c('Glow colour', '#E8FFF0', true),
      gasColor: c('Gas colour', '#5AB4FF', true),
      dustColor: c('Dust colour', '#FFD9A0', true),
      rock: c('Rock colour', '#8A8078'),
    },
  },
  pulsar: {
    label: 'Pulsar',
    scales: ['pulsar'],
    params: {
      size: r('Star size', 0.2, 0.05, 0.6, 0.01, true),
      tilt: r('Beam angle', 40, 0, 90, 1, true),
      beam: r('Beams', 1, 0, 2, 0.01, true),
      width: r('Beam width', 0.22, 0.03, 0.8),
      flash: r('Flash', 0.7, 0, 1.5),
      field: r('Field lines', 0.5, 0, 1, 0.01, true),
      wind: r('Glowing wind', 0.6, 0, 1.5, 0.01, true),
      star: c('Star colour', '#EAF6FF', true),
      beamColor: c('Beam colour', '#8FD0FF', true),
      fieldColor: c('Field colour', '#6A7CFF'),
      windColor: c('Wind colour', '#C05AFF', true),
    },
  },
  remnant: {
    label: 'Remnant',
    scales: ['remnant'],
    params: {
      radius: r('Size', 1.25, 0.4, 2, 0.01, true),
      thickness: r('Shell thickness', 0.28, 0.05, 1),
      brightness: r('Brightness', 1, 0, 3, 0.01, true),
      filaments: r('Threads', 0.8, 0, 1, 0.01, true),
      lumps: r('Unevenness', 0.6, 0, 1.5),
      warp: r('Tangle', 0.5, 0, 2),
      rim: r('Shock wave', 0.5, 0, 1.5, 0.01, true),
      glow: r('Inner glow', 0.4, 0, 1.5),
      star: r('Leftover star', 0.7, 0, 1.5),
      inner: c('Inner', '#6FE0D0', true),
      mid: c('Middle', '#FF8A4A', true),
      outer: c('Outer', '#D0305A', true),
      rimColor: c('Shock wave', '#6A8CFF', true),
    },
  },
  ringworld: {
    label: 'Ring world',
    scales: ['ringworld'],
    params: {
      width: r('Ring width', 0.5, 0.15, 1.2, 0.01, true),
      relief: r('Terrain height', 0.14, 0, 0.4, 0.005, true),
      detail: r('Fine detail', 0.5, 0, 1.5),
      seaLevel: r('Sea level', 0.5, 0, 1, 0.005, true),
      walls: r('Rim walls', 0.5, 0, 1.5, 0.01, true),
      clouds: r('Clouds', 0.4, 0, 1, 0.01, true),
      haze: r('Air', 0.6, 0, 2, 0.01, true),
      nights: r('Nights', 3, 0, 8, 1, true),
      cities: r('City lights', 0.5, 0, 1),
      sun: r('Sun size', 0.5, 0, 1.5),
      ocean: c('Ocean', '#14406B', true),
      low: c('Lowland', '#3F7D3A', true),
      mid: c('Midland', '#9A7B4A', true),
      high: c('Highland', '#E6DCCB', true),
      hazeColor: c('Air colour', '#6FB4FF', true),
      sunColor: c('Sun colour', '#FFE9B8', true),
      wall: c('Wall colour', '#8C93A0'),
      cityColor: c('City colour', '#FFC46B'),
    },
  },
  merger: {
    label: 'Merger',
    scales: ['merger'],
    params: {
      distance: r('Distance apart', 1.15, 0.2, 2.4, 0.01, true),
      size: r('Second galaxy', 0.7, 0.2, 1.2, 0.01, true),
      tilt: r('Tilt', 35, -90, 90, 1, true),
      tails: r('Tails', 0.8, 0, 1.5, 0.01, true),
      reach: r('Tail length', 0.6, 0.1, 1),
      bridge: r('Bridge', 0.6, 0, 1.5, 0.01, true),
      burst: r('New stars', 0.6, 0, 1.5, 0.01, true),
      second: c('Second galaxy', '#FFC08A', true),
      tail: c('Tail colour', '#7FA7FF', true),
    },
  },
  wormhole: {
    label: 'Wormhole',
    scales: ['wormhole'],
    params: {
      size: r('Size', 0.8, 0.2, 2, 0.01, true),
      tunnel: r('Tunnel length', 0.2, 0, 2, 0.01, true),
      rim: r('Bright edge', 0.6, 0, 1.5, 0.01, true),
      shimmer: r('Shimmer', 0.3, 0, 1),
      gas: r('Far nebula', 0.8, 0, 1.5, 0.01, true),
      stars: r('Far stars', 0.7, 0, 1),
      planet: r('Far planet', 0.5, 0, 1.2, 0.01, true),
      sun: r('Far sun', 0.6, 0, 1.5, 0.01, true),
      deep: c('Far sky, dark', '#2A0F3A', true),
      mid: c('Far sky, middle', '#C2558A', true),
      light: c('Far sky, light', '#FFE0B0', true),
      planetColor: c('Planet colour', '#E8A060', true),
      rimColor: c('Edge colour', '#9FD8FF', true),
    },
  },
  animation: {
    label: 'Animation',
    params: {
      duration: r('Loop length (s)', 6, 1, 60, 0.5),
      fps: r('GIF fps', 15, 5, 30, 1),
      motion: s('Motion', 'continuous', ['continuous', 'swing']),
      spin: r('Turns per loop', 0.25, -4, 4, 0.05),
      clouds: r('Cloud turns', 0, -3, 3, 0.05),
      orbit: r('Moon orbits', 0.25, -4, 4, 0.05),
      satellites: r('Satellite orbits', 1, -4, 4, 0.05),
      twinkle: r('Twinkle', 0.6, 0, 1),
      drift: r('Gas drift', 0.15, 0, 1),
      camera: s('Camera move', 'still', ['still', 'orbit', 'poles', 'drift', 'push', 'flyby']),
      cameraSpeed: r('Moves per loop', 0.25, -4, 4, 0.05),
      cameraReach: r('How far', 0.5, 0, 1),
    },
  },
};

export interface FnSpec {
  label: string;
  ret: 'float' | 'vec3';
  args: string;
  def: string;
  help: string;
  scales?: readonly Scale[];
}

/** User-editable maths. Each entry becomes a GLSL function with this name. */
export const FUNCTIONS: Record<string, FnSpec> = {
  height: {
    label: 'Terrain height', ret: 'float', args: 'vec3 p', scales: PLANET,
    def: 'fbm(warp(p*1.6, 0.35), 6)',
    help: 'p is a point on the unit sphere. Return 0 (deep) to 1 (peak).',
  },
  clouds: {
    label: 'Cloud thickness', ret: 'float', args: 'vec3 p', scales: PLANET,
    def: 'fbm(warp(p*vec3(1.8, 4, 1.8), 0.5), 5)',
    help: 'p is on the unit sphere. Stretch an axis to get streaks.',
  },
  surface: {
    label: 'Surface colour', ret: 'vec3', args: 'vec3 p, float h, vec3 base', scales: PLANET,
    def: 'base',
    help: 'h is the height, base the colour from the knobs. Return a colour.',
  },
  nebula: {
    label: 'Nebula density', ret: 'float', args: 'vec3 p', scales: SCALES.filter((x) => x !== 'cluster'),
    def: 'fbm(warp(p, nebula_warp), 5)',
    help: 'p is a point in space, already multiplied by the Scale knob.',
  },
  galaxy: {
    label: 'Galaxy pattern', ret: 'float', args: 'vec3 p, float r, float a', scales: ['galaxy', 'merger'],
    def: 'spiral(r, a, galaxy_arms, galaxy_twist, galaxy_sharpness) * (0.35 + 1.1*fbm(p*5, 4))',
    help: 'r is the distance from the core, a the angle in radians.',
  },
  disc: {
    label: 'Accretion disc', ret: 'float', args: 'float r, float a', scales: ['blackhole'],
    def: '0.25 + 1.3*ridged(vec3(cos(a)*1.6, sin(a)*1.6, r*1.5), 4)',
    help: 'r is the distance in black hole radii, a the angle, already swirled.',
  },
  land: {
    label: 'Ring land', ret: 'float', args: 'vec3 p', scales: ['ringworld'],
    def: 'fbm(warp(p*3.2, 0.35), 6)',
    help: 'p is a point on a ring of radius 1. Return 0 (deep) to 1 (peak).',
  },
  shell: {
    label: 'Remnant threads', ret: 'float', args: 'vec3 p', scales: ['remnant'],
    def: 'ridged(warp(p*1.5, remnant_warp), 5)',
    help: 'p is a point in space, with the blast at the middle. Return 0 (empty) to 1 (bright).',
  },
  background: {
    label: 'Background', ret: 'vec3', args: 'vec3 dir, vec3 base',
    def: 'base',
    help: 'dir is the view direction, base the stars and nebula. Return a colour.',
  },
  post: {
    label: 'Final shader', ret: 'vec3', args: 'vec3 color, vec2 uv',
    def: 'color',
    help: 'Runs on every pixel before the palette. uv goes from -1 to 1.',
  },
};

export type Value = number | string | string[];
export interface Recipe {
  name: string;
  seed: number;
  scale: Scale;
  values: Record<string, Record<string, Value>>;
  functions: Record<string, string>;
  /** Extra GLSL helper functions, shared by all the functions above. */
  helpers: string;
}
