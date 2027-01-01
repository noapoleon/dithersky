// Share links. A link holds the whole recipe, so nothing is stored anywhere:
//   #2-quasar            a preset, untouched. /2-quasar/ is a page that leads there, with its ID card as the preview
//   #2-quasar=k3Jx…      a preset, and what was changed in it
//   #2=k3Jx…             everything that is not at its default
//   #r=…                 version 1, squeezed YAML. Still read, no longer made
// The number is the version of the format. HOW TO KEEP OLD LINKS WORKING:
//   - A new setting: add it at the end of link-table.ts. No new version is needed.
//   - Another default: raise VERSION in recipe.ts, and write the old default in WAS, under the version that had it.
//   - Another look for a preset: move the old file to src/presets/old, and give the new one another file name.
//   - Another way of packing: raise VERSION, and keep the old reader. If that cannot be done, raise OLDEST: those links then get a clear message.
import { Document } from 'yaml';
import { TABLE } from './link-table.ts';
import { VERSION, decodeShare, docText, inflate, deflate, parseRecipe, setInDoc } from './recipe.ts';
import { FUNCTIONS, SCALES, type Value } from './schema.ts';

export const SITE = 'dithersky.noalegrand.com';
/** The oldest version that can still be read. */
export const OLDEST = 1;
/** Defaults that have changed since a version. */
const WAS: Record<number, [path: string, value: Value][]> = { 1: [['style.pixel', 6]] };
/** A preset that links can build on. `id` is its file name. */
export interface Base { id: string; text: string }
export const linkName = (id: string): string => id.replace(/^\d+-/, '');

export const NEWER = 'This was made with a newer version of Dithersky. Reload the page, then try again.';
const TOO_OLD = 'This was made with a very old version of Dithersky, which can no longer be read.', DAMAGED = 'This link or string is damaged. Copy it again, all the way to the end.';
class LinkError extends Error {}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// ------------------------------------------------------------------- bits
class Writer {
  private bits: number[] = [];
  put(v: number, n: number): void { for (let i = n - 1; i >= 0; i--) this.bits.push(Math.floor(v / 2 ** i) % 2); }
  /** Any whole number from 0 up, in groups of `n` bits. Small numbers take less room. */
  num(v: number, n: number): void { const groups = [v % 2 ** n]; while ((v = Math.floor(v / 2 ** n)) > 0) groups.push(v % 2 ** n); groups.forEach((x, i) => { this.put(x, n); this.put(i < groups.length - 1 ? 1 : 0, 1); }); }
  text(): string { let out = ''; for (let i = 0; i < this.bits.length; i += 6) { let v = 0; for (let j = 0; j < 6; j++) v = v * 2 + (this.bits[i + j] ?? 0); out += LETTERS[v]; } return out; }
}
class Reader {
  private s: string;
  private at = 0;
  constructor(s: string) { this.s = s; }
  get(n: number): number {
    let v = 0;
    for (; n > 0; n--, this.at++) { const c = LETTERS.indexOf(this.s[this.at / 6 | 0] ?? '?'); if (c < 0) throw new LinkError(DAMAGED); v = v * 2 + ((c >> (5 - (this.at % 6))) & 1); }
    return v;
  }
  num(n: number): number { let v = 0; for (let i = 0; ; i++) { v += this.get(n) * 2 ** (n * i); if (v > Number.MAX_SAFE_INTEGER) throw new LinkError(DAMAGED); if (!this.get(1)) return v; } }
}
/** Two letters that change when anything else in the link does. */
function check(s: string): string { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 4093; return LETTERS[n >> 6]! + LETTERS[n & 63]!; }

// ----------------------------------------------------------------- values
const same = (a: Value, b: Value): boolean => String(a).toLowerCase() === String(b).toLowerCase();
const color = (w: Writer, c: string): void => w.put(parseInt(c.slice(1), 16), 24), readColor = (r: Reader): string => `#${r.get(24).toString(16).toUpperCase().padStart(6, '0')}`;

