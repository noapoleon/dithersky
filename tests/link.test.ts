import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cardFile, pages } from '../scripts/pages.ts';
import { bases, fingerprint, kept } from '../scripts/links.ts';
import { TABLE } from '../src/link-table.ts';
import { encodeLink, linkName, readImport, readLink, readYAML, stamp } from '../src/link.ts';
import { VERSION, docText, encodeShare, parseRecipe, setInDoc } from '../src/recipe.ts';
import { seeded } from '../src/daily.ts';
import { randomRecipe } from '../src/random.ts';
import { SCALES, SCHEMA } from '../src/schema.ts';

const all = bases(), quasar = all.find((b) => linkName(b.id) === 'quasar')!.text, print = (t: string) => fingerprint(t, TABLE.length);

test('links that people have still open the same picture', async () => {
  for (const k of kept()) assert.equal(fingerprint((await readLink(k.link, all))!, k.settings), k.is, `#${k.link.slice(0, 40)} opens something else now. The top of src/link.ts says how to change this without breaking links`);
  const names = new Set(kept().map((k) => k.link));
  for (const b of all) assert.ok(names.has(`2-${linkName(b.id)}`) || [...names].some((n) => n.replace(/^\d+-/, '') === linkName(b.id)), `run "npm run links" for ${b.id}`);
});
test('the table knows every setting', () => {
  const rows = new Map(TABLE.map(([p, ...rest]) => [p!, rest])); assert.equal(rows.size, TABLE.length);
  for (const [s, sec] of Object.entries(SCHEMA)) for (const [k, p] of Object.entries(sec.params)) {
    const row = rows.get(`${s}.${k}`); assert.ok(row, `add ${s}.${k} at the end of src/link-table.ts`);
    if (p.kind === 'select') for (const o of p.options) assert.ok(row.includes(o), `add ${o} at the end of the line of ${s}.${k}`);
    else if (p.kind === 'range') assert.match(row[0]!, /^\d$/); else assert.deepEqual(row, [p.kind]);
  }
});
test('a preset is its name, and a change to it is short', async () => {
  assert.equal(new Set(all.map((b) => linkName(b.id))).size, all.length);
  for (const b of all) { const l = await encodeLink(b.text, all); assert.equal(l, `${VERSION}-${linkName(b.id)}`); assert.equal(await readLink(l, all), b.text); }
  const { doc } = parseRecipe(quasar); setInDoc(doc, ['camera', 'yaw'], -31.5); setInDoc(doc, ['seed'], 123456);
  const l = await encodeLink(docText(doc), all); assert.match(l, /^2-quasar=/); assert.ok(l.length < 30, l); assert.equal(print((await readLink(l, all))!), print(docText(doc)));
});
test('any recipe survives a link', async () => {
  const rnd = seeded(11), base = parseRecipe('').recipe, texts = SCALES.flatMap((s) => [0, 1].map(() => randomRecipe(base, rnd, s)));
  texts.push('', 'name: é ✨\nabout: "a: b"\nseed: 0\nscale: galaxy\n', 'name: ""\ncamera: { yaw: 0.12345, x: -0.004, distance: 1.1 }\nstyle: { palette: ["#abcdef", "#000000"] }\nhelpers: |\n  float f(float x) { return x; }\n  // é\nfunctions: { height: "f(p.x)", post: "color*1.5" }\n');
  texts.push(docText((() => { const { doc } = parseRecipe(quasar); doc.delete('about'); doc.delete('blackhole'); return doc; })()));
  for (const t of texts) { const l = await encodeLink(t, all), back = (await readLink(l, all))!; assert.equal(print(back), print(t), l); assert.deepEqual(parseRecipe(back).warnings, []); assert.equal(String(parseRecipe(back).doc.get('about') ?? ''), String(parseRecipe(t).doc.get('about') ?? '')); }
});
test('damaged links and other versions say so', async () => {
  const good = await encodeLink('name: Far\nseed: 9\nmoon: { size: 0.3 }\n', all), swap = good.slice(0, -4) + (good.at(-4) === 'A' ? 'B' : 'A') + good.slice(-3);
  for (const bad of [good.slice(0, -1), good.slice(0, 6), swap, '2=', '2-quasar=', 'r=abc']) await assert.rejects(readLink(bad, all), /damaged/, bad);
  await assert.rejects(readLink('3-quasar', all), /newer version/); await assert.rejects(readLink('99=abcdef', all), /newer version/); await assert.rejects(readLink('0-quasar', all), /very old/);
  await assert.rejects(readLink('2-nothing-like-it', all), /nothing-like-it/);
  assert.equal(await readLink('', all), null); assert.equal(await readLink('about', all), null); assert.equal(await readLink('42', all), null);
});
test('import reads new links and strings', async () => {
  for (const s of ['https://x.example/#2-quasar', '2-quasar', '#2-quasar', ' 2-quasar\n', 'https://x.example/2-quasar/', 'https://x.example/a/2-quasar']) assert.equal(await readImport(s, all), quasar, s);
  await assert.rejects(readImport('https://x.example/#5=abc', all), /newer version/); await assert.rejects(readImport('https://x.example/', all), /does not hold/);
});
test('every preset has a page with its ID card, and the page leads to it', async () => {
  const made = new Map(pages());
  for (const b of all) {
    assert.ok(existsSync(`public/${cardFile(b)}`), `run "npm run cards -- ${linkName(b.id)}"`);
    const l = await encodeLink(b.text, all), html = made.get(l); assert.ok(html, l);
    assert.ok(html.includes(`/${cardFile(b)}"`)); assert.equal(await readLink(/replace\('\.\.\/#(.*?)'/.exec(html)![1]!, all), b.text);
  }
});
test('version 1 links keep the defaults they were made with', async () => {
  assert.equal(parseRecipe((await readLink(`r=${await encodeShare('seed: 4\n')}`, all))!).recipe.values.style!.pixel, 6);
  const text = readFileSync('src/presets/01-nl-42b.yaml', 'utf8'); assert.equal(await readLink(`r=${await encodeShare(text)}`, all), text);
});
test('YAML carries its version', () => {
  const y = stamp('seed: 4\n'); assert.equal(y, `version: ${VERSION}\nseed: 4\n`); assert.equal(stamp(y), y); assert.equal(readYAML(y), 'seed: 4\n');
  assert.throws(() => readYAML('version: 9\nseed: 4\n'), /newer version/); assert.throws(() => readYAML('version: 0\nseed: 4\n'), /very old/);
  assert.equal(parseRecipe(readYAML('version: 1\nseed: 4\n')).recipe.values.style!.pixel, 6);
});
