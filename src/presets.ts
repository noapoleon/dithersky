import { parse } from 'yaml';
import type { Base } from './link.ts';
import type { Scale } from './schema.ts';

export interface Preset { id: string; name: string; about: string; scale: string; text: string }

const files = import.meta.glob<string>('./presets/*.yaml', { query: '?raw', import: 'default', eager: true });

/** The keys above the pictures: a few favourites, then by what is in the picture. */
export type Kind = 'best' | Scale;
export const KINDS: [Kind, string][] = [['best', 'Best'], ['orbit', 'Planets'], ['ground', 'Ground'], ['ringworld', 'Rings'], ['system', 'Systems'], ['comet', 'Comets'], ['pulsar', 'Pulsars'], ['nebula', 'Nebulae'],
  ['remnant', 'Remnants'], ['galaxy', 'Galaxies'], ['merger', 'Mergers'], ['cluster', 'Clusters'], ['blackhole', 'Holes'], ['wormhole', 'Portals']];
/** The favourites, in the order they are shown. */
export const FEATURED = ['01-nl-42b', '22-cobalt-crescent', '17-quasar', '39-the-long-shore', '33-long-hair', '11-rose-cloud', '43-the-way-through', '27-supernova', '14-barred-pixel'];

/** Every YAML file in src/presets, ordered by file name. */
export const PRESETS: Preset[] = Object.keys(files).sort().map((path) => {
  const text = files[path]!;
  const meta = parse(text) as { name: string; about?: string; scale: string };
  return { id: path.replace(/^.*\/|\.yaml$/g, ''), name: meta.name, about: meta.about ?? '', scale: meta.scale, text };
});

/** What share links can build on: every preset, and the looks some had before. See link.ts before you change a preset. */
const old = import.meta.glob<string>('./presets/old/*.yaml', { query: '?raw', import: 'default', eager: true });
export const BASES: Base[] = [...PRESETS, ...Object.entries(old).map(([path, text]) => ({ id: path.replace(/^.*\/|\.yaml$/g, ''), text }))];

export const presetsOf = (kind: Kind): Preset[] => (kind === 'best' ? FEATURED.map((id) => PRESETS.find((p) => p.id === id)!) : PRESETS.filter((p) => p.scale === kind));
