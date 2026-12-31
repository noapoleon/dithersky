import { Document, isMap, parseDocument } from 'yaml';
import { FUNCTIONS, SCALES, SCHEMA, type Param, type Recipe, type Scale, type Value } from './schema.ts';

const HEX = /^#[0-9a-f]{6}$/i;
export const MAX_PALETTE = 16;
/** The version of recipes and links. link.ts says when to raise it. */
export const VERSION = 2;

function coerce(p: Param, raw: unknown): { value: Value; ok: boolean } {
  switch (p.kind) {
    case 'range': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return { value: p.def, ok: false };
      const v = Math.min(p.max, Math.max(p.min, raw));
      return { value: p.step >= 1 ? Math.round(v) : v, ok: v === raw };
    }
    case 'color':
      return typeof raw === 'string' && HEX.test(raw) ? { value: raw, ok: true } : { value: p.def, ok: false };
    case 'select':
      return typeof raw === 'string' && p.options.includes(raw) ? { value: raw, ok: true } : { value: p.def, ok: false };
    case 'palette': {
      const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && HEX.test(x)) : [];
      const ok = Array.isArray(raw) && list.length === raw.length && list.length >= 2 && list.length <= MAX_PALETTE;
      return { value: list.length >= 2 ? list.slice(0, MAX_PALETTE) : [...p.def], ok };
    }
  }
}

export interface Parsed { recipe: Recipe; doc: Document; warnings: string[] }

/** Parses YAML into a complete recipe. Omitted keys take defaults; bad ones warn. Throws on YAML syntax errors. */
export function parseRecipe(text: string): Parsed {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(doc.errors[0]!.message);
  if (doc.contents !== null && !isMap(doc.contents)) throw new Error('A recipe must be a list of "key: value" settings.');
  const raw = (doc.toJS() ?? {}) as Record<string, unknown>;
  if (typeof raw.version === 'number' && raw.version > VERSION) throw new Error(`It was made with a newer version of Dithersky (recipe version ${raw.version}, and this one reads up to ${VERSION}). Reload the page, then try again.`);
  const warnings: string[] = [];
  const known = new Set(['version', 'name', 'about', 'seed', 'scale', 'functions', 'helpers', ...Object.keys(SCHEMA)]);
  for (const k of Object.keys(raw)) if (!known.has(k)) warnings.push(`Unknown section "${k}" ignored`);

  const values: Recipe['values'] = {};
  for (const [sk, section] of Object.entries(SCHEMA)) {
    const given = (raw[sk] ?? {}) as Record<string, unknown>;
    const isObj = typeof given === 'object' && !Array.isArray(given);
    if (!isObj) warnings.push(`"${sk}" should contain settings`);
    const out: Record<string, Value> = {};
    for (const [k, p] of Object.entries(section.params)) {
      if (!isObj || given[k] === undefined) {
        out[k] = Array.isArray(p.def) ? [...p.def] : (p.def as Value);
        continue;
      }
      const { value, ok } = coerce(p, given[k]);
      out[k] = value;
      if (!ok) warnings.push(`${sk}.${k}: using ${Array.isArray(value) ? 'a valid palette' : value}`);
    }
    if (isObj) for (const k of Object.keys(given)) if (!(k in section.params)) warnings.push(`Unknown setting ${sk}.${k} ignored`);
    values[sk] = out;
  }

  const functions: Record<string, string> = {};
  const givenFns = (raw.functions ?? {}) as Record<string, unknown>;
  for (const [k, f] of Object.entries(FUNCTIONS)) {
    const v = givenFns?.[k];
    functions[k] = typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : f.def;
  }
  for (const k of Object.keys(givenFns ?? {})) if (!(k in FUNCTIONS)) warnings.push(`Unknown function "${k}" ignored`);

  let scale: Scale = 'orbit';
  if (SCALES.includes(raw.scale as Scale)) scale = raw.scale as Scale;
  else if (raw.scale !== undefined) warnings.push(`Unknown scale "${raw.scale}"`);
  const seed = typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? Math.abs(Math.floor(raw.seed)) % 1_000_000 : 1;

  return {
    doc, warnings,
    recipe: {
      name: raw.name === undefined ? 'Untitled' : String(raw.name),
      seed, scale, values, functions,
      helpers: typeof raw.helpers === 'string' ? raw.helpers : '',
    },
  };
}

/** GIFs longer than this get too big to be useful. */
export const MAX_FRAMES = 900;

/** How many loops until every rotation is back where it started, or null if that takes too long. */
export function loopsToClose(r: Recipe): number | null {
  const an = r.values.animation!, planet = r.scale === 'orbit' || r.scale === 'ground';
  // Swinging hides the seam of everything but the camera
  const swing = an.motion === 'swing', turns = swing ? [] : [an.spin as number];
  if (an.camera !== 'still') turns.push(an.cameraSpeed as number);
  if (!swing && planet && (r.values.clouds!.cover as number) > 0) turns.push(an.clouds as number);
  if (!swing && planet && (r.values.moon!.size as number) > 0) turns.push(an.orbit as number);
  if (!swing && planet && (r.values.satellites!.count as number) > 0) turns.push(an.satellites as number);
  for (let n = 1; n <= 20; n++) if (turns.every((x) => Math.abs(x * n - Math.round(x * n)) < 1e-6)) return n;
  return null;
}

/** Length of the exported GIF. */
export function gifLength(r: Recipe): { loops: number; frames: number; seconds: number } | null {
  const loops = loopsToClose(r), an = r.values.animation!;
  if (loops === null) return null;
  const seconds = (an.duration as number) * loops;
  return { loops, seconds, frames: Math.max(2, Math.round(seconds * (an.fps as number))) };
}

/** Keeps comments and layout: only the touched key changes. */
export function setInDoc(doc: Document, path: string[], value: Value): void {
  if (path.length === 2 && !isMap(doc.get(path[0]!, true))) doc.set(path[0]!, doc.createNode({}));
  doc.setIn(path, Array.isArray(value) ? doc.createNode(value, { flow: true }) : value);
}

export const docText = (doc: Document): string => doc.toString({ lineWidth: 0 });

/**
 * One-line expressions may use plain integers (`p*3`); GLSL would reject those,
 * so they become floats. Bodies containing `return` are raw GLSL, left alone.
 */
export function toGLSLBody(src: string): string {
  if (/\breturn\b/.test(src)) return src;
  const expr = src.replace(/(?<![\w.])(\d+)(?![\w.])/g, '$1.0').trim().replace(/;$/, '');
  return `return ${expr}\n;`;
}

const b64 = (bytes: Uint8Array): string => {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return btoa(out).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([data]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) throw new Error('Shared recipe is too large');
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export const deflate = (b: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => pipe(b, new CompressionStream('deflate-raw'));
export const inflate = (b: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => pipe(b, new DecompressionStream('deflate-raw'), 200_000);

/** Version 1 of the links: the YAML itself, squeezed. The app now makes the links in link.ts, but these must stay readable. */
export const encodeShare = async (text: string): Promise<string> =>
  b64(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));

export async function decodeShare(s: string): Promise<string> {
  const bin = atob(s.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'), 200_000));
}
