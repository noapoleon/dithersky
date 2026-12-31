import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAL, SCALES, SCHEMA } from '../src/schema.ts';
import { readImport } from '../src/link.ts';
import { docText, encodeShare, loopsToClose, parseRecipe, setInDoc } from '../src/recipe.ts';
import { ASPECTS, cropTo, frameRect, frameView, heldView, screenView, withAspect, withSize, type Canvas } from '../src/view.ts';
import { randomRecipe, randomize } from '../src/random.ts';
import { COLOR_SETS, applyColors } from '../src/colors.ts';
import { FADERS, SWITCHES, thingsFor } from '../src/layout.ts';

import { MOVES, groundTurn, moved, skyCamera } from '../src/motion.ts';
import { FIRST_DAY, daily, isDay, shiftDay } from '../src/daily.ts';
import { facts } from '../src/facts.ts';

test('every knob has a place in a panel, at every scale', () => {
  for (const scale of SCALES) {
    const placed = thingsFor(scale).flatMap((t) => t.pages.flatMap((p) => p.items)).filter((i) => i.includes('.'));
    const wanted = Object.entries(SCHEMA).filter(([sk]) => sk !== 'canvas').filter(([, s]) => !s.scales || s.scales.includes(scale)).flatMap(([sk, s]) => Object.keys(s.params).map((k) => `${sk}.${k}`))
      // These two sit with the moons and the satellites, which only planets have
      .filter((i) => !['animation.orbit', 'animation.satellites'].includes(i) || scale === 'ground' || scale === 'orbit');
    assert.deepEqual([...placed].sort(), [...wanted].sort(), scale);
  }
  for (const f of [...FADERS, ...Object.entries(SWITCHES).map(([sk, [k]]) => `${sk}.${k}`)]) {
    const [a, b] = f.split('.') as [string, string];
    assert.equal(SCHEMA[a]!.params[b]!.kind, 'range', f);
  }
});

const screen = { w: 1400, h: 860, dpr: 1 }, area = { x: 0, y: 0, w: 1400, h: 860 };
const withCanvas = (c: Partial<Canvas>, pixel = 6) => parseRecipe(`style: { pixel: ${pixel} }\ncanvas: ${JSON.stringify(c)}`).recipe;

test('the view shows the frame exactly as it is saved', () => {
  for (const c of [{}, { width: 1920, height: 1080 }, { width: 600, height: 900, x: 0.3, y: -0.2, size: 0.4 }]) {
    const r = withCanvas(c), v = screenView(r, screen, area), f = frameView(r);
    assert.deepEqual([v.fw, v.fh, v.half, v.cx, v.cy], [f.fw, f.fh, f.half, f.cx, f.cy]);
    const b = frameRect(v);
    assert.ok(b.x >= -v.cell && b.y >= -v.cell && b.x + b.w <= 1400 + v.cell && b.y + b.h <= 860 + v.cell);
    assert.ok(v.gridW * v.cell >= 1400 && v.gridH * v.cell >= 860);
  }
});

test('cropping keeps the scene still and the detail the same', () => {
  for (const pixel of [1, 6]) {
    const r = withCanvas({}, pixel), v = screenView(r, screen, area);
    const next = cropTo(r, v, { ox: v.ox + 20, oy: v.oy + 10, fw: 120, fh: 80 });
    const cropped = withCanvas(next, pixel), held = heldView(cropped, v);
    assert.ok(Math.abs(frameView(cropped).half - frameView(r).half) < 0.05, 'same detail');
    assert.ok(Math.abs(held.ox - v.ox - 20) <= 1 && Math.abs(held.oy - v.oy - 10) <= 1);
    assert.ok(Math.abs(held.fw - 120) <= 1 && Math.abs(held.fh - 80) <= 1);
    assert.ok(Math.abs(held.ox + held.cx - v.ox - v.cx) < 1e-6);
  }
  const r = withCanvas({}), v = screenView(r, screen, area), tiny = cropTo(r, v, { ox: 0, oy: 0, fw: 1, fh: 9999 });
  assert.ok(tiny.width >= 64 && tiny.height <= 4096);
});

test('aspect ratios and sizes', () => {
  const c: Canvas = { width: 1024, height: 1024, x: 0, y: 0, size: 1 };
  for (const [name, a] of ASPECTS) for (const ratio of [a, 1 / a]) {
    const n = withAspect({ ...c, width: 4096, height: 1080 }, ratio);
    assert.ok(Math.abs(n.width / n.height / ratio - 1) < 0.002, name);
    assert.ok(Math.max(n.width, n.height) <= 4096);
  }
  assert.deepEqual(withSize(c, 6, 3840, 2160), { canvas: { ...c, width: 3840, height: 2160 }, pixel: 13 });
  assert.equal(withSize(c, 1, 3840, 2160).pixel, 1);
});