function putValue(w: Writer, [, kind, ...more]: string[], v: Value): void {
  if (Array.isArray(v)) { w.num(v.length - 2, 3); for (const c of v) color(w, c); return; }
  if (kind === 'color') return color(w, v as string);
  if (typeof v === 'string') return w.num([kind, ...more].indexOf(v), 3);
  let d = Number(kind); const usual = Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;
  w.put(usual ? 1 : 0, 1);
  if (!usual) { d = 0; while (d < 7 && Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) > 1e-6) d++; w.put(d, 3); }
  w.put(v < 0 ? 1 : 0, 1); w.num(Math.round(Math.abs(v) * 10 ** d), 4);
}
function getValue(r: Reader, [, kind, ...more]: string[]): Value {
  if (kind === 'palette') { const n = r.num(3) + 2; if (n > 64) throw new LinkError(DAMAGED); return Array.from({ length: n }, () => readColor(r)); }
  if (kind === 'color') return readColor(r);
  if (Number.isNaN(Number(kind))) { const v = [kind!, ...more][r.num(3)]; if (v === undefined) throw new LinkError(NEWER); return v; }
  const d = r.get(1) ? Number(kind) : r.get(3), minus = r.get(1), v = r.num(4) / 10 ** d;
  return minus ? -v : v;
}

// ------------------------------------------------------------------ words
/** Name, description and formulas. Only what differs from the preset; empty means "back to the default". */
type Words = Record<string, string>;
function wordsOf(text: string): Words {
  const { doc, recipe } = parseRecipe(text), out: Words = { n: recipe.name, a: String(doc.get('about') ?? ''), h: recipe.helpers };
  for (const [k, f] of Object.entries(FUNCTIONS)) out[k] = recipe.functions[k] === f.def ? '' : recipe.functions[k]!;
  return out;
}
async function putWords(w: Writer, words: Words): Promise<void> {
  const s = Object.entries(words).map(([k, v]) => `${k}\n${v.replaceAll('\0', '')}`).join('\0'), raw = new TextEncoder().encode(s), small = await deflate(raw), plain = raw.length === s.length && raw.every((x) => x < 128);
  const squeeze = small.length * 8 < raw.length * (plain ? 7 : 8), bytes = squeeze ? small : raw;
  w.put(squeeze ? 2 : plain ? 1 : 0, 2); w.num(bytes.length, 5); for (const x of bytes) w.put(x, !squeeze && plain ? 7 : 8);
}
async function getWords(r: Reader): Promise<Words> {
  const how = r.get(2), n = r.num(5); if (n > 200_000) throw new LinkError(DAMAGED);
  const bytes = new Uint8Array(n); for (let i = 0; i < n; i++) bytes[i] = r.get(how === 1 ? 7 : 8);
  return Object.fromEntries(new TextDecoder().decode(how === 2 ? await inflate(bytes) : bytes).split('\0').map((x) => { const i = x.indexOf('\n'); return [x.slice(0, i), x.slice(i + 1)]; }));
}

// ------------------------------------------------------------------ links
async function pack(text: string, base: Base | null): Promise<string> {
  const from = base ? base.text : '', now = parseRecipe(text).recipe, was = parseRecipe(from).recipe, w = new Writer();
  const old = wordsOf(from), words = Object.entries(wordsOf(text)).filter(([k, v]) => old[k] !== v), changed = TABLE.flatMap((row, i) => { const [s, k] = row[0]!.split('.') as [string, string], v = now.values[s]?.[k]; return v === undefined || same(v, was.values[s]![k]!) ? [] : [[i, row, v] as const]; });
  const head = `${VERSION}${base ? `-${linkName(base.id)}` : ''}`;
  if (base && !words.length && !changed.length && now.seed === was.seed && now.scale === was.scale) return head;
  w.put(now.scale === was.scale ? 0 : 1, 1); if (now.scale !== was.scale) w.num(SCALES.indexOf(now.scale), 4);
  w.put(now.seed === was.seed ? 0 : 1, 1); if (now.seed !== was.seed) w.put(now.seed, 20);
  w.num(changed.length, 4);
  let next = 0;
  for (const [i, row, v] of changed) { w.put(i === next ? 1 : 0, 1); if (i !== next) w.num(i - next - 1, 3); next = i + 1; putValue(w, row, v); }
  w.put(words.length ? 1 : 0, 1); if (words.length) await putWords(w, Object.fromEntries(words));
  const body = `${head}=${w.text()}`;
  return body + check(body);
}
/** The part of a link after the #. It builds on whichever preset makes it shortest. */
export async function encodeLink(text: string, bases: readonly Base[]): Promise<string> {
  const { recipe } = parseRecipe(text), near = bases.filter((b) => { const p = parseRecipe(b.text).recipe; return p.name === recipe.name || p.scale === recipe.scale; });
  return (await Promise.all([null, ...near].map((b) => pack(text, b)))).reduce((a, b) => (b.length < a.length ? b : a));
}

