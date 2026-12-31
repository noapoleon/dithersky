// The moving camera. Every move closes on itself, so GIFs and videos loop without a jump.
import type { Recipe, Value } from './schema.ts';

export const MOVES = ['still', 'orbit', 'poles', 'drift', 'push', 'flyby'] as const;

/** The recipe as the moving camera sees it, `loops` loops into the animation. */
export function moved(r: Recipe, loops: number): Recipe {
  const an = r.values.animation!, move = an.camera as string;
  if (move === 'still') return r;
  const turns = loops * (an.cameraSpeed as number), a = turns * 2 * Math.PI, reach = an.cameraReach as number, s = Math.sin(a), c = Math.cos(a), near = (1 - c) / 2;
  const ground = r.scale === 'ground', sk = ground ? 'ground' : 'camera', was = r.values[sk]!, next: Record<string, Value> = { ...was };
  const [side, up, away] = ground ? ['heading', 'look', 'altitude'] as const : ['yaw', 'pitch', 'distance'] as const;
  const add = (k: string, v: number): void => { next[k] = (was[k] as number) + v; };
  if (move === 'orbit') add(side, 360 * turns);
  if (move === 'poles') add(up, 360 * turns); // the same circle, over the top and back underneath
  if (move === 'drift') { add(side, 14 * reach * s); add(up, 6 * reach * Math.sin(2 * a)); if (!ground) add('roll', 4 * reach * s); }
  if (move === 'push') next[away] = (was[away] as number) * (1 - 0.7 * reach * near);
  if (move === 'flyby') {
    // Swings past on one side, close at the middle of the pass, and comes back around wide
    add(side, 70 * reach * s); add(up, -10 * reach * near); next[away] = (was[away] as number) * (1 + 0.5 * reach * (0.5 - 1.5 * near));
  }
  return { ...r, values: { ...r.values, [sk]: next } };
}

/** On the ground, either the land rolls by under a still sky (`spin`), or the sky wheels around the pole while the land stays put. */
export function groundTurn(r: Recipe, turn: number): { spin: number; sky: number[] } {
  const a = 2 * Math.PI * turn * (r.values.animation!.spin as number);
  if (r.values.ground!.follow === 'sky') return { spin: a, sky: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  // Straight ahead is north, so the pole stands as high as the latitude, and the sun goes from east to west
  const la = ((r.values.ground!.lat as number) * Math.PI) / 180, y = Math.sin(la), z = -Math.cos(la), c = Math.cos(-a), s = Math.sin(-a), k = 1 - c;
  return { spin: 0, sky: [c, z * s, -y * s, -z * s, c + y * y * k, y * z * k, y * s, y * z * k, c + z * z * k] };
}
/** How the sky has turned over the land, as a matrix from the sky to the land, or nothing where the two are one. */
export function skyTurn(r: Recipe, turn: number): number[] | null {
  if (r.scale === 'ground') return groundTurn(r, turn).sky;
  if (r.scale !== 'ringworld') return null;
  // The ring spins around the camera's sideways axis, so the stars rise ahead and pass overhead
  const a = 2 * Math.PI * turn * (r.values.animation!.spin as number), c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, s, 0, -s, c];
}
/** The camera as the sky sees it. Everywhere but on the ground and on a ring, that is just the camera. */
export function skyCamera(r: Recipe, turn: number): number[] {
  const cam = cameraMatrix(r);
  const m = skyTurn(r, turn);
  if (!m) return cam;
  return cam.map((_, i) => [0, 1, 2].reduce((n, j) => n + m[(i % 3) * 3 + j]! * cam[Math.floor(i / 3) * 3 + j]!, 0));
}

/** Columns: right, up, backward. */
export function cameraMatrix(r: Recipe): number[] {
  const ground = r.scale === 'ground', cam = r.values.camera!, g = r.values.ground!, rad = Math.PI / 180;
  let yaw: number, pitch: number, roll = 0;
  if (ground) {
    // Aim at the horizon by default, whatever the altitude
    const dip = Math.acos(1 / (1 + (g.altitude as number)));
    yaw = -(g.heading as number) * rad;
    pitch = dip - (g.look as number) * rad;
  } else {
    yaw = (cam.yaw as number) * rad;
    pitch = (cam.pitch as number) * rad;
    roll = (cam.roll as number) * rad;
  }
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const back = [sy * cp, sp, cy * cp], right0 = [cy, 0, -sy], up0 = [-sy * sp, cp, -cy * sp];
  const c = Math.cos(roll), s = Math.sin(roll);
  const right = right0.map((v, i) => v * c + up0[i]! * s), up = up0.map((v, i) => v * c - right0[i]! * s);
  return [...right, ...up, ...back];
}
