// Planet of the day: the date picks the planet, so everyone gets the same one.
// Changing the ranges in random.ts changes the planets of past days too.
import { defaultRecipe, randomRecipe } from './random.ts';
import { docText, parseRecipe, setInDoc, type Parsed } from './recipe.ts';

const pad = (n: number): string => String(n).padStart(2, '0');
export const dayOf = (d = new Date()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const shiftDay = (day: string, by: number): string => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + by); return dayOf(d); };
export const isDay = (s: string): boolean => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export const FIRST_DAY = '2026-12-31';
export const longDay = (day: string): string => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** A small random generator with a seed (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function daily(day: string): { text: string; recipe: Parsed['recipe'] } {
  const rnd = seeded(Math.imul(Number(day.replaceAll('-', '')), 2654435761));
  for (;;) {
    const { doc, recipe } = parseRecipe(randomRecipe(defaultRecipe(), rnd, 'orbit'));
    if (recipe.values.body!.type === 'star') continue; // a planet, always
    // Seen from the lit side, with some of the night in view
    const yaw = (recipe.values.light!.azimuth as number) + (rnd() < 0.5 ? -1 : 1) * (20 + 55 * rnd());
    setInDoc(doc, ['camera', 'yaw'], Math.round(yaw));
    const text = docText(doc);
    return { text, recipe: parseRecipe(text).recipe };
  }
}