/** Gives a recipe from an older version the defaults it was made with. */
function upgrade(doc: Document, from: number): void {
  for (let v = from; v < VERSION; v++) for (const [path, value] of WAS[v] ?? []) if (!doc.hasIn(path.split('.'))) setInDoc(doc, path.split('.'), value);
}
const LINK = /^(\d{1,4})(?:-([a-z0-9-]*[a-z][a-z0-9-]*))?(?:=([\w-]*))?$/;
async function decode2(version: number, name: string | undefined, body: string | undefined, whole: string, bases: readonly Base[]): Promise<string> {
  // A bad end is a damaged link, whatever else looks wrong
  if (body !== undefined && check(whole.slice(0, -2)) !== whole.slice(-2)) throw new LinkError(DAMAGED);
  const base = name === undefined ? null : bases.find((b) => linkName(b.id) === name);
  if (base === undefined) throw new LinkError(`This link uses a preset called "${name}", which is not known here. Check the link, or reload the page to get the newest version.`);
  if (base && body === undefined) { const { doc } = parseRecipe(base.text); upgrade(doc, version); return version < VERSION ? docText(doc) : base.text; }
  const { doc } = parseRecipe(base?.text ?? 'name: Untitled\nseed: 1\nscale: orbit\n'), r = new Reader(body!.slice(0, -2)), words: Words = {};
  if (r.get(1)) { const s = SCALES[r.num(4)]; if (!s) throw new LinkError(NEWER); doc.set('scale', s); }
  if (r.get(1)) doc.set('seed', r.get(20));
  for (let left = r.num(4), i = 0; left > 0; left--, i++) {
    if (!r.get(1)) i += r.num(3) + 1;
    const row = TABLE[i]; if (!row) throw new LinkError(NEWER);
    setInDoc(doc, row[0]!.split('.'), getValue(r, row));
  }
  if (r.get(1)) Object.assign(words, await getWords(r));
  for (const [k, v] of Object.entries(words)) {
    const path = k === 'n' ? ['name'] : k === 'a' ? ['about'] : k === 'h' ? ['helpers'] : ['functions', k];
    if (v || k === 'n') setInDoc(doc, path, v); else if (doc.hasIn(path)) doc.deleteIn(path);
  }
  upgrade(doc, version);
  return docText(doc);
}

/** YAML to hand to someone, marked with the version it was made with. */
export const stamp = (text: string): string => (/^version:/m.test(text) ? text : `version: ${VERSION}\n${text}`);
/** Reads YAML from anywhere. Throws with the reason when it is not a recipe. */
export function readYAML(text: string): string {
  const { doc } = parseRecipe(text), v = doc.get('version');
  if (v === undefined) return text;
  if (typeof v === 'number') { if (v < OLDEST) throw new LinkError(TOO_OLD); upgrade(doc, v); }
  doc.delete('version');
  return docText(doc);
}
/** Reads the part of a link after the #. Null when it is not a recipe at all. */
export async function readLink(hash: string, bases: readonly Base[]): Promise<string | null> {
  const first = /^r=(.*)$/.exec(hash)?.[1], m = LINK.exec(hash);
  if (first === undefined && (!m || (m[2] === undefined && m[3] === undefined))) return null;
  const version = m ? Number(m[1]) : 1;
  if (version > VERSION) throw new LinkError(NEWER);
  if (version < OLDEST) throw new LinkError(TOO_OLD);
  try {
    if (m && version > 1) return await decode2(version, m[2], m[3], hash, bases);
    const text = await decodeShare(first ?? ''), { doc } = parseRecipe(text), before = docText(doc); upgrade(doc, 1);
    return docText(doc) === before ? text : docText(doc);
  } catch (e) { throw e instanceof LinkError ? e : new LinkError(DAMAGED); }
}
/** Accepts whatever someone was sent: a link, a string or plain YAML. Returns YAML. */
export async function readImport(input: string, bases: readonly Base[]): Promise<string> {
  const text = input.trim();
  if (!text) throw new Error('Paste a recipe first.');
  const isURL = /^https?:\/\/\S+$/.test(text), part = isURL ? (text.split('#')[1] ?? /\/(\d+-[a-z0-9-]+)\/?$/.exec(text)?.[1] ?? '') : text.replace(/^#(?=\S+$)/, ''), found = await readLink(part, bases);
  if (found !== null) return found;
  if (isURL) throw new Error('This link does not hold a recipe.');
  if (/^[\w-]{16,}$/.test(text)) return (await readLink(`r=${text}`, bases))!;
  return readYAML(text);
}