test('random recipes are always valid, and selective ones keep the rest', () => {
  const base = parseRecipe('# mine\nseed: 5\ncamera: { distance: 4.4 }\nstyle: { pixel: 7 }\nfunctions: { height: noise(p) }\n');
  for (let i = 0; i < 300; i++) assert.deepEqual(parseRecipe(randomRecipe(base.recipe)).warnings, []);
  randomize(base.doc, base.recipe, ['colors']);
  const text = docText(base.doc), after = parseRecipe(text).recipe;
  assert.match(text, /^# mine/);
  assert.equal(after.seed, 5); assert.equal(after.values.camera!.distance, 4.4); assert.equal(after.values.style!.pixel, 7); assert.equal(after.functions.height, 'noise(p)');
  assert.notDeepEqual(after.values.style!.palette, base.recipe.values.style!.palette);
});

test('colour sets are valid at every scale', () => {
  for (const [name, set] of COLOR_SETS) for (const scale of SCALES) {
    const { doc, recipe } = parseRecipe(`scale: ${scale}`);
    applyColors(doc, recipe, set);
    const p = parseRecipe(docText(doc));
    assert.deepEqual(p.warnings, [], name); assert.deepEqual(p.recipe.values.style!.palette, set);
  }
});

test('import takes a version 1 link, a string or YAML', async () => {
  const text = 'name: Test\nseed: 7\nstyle:\n  pixel: 4\n', packed = await encodeShare(text);
  assert.equal(await readImport(` https://x.example/app/#r=${packed}\n`, []), text);
  assert.equal(await readImport(packed, []), text);
  assert.equal(await readImport(text, []), text.trim());
  for (const bad of ['', 'hello', 'https://example.com/', `${packed.slice(0, 18)}`, '- a\n- b']) await assert.rejects(readImport(bad, []), Error, bad);
});

test('frame settings survive YAML', () => {
  const { doc } = parseRecipe('canvas: { width: 600 }');
  setInDoc(doc, ['canvas', 'x'], 0.12345);
  assert.equal(parseRecipe(docText(doc)).recipe.values.canvas!.x, 0.12345);
});

test('camera moves close on themselves', () => {
  for (const scale of ['orbit', 'ground']) for (const move of MOVES) {
    const r = parseRecipe(`scale: ${scale}\nanimation: { camera: ${move}, cameraSpeed: 0.25, spin: 1, clouds: 1, orbit: 1, satellites: 1 }`).recipe, n = loopsToClose(r)!;
    assert.equal(n, move === 'still' ? 1 : 4, move);
    const at = (t: number) => { const v = moved(r, t).values, k = scale === 'ground' ? 'ground' : 'camera'; return Object.values(v[k]!).map((x) => (typeof x === 'number' ? Math.round((((x % 360) + 360) % 360) * 1e6) / 1e6 % 360 : x)); };
    assert.deepEqual(at(n), at(0), `${scale} ${move}`);
    if (move !== 'still') assert.notDeepEqual(at(0.7), at(0));
  }
});

test('the planet of the day is steady, lit, and never a star', () => {
  let day = FIRST_DAY;
  const names = new Set<string>();
  for (let i = 0; i < 60; i++, day = shiftDay(day, 1)) {
    const { text, recipe } = daily(day);
    assert.equal(text, daily(day).text); assert.ok(isDay(day));
    assert.deepEqual(parseRecipe(text).warnings, []);
    assert.equal(recipe.scale, 'orbit'); assert.notEqual(recipe.values.body!.type, 'star');
    assert.ok(Math.abs((recipe.values.camera!.yaw as number) - (recipe.values.light!.azimuth as number)) < 76);
    names.add(text);
  }
  assert.equal(names.size, 60);
  assert.ok(!isDay('2026-13-01') && !isDay('2026-02-30') && !isDay('soon'));
});

test('on the ground, the sky comes back after a day, or holds still', () => {
  const at = (follow: string, turn: number): number[] => { const r = parseRecipe(`scale: ground\nground: { follow: ${follow}, lat: 20 }\nanimation: { spin: 1 }`).recipe; return [...skyCamera(r, turn), groundTurn(r, turn).spin]; };
  const same = (a: number[], b: number[]): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 1e-6);
  assert.ok(same(at('land', 0), at('land', 1)) && !same(at('land', 0), at('land', 0.3)));
  assert.ok(same(at('sky', 0).slice(0, 9), at('sky', 0.3).slice(0, 9)) && at('sky', 0.3)[9]! > 1);
  // Still a rotation: each axis has length 1
  for (const i of [0, 3, 6]) assert.ok(Math.abs(Math.hypot(...at('land', 0.3).slice(i, i + 3)) - 1) < 1e-6);
});

test('the slider holds every scale once', () => { assert.deepEqual(DIAL.map((d) => d.scale).sort(), [...SCALES].sort()); });

test('every scale has facts for its card', () => {
  for (const scale of SCALES) { const f = facts(parseRecipe(`seed: 7\nscale: ${scale}`).recipe); assert.ok(f.kind && f.rows.length >= 3 && f.rows.length <= 8, scale); assert.ok(f.rows.every(([k, v]) => k && v && !/NaN|undefined/.test(v)), scale); }
});
