// Keeps share links honest. tests/links.json holds links as people have them, and a fingerprint of what each one must open.
// Usage: npm run links. It adds a link for every new preset and never touches the ones already there.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { TABLE } from '../src/link-table.ts';
import { encodeLink, linkName, readLink, type Base } from '../src/link.ts';
import { VERSION, parseRecipe } from '../src/recipe.ts';
import { FUNCTIONS } from '../src/schema.ts';

export interface Kept { link: string; /** How many settings there were then. Later ones are not part of the fingerprint. */ settings: number; is: string }
const FILE = new URL('../tests/links.json', import.meta.url), dir = new URL('../src/presets/', import.meta.url);
const yaml = (d: URL): Base[] => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.yaml')).sort().map((f) => ({ id: f.replace('.yaml', ''), text: readFileSync(new URL(f, d), 'utf8') })) : []);
export const bases = (): Base[] => [...yaml(dir), ...yaml(new URL('old/', dir))];
export const kept = (): Kept[] => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Kept[] : []);
export function fingerprint(text: string, settings: number): string {
  const { recipe: r } = parseRecipe(text), parts = [r.name, r.seed, r.scale, r.helpers];
  for (const [path] of TABLE.slice(0, settings)) { const [s, k] = path!.split('.') as [string, string]; parts.push(`${path}=${String(r.values[s]?.[k]).toLowerCase()}`); }
  for (const [k, f] of Object.entries(r.functions)) if (f !== FUNCTIONS[k]!.def) parts.push(`${k}=${f}`);
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);
}
export const keep = async (link: string): Promise<Kept> => ({ link, settings: TABLE.length, is: fingerprint((await readLink(link, bases()))!, TABLE.length) });

if (import.meta.main) {
  const all = kept(), names = new Set(all.map((x) => x.link)), extra = process.argv.slice(2);
  for (const b of bases()) if (![...names].some((l) => l.replace(/^\d+-/, '') === linkName(b.id))) all.push(await keep(await encodeLink(b.text, bases())));
  for (const link of extra) if (!names.has(link)) all.push(await keep(link));
  writeFileSync(FILE, `${JSON.stringify(all, null, 1)}\n`);
  console.log(`${all.length - names.size} added, ${all.length} in all, version ${VERSION}`);
}
