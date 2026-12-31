// Made-up but steady facts about a place: the same recipe always gives the same ones.
import { seeded } from './daily.ts';
import type { Recipe } from './schema.ts';

export interface Facts { kind: string; rows: [string, string][] }
const hue = (hex: string): number => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], m = Math.max(r, g, b), d = m - Math.min(r, g, b); return !d ? -1 : ((m === r ? (g - b) / d + 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360; };
const big = (n: number): string => Math.round(n).toLocaleString('en-GB');

export function facts(r: Recipe): Facts {
  const v = r.values, n = (a: string, b: string): number => v[a]![b] as number, rnd = seeded(r.seed * 7919 + 13), pick = <T>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!, between = (a: number, b: number): number => a + rnd() * (b - a);
  const light = `${big(between(4, 90000))} light years`, rows: [string, string][] = [];
  const planet = r.scale === 'orbit' || r.scale === 'ground';
  if (planet && v.body!.type === 'star') {
    const t = between(3000, 22000);
    return { kind: t < 4500 ? 'Red dwarf' : t < 7500 ? 'Yellow star' : 'Blue giant', rows: [['Surface', `${big(t)} °C`], ['Radius', `${big(between(0.2, 9) * 696000)} km`], ['Age', `${between(0.1, 11).toFixed(1)} billion years`], ['Distance', light]] };
  }
  if (planet) {
    const gas = v.body!.type === 'gas', size = n('body', 'size'), radius = (gas ? between(38000, 78000) : between(2300, 9800)) * size, air = n('atmosphere', 'density'), ice = n('body', 'iceCaps'), sea = gas ? 0 : Math.max(0, Math.min(96, (n('body', 'seaLevel') - 0.32) * 260));
    const temp = Math.round(gas ? between(-160, -60) : between(-30, 45) + air * 16 - ice * 95), wet = sea > 12, hot = !gas && !wet && hue(v.body!.ocean as string) < 45 && hue(v.body!.ocean as string) >= 0 && temp > 30;
    const kind = gas ? 'Gas giant' : air < 0.05 ? 'Dead rock' : ice > 0.45 || temp < -35 ? 'Ice world' : hot ? 'Lava world' : sea > 70 ? 'Ocean world' : sea > 25 ? 'Living world' : 'Desert world';
    const people = n('body', 'cities') > 0 ? n('body', 'cities') * n('body', 'civilization') * between(4, 60) : 0;
    rows.push(['Radius', `${big(radius)} km`], ['Gravity', `${((gas ? between(0.7, 2.4) : (radius / 6371) * between(0.8, 1.15))).toFixed(2)} g`], ['Day', `${between(gas ? 8 : 11, gas ? 18 : 60).toFixed(1)} hours`], ['Average', `${temp} °C`]);
    if (!gas) rows.push(['Water', wet ? `${Math.round(sea)} %` : 'None']);
    rows.push(['Moons', n('moon', 'size') > 0 ? String(n('moon', 'count')) : 'None'], ['People', people > 0.05 ? `${people.toFixed(1)} billion` : 'None found'], ['Distance', light]);
    return { kind, rows };
  }
  if (r.scale === 'system') rows.push(['Planets', String(n('system', 'planets'))], ['Star', `${big(between(3000, 11000))} °C`], ['Asteroid belt', n('system', 'belt') > 0 ? 'Yes' : 'No'], ['Distance', light]);
  if (r.scale === 'nebula') rows.push(['Width', `${big(between(4, 300))} light years`], ['Gas', pick(['Mostly hydrogen', 'Hydrogen, oxygen', 'Hydrogen, sulphur'])], ['New stars', big(between(3, 900))], ['Distance', light]);
  if (r.scale === 'galaxy') rows.push(['Arms', String(n('galaxy', 'arms'))], ['Stars', `${big(between(20, 900))} billion`], ['Width', `${big(between(30, 220) * 1000)} light years`], ['Distance', `${between(2, 400).toFixed(1)} million ly`]);
  if (r.scale === 'cluster') rows.push(['Galaxies', big(n('cluster', 'density') * between(200, 4000))], ['Width', `${between(4, 30).toFixed(1)} million ly`], ['Distance', `${between(50, 5000).toFixed(0)} million ly`]);
  if (r.scale === 'blackhole') rows.push(['Mass', `${between(3, 9000).toFixed(1)} million suns`], ['Jets', n('blackhole', 'jets') > 0 ? 'Active' : 'Quiet'], ['Spin', `${between(20, 99).toFixed(0)} % of the limit`], ['Distance', `${between(1, 90).toFixed(1)} million ly`]);
  if (r.scale === 'ringworld') rows.push(['Around', `${big(between(300, 960))} million km`], ['Width', `${(n('ringworld', 'width') * between(1, 4)).toFixed(1)} million km`], ['Day', `${between(18, 40).toFixed(1)} hours`], ['Built by', pick(['Unknown', 'Nobody', 'The first'])], ['People', n('ringworld', 'cities') > 0 ? `${big(n('ringworld', 'cities') * between(20, 9000))} billion` : 'None found'], ['Distance', light]);
  if (r.scale === 'merger') rows.push(['Stars', `${big(between(200, 1800))} billion`], ['Speed', `${big(between(150, 900))} km/s`], ['Merged in', `${big(between(80, 2400))} million years`], ['Distance', `${between(20, 700).toFixed(0)} million ly`]);
  if (r.scale === 'wormhole') rows.push(['Mouth', `${(n('wormhole', 'size') * between(2, 900)).toFixed(1)} km`], ['Tunnel', n('wormhole', 'tunnel') < 0.05 ? 'None' : `${(n('wormhole', 'tunnel') * between(3, 90)).toFixed(1)} km`], ['Leads to', pick(['A far arm', 'A galaxy', 'The past', 'Unknown'])], ['Holds', pick(['For now', 'A few years', 'Since the start'])], ['Distance', light]);
  if (r.scale === 'comet') rows.push(['Nucleus', `${(n('comet', 'size') * between(40, 180)).toFixed(1)} km`], ['Tail', `${big(n('comet', 'length') * between(8, 160))} million km`], ['Speed', `${between(18, 70).toFixed(0)} km/s`], ['Comes back', rnd() < 0.2 ? 'Never' : `In ${big(between(4, 4000))} years`], ['Made of', pick(['Ice and dust', 'Dirty ice', 'Ice and tar'])]);
  if (r.scale === 'pulsar') rows.push(['Spin', `${between(1, 640).toFixed(1)} Hz`], ['Width', `${between(19, 25).toFixed(1)} km`], ['Mass', `${between(1.2, 2.1).toFixed(2)} suns`], ['Age', `${big(between(1, 900) * 1000)} years`], ['Distance', light]);
  if (r.scale === 'remnant') rows.push(['Exploded', `${big(between(300, 40000))} years ago`], ['Width', `${big(n('remnant', 'radius') * between(8, 90))} light years`], ['Speed', `${big(between(200, 9000))} km/s`], ['Left behind', n('remnant', 'star') > 0 ? 'Neutron star' : 'Nothing'], ['Distance', light]);
  return { kind: { ringworld: 'Ring world', merger: 'Colliding galaxies', wormhole: 'Wormhole', comet: n('comet', 'size') > 0.2 ? 'Giant comet' : 'Comet', pulsar: 'Pulsar', remnant: 'Supernova remnant', system: 'Planetary system', nebula: 'Nebula', galaxy: (n('galaxy', 'bar') > 0.2 ? 'Barred spiral' : 'Spiral galaxy'), cluster: 'Galaxy cluster', blackhole: 'Black hole' }[r.scale as 'system'], rows };
}
