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
  // Reds and pinks
  ['Rust belt', ['#120C0B', '#3B2420', '#7A4632', '#B9744A', '#6FA3A0', '#EFE2C8']],
  ['Coral', ['#0B0D16', '#23304F', '#D9534F', '#FF9E7A', '#FFE9D2']],
  ['Cherry ice', ['#0D0810', '#4A0F33', '#C2255C', '#FF8FB1', '#D9F4FF']],
  ['Bubblegum', ['#160D20', '#4B2A7B', '#E0559F', '#6FD3F2', '#FFF0F6']],
  // Oranges and golds
  ['Amber tube', ['#0B0603', '#3A1B06', '#8F4410', '#F08A24', '#FFD89A']],
  ['Desert', ['#140C10', '#4B2436', '#A8553A', '#E3A857', '#F8E7BF']],
  ['Gold leaf', ['#0C0A08', '#2F2616', '#7D6122', '#D9AE3C', '#FFF3C2']],
  ['Autumn', ['#100B0A', '#43201A', '#A33B20', '#7E8B3A', '#DB8A2C', '#F4E6C0']],
  // Greens
  ['Night vision', ['#020A05', '#06301A', '#0E7A3C', '#3FE07A', '#D8FFE0']],
  ['Jade', ['#07100F', '#0F3A38', '#1F8A70', '#7FD6A4', '#F3F4DC']],
  ['Toxic', ['#0B0A12', '#2B1B45', '#4E7F1E', '#A6E22E', '#F4FFC2']],
  ['Rose fern', ['#0C100D', '#234032', '#6A9A5B', '#E88FA0', '#FBEFE3']],
  // Blues
  ['Cobalt', ['#07080F', '#161A4D', '#2A35D0', '#EBC877', '#FAF4E3']],
  ['Glacier', ['#081018', '#1E3A55', '#5A93B8', '#B4DDEB', '#FFFFFF']],
  ['Storm', ['#0A0D12', '#27313F', '#55677D', '#9FB0BF', '#F2C14E']],
  ['Current', ['#040812', '#0A2540', '#0E6E7E', '#2FD6B4', '#E6FFF2']],
  // Purples
  ['Ultraviolet', ['#08060F', '#2A0F5C', '#6A1FE0', '#B98CFF', '#F4ECFF']],
  ['Orchid', ['#0E0914', '#3C1C52', '#9A3FA6', '#F08BC4', '#FFF1DC']],
  ['Neon', ['#07060F', '#251452', '#D6246E', '#19C8E8', '#FDF6C9']],
  ['Plum mint', ['#0F0A14', '#3D2145', '#7E4A78', '#79CDB0', '#F2FBE6']],
  // Opposites, and quiet ones
  ['Fire and ice', ['#07080E', '#1B3F73', '#F0622D', '#5DB4E6', '#FFE9C7']],
  ['Old map', ['#1A1410', '#4D3B2A', '#8E7350', '#C9AE7C', '#F3E6C6']],
  ['Blueprint', ['#0B1E4A', '#1F4690', '#6F9EDB', '#EAF3FF']],
  ['Ink', ['#0A0A0C', '#F2EFE6']],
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
