import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCALES, SCHEMA } from '../src/schema.ts';
import { docText, encodeShare, parseRecipe, readImport, setInDoc } from '../src/recipe.ts';
import { ASPECTS, cropTo, frameRect, frameView, heldView, screenView, withAspect, withSize, type Canvas } from '../src/view.ts';
import { randomRecipe, randomize } from '../src/random.ts';
import { COLOR_SETS, applyColors } from '../src/colors.ts';
import { FADERS, SWITCHES, thingsFor } from '../src/layout.ts';

test('every knob has a place in a panel, at every scale', () => {
  for (const scale of SCALES) {
    const placed = thingsFor(scale).flatMap((t) => t.pages.flatMap((p) => p.items)).filter((i) => i.includes('.'));
    const wanted = Object.entries(SCHEMA).filter(([, s]) => !s.scales || s.scales.includes(scale)).flatMap(([sk, s]) => Object.keys(s.params).map((k) => `${sk}.${k}`));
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

test('import takes a link, a string or YAML', async () => {
  const text = 'name: Test\nseed: 7\n', packed = await encodeShare(text);
  assert.equal(await readImport(` https://x.example/app/#r=${packed}\n`), text);
  assert.equal(await readImport(packed), text);
  assert.equal(await readImport(text), text.trim());
  for (const bad of ['', 'hello', 'https://example.com/', `${packed.slice(0, 18)}`, '- a\n- b']) await assert.rejects(readImport(bad), Error, bad);
});

test('frame settings survive YAML', () => {
  const { doc } = parseRecipe('canvas: { width: 600 }');
  setInDoc(doc, ['canvas', 'x'], 0.12345);
  assert.equal(parseRecipe(docText(doc)).recipe.values.canvas!.x, 0.12345);
});
