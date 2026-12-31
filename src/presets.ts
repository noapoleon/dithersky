import { parse } from 'yaml';

export interface Preset { id: string; name: string; about: string; scale: string; text: string }

const files = import.meta.glob<string>('./presets/*.yaml', { query: '?raw', import: 'default', eager: true });

/** Shown first; the rest sit under "More". */
export const FEATURED = ['01-nl-42b', '02-low-orbit', '03-pale-blue', '06-dead-moon', '09-violet-dusk', '11-rose-cloud', '14-barred-pixel'];

/** Every YAML file in src/presets, ordered by file name. */
export const PRESETS: Preset[] = Object.keys(files).sort().map((path) => {
  const text = files[path]!;
  const meta = parse(text) as { name: string; about?: string; scale: string };
  return { id: path.replace(/^.*\/|\.yaml$/g, ''), name: meta.name, about: meta.about ?? '', scale: meta.scale, text };
});
