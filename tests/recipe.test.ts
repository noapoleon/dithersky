import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { MAX_FRAMES, decodeShare, docText, encodeShare, gifLength, loopsToClose, parseRecipe, setInDoc, toGLSLBody } from '../src/recipe.ts';

test('empty and partial recipes get defaults', () => {
  assert.equal(parseRecipe('').recipe.scale, 'orbit');
  const { recipe, warnings } = parseRecipe('body: { seaLevel: 0.3 }');
  assert.equal(recipe.values.body!.seaLevel, 0.3);
  assert.equal(recipe.values.body!.size, 1);
  assert.deepEqual(warnings, []);
});

test('bad values fall back or clamp, with a warning', () => {
  const { recipe, warnings } = parseRecipe('body: { seaLevel: 99, low: red, nope: 1 }\nwhat: 1\nscale: huge\nstyle: 4\nmoon:');
  assert.equal(recipe.values.body!.seaLevel, 1);
  assert.equal(recipe.values.body!.low, '#3F7D3A');
  assert.equal(recipe.values.style!.mode, 'ramp');
  assert.equal(warnings.length, 6);
});

test('broken YAML throws', () => {
  assert.throws(() => parseRecipe('body: { a: 1'));
  assert.throws(() => parseRecipe('- 1\n- 2'));
});

test('editing a value keeps comments', () => {
  const { doc } = parseRecipe('# mine\nbody:\n  seaLevel: 0.3 # low tide\n');
  setInDoc(doc, ['body', 'seaLevel'], 0.6);
  setInDoc(doc, ['light', 'azimuth'], 10);
  setInDoc(doc, ['seed'], 5);
  const out = docText(doc);
  assert.match(out, /# mine/);
  assert.match(out, /seaLevel: 0\.6 # low tide/);
  const again = parseRecipe(out).recipe;
  assert.equal(again.values.light!.azimuth, 10);
  assert.equal(again.seed, 5);
});

test('values can be set on an empty document', () => {
  const { doc } = parseRecipe('moon:\n');
  setInDoc(doc, ['moon', 'size'], 0.2);
  setInDoc(doc, ['style', 'palette'], ['#000000', '#FFFFFF']);
  const { recipe, warnings } = parseRecipe(docText(doc));
  assert.equal(recipe.values.moon!.size, 0.2);
  assert.deepEqual(recipe.values.style!.palette, ['#000000', '#FFFFFF']);
  assert.deepEqual(warnings, []);
});

test('integers become floats in formulas only', () => {
  assert.equal(toGLSLBody('p*3 + 0.5*fbm(p*12, 5)'), 'return p*3.0 + 0.5*fbm(p*12.0, 5.0)\n;');
  assert.equal(toGLSLBody('vec2(1e3, x2)'), 'return vec2(1e3, x2)\n;');
  assert.equal(toGLSLBody('int i = 0; return 1.0;'), 'int i = 0; return 1.0;');
});

test('share links round-trip', async () => {
  const text = 'name: é ✨\nseed: 3\n';
  const s = await encodeShare(text);
  assert.match(s, /^[\w-]+$/);
  assert.equal(await decodeShare(s), text);
});

test('part rotations run for enough loops to close', () => {
  const loops = (yaml: string) => loopsToClose(parseRecipe(yaml).recipe);
  assert.equal(loops('animation: { spin: 2 }'), 1);
  assert.equal(loops('animation: { spin: 0.25 }'), 4);
  assert.equal(loops('animation: { spin: 0.05 }'), 20);
  assert.equal(loops('animation: { spin: 0.5, orbit: 0.2 }'), 2); // no moon, so its orbit does not count
  assert.equal(loops('moon: { size: 0.1 }\nanimation: { spin: 0.5, orbit: 0.2 }'), 10);
  assert.equal(loops('animation: { spin: 0.333 }'), null);
  assert.equal(loops('animation: { spin: 0.333, motion: swing }'), 1);
  assert.equal(gifLength(parseRecipe('animation: { spin: 0.25, duration: 6, fps: 15 }').recipe)!.frames, 360);
});

test('every preset is valid', () => {
  const dir = new URL('../src/presets/', import.meta.url);
  const files = readdirSync(dir);
  assert.ok(files.length > 0);
  for (const f of files) assert.deepEqual(parseRecipe(readFileSync(new URL(f, dir), 'utf8')).warnings, [], f);
});

test('every preset can be saved as a looping GIF', () => {
  for (const f of readdirSync('src/presets')) {
    const g = gifLength(parseRecipe(readFileSync(`src/presets/${f}`, 'utf8')).recipe);
    assert.ok(g && g.frames <= MAX_FRAMES, `${f}: ${g?.frames} frames`);
  }
});
