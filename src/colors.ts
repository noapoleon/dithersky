// Ready-made colour sets. A set fills the palette and also colours the scene itself, so it works in every colour mode.
import type { Document } from 'yaml';
import { SCHEMA, type Recipe } from './schema.ts';
import { setInDoc } from './recipe.ts';

/** Dark to light. */
export const COLOR_SETS: [string, string[]][] = [
  ['Red planet', ['#0A0A0D', '#6E1027', '#E0284F', '#F4C9D2', '#ECE8E1']],
  // Dark muted rock with a few bright glowing accents
  ['Deep dig', ['#0F0D14', '#2B2433', '#54404A', '#C4573A', '#46D9B8', '#F5EFC9']],
  ['Tide', ['#070B14', '#12304F', '#2A7F9E', '#8FD3C1', '#F6EFD2']],
  ['Moss', ['#0A0F0B', '#1F3A2A', '#5B7F3A', '#C9B458', '#F7EFCF']],
  ['Dusk', ['#0B0A14', '#2A1E4A', '#6B3A8C', '#E07A9A', '#FFE3C4']],
  ['Furnace', ['#0A0706', '#3A130C', '#A8321A', '#F08A32', '#FFF0C4']],
  ['Ash', ['#0B0B0C', '#2C2C2E', '#66666A', '#AEAEB0', '#F0F0EE']],
  ['Pea soup', ['#0F1B0F', '#30502C', '#7C9A32', '#C6D66B']],
];

/** Colours for every part of the scene, from a dark-to-light list. */
function sceneColors(p: string[]): Record<string, Record<string, string>> {
  const at = (k: number): string => p[Math.round(k * (p.length - 1))]!;
  return {
    body: { ocean: at(0.2), low: at(0.4), mid: at(0.6), high: at(0.8), ice: at(1), cityColor: at(0.8) },
    atmosphere: { color: at(0.7) },
    clouds: { color: at(1) },
    rings: { color: at(0.8) },
    moon: { color: at(0.7) },
    satellites: { color: at(1) },
    nebula: { outer: at(0.2), mid: at(0.5), core: at(1) },
    galaxy: { core: at(1), arm: at(0.7), knot: at(0.5) },
    system: { starColor: at(0.8) },
    blackhole: { hot: at(1), mid: at(0.75), cool: at(0.4), jet: at(0.8) },
    cluster: { warm: at(0.8), cool: at(0.6) },
    comet: { head: at(1), gasColor: at(0.5), dustColor: at(0.8), rock: at(0.4) },
    pulsar: { star: at(1), beamColor: at(0.8), fieldColor: at(0.5), windColor: at(0.5) },
    ringworld: { ocean: at(0.2), low: at(0.4), mid: at(0.6), high: at(0.9), hazeColor: at(0.7), sunColor: at(1), wall: at(0.5), cityColor: at(0.8) },
    merger: { second: at(0.8), tail: at(0.5) },
    wormhole: { deep: at(0.2), mid: at(0.5), light: at(1), planetColor: at(0.7), rimColor: at(0.9) },
    remnant: { inner: at(0.9), mid: at(0.7), outer: at(0.45), rimColor: at(0.3) },
  };
}

export function applyColors(doc: Document, r: Recipe, set: string[]): void {
  setInDoc(doc, ['style', 'palette'], set);
  for (const [sk, group] of Object.entries(sceneColors(set))) {
    const only = SCHEMA[sk]!.scales;
    if (!only || only.includes(r.scale)) for (const [k, v] of Object.entries(group)) setInDoc(doc, [sk, k], v);
  }
}
