// Drives the real interface in an installed browser. Usage: npm run e2e [-- group]
// Every group gets its own browser, and they run side by side.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer, { type Page } from 'puppeteer-core';
import { parseRecipe } from '../src/recipe.ts';

const shots = process.env.SHOTS ?? mkdtempSync('/tmp/dithersky-');
const executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox', filter = process.argv[2] ?? '';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls!.local[0]!;

type Check = (name: string, fn: () => Promise<void>) => Promise<void>;
function helpers(page: Page) {
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const ready = () => page.waitForSelector('#canvas[data-ready]', { timeout: 15_000 });
  /** Waits until the panels have stopped moving. */
  const settled = async () => { let same = 0; while (same < 3) { same = await page.evaluate(() => !('moving' in document.body.dataset)) ? same + 1 : 0; await wait(40); } await ready(); };
  const click = async (s: string) => { await page.waitForSelector(s); await page.click(s); };
  /** Goes to a page the way people do: with its own key, or with Settings, the first menu, the button, and one more button when that is a menu too. */
  const thing = async (id: string, n = 1) => {
    await page.evaluate((id, n) => {
      const hit = (q: string) => { const e = document.querySelector<HTMLElement>(q); if (!e) throw new Error(`no ${q}`); e.click(); }, main = document.getElementById('main')!, lit = (q: string) => document.querySelector(q)!.getAttribute('aria-pressed') === 'true';
      if (document.getElementById(`open-${id}`)) { if (!lit(`#open-${id}`)) hit(`#open-${id}`); if (document.getElementById('panel-back')) hit('#panel-back'); } else {
        if (!lit('#open-home')) hit('#open-home');
        if (main.dataset.shown !== 'home') hit('#panel-home');
        hit(`#main [data-go=${id}]`);
      }
      if (main.dataset.page === 'menu') hit(`#main .tile:nth-child(${n})`); else if (n > 1) hit('#open-import');
    }, id, n);
    await page.waitForSelector(`#main[data-shown=${id}] .content`); await settled();
  };
  const tool = thing;
  const yaml = async () => { await tool('maths', 2); return page.$eval('#yaml', (e) => (e as HTMLTextAreaElement).value); };
  const type = (s: string, v: string) => page.$eval(s, (e, v) => { const a = e as HTMLInputElement; a.value = v; a.dispatchEvent(new Event('input')); a.dispatchEvent(new Event('change')); }, v);
  const image = async () => { await settled(); return page.$eval('#canvas', (c) => (c as HTMLCanvasElement).toDataURL()); };
  const shot = (name: string) => page.screenshot({ path: `${shots}/${name}.png` });
  const undo = async () => { await page.focus('#viewport'); await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); };
  const saved = async (n: number, timeout = 45_000) => { await page.waitForFunction((n) => (window as any).saved.length === n, { timeout }, n); };
  return { wait, ready, settled, click, thing, tool, yaml, type, image, shot, undo, saved };
}
type H = ReturnType<typeof helpers>;
const canvasSettings = (text: string) => Object.fromEntries([...(/canvas:\s*(\{[^}]*\}|(?:\n  .*)+)/.exec(text)?.[1] ?? '').matchAll(/(\w+): (-?[\d.]+)/g)].map((m) => [m[1], Number(m[2])]));

const GROUPS: Record<string, (page: Page, check: Check, h: H) => Promise<void>> = {
  async controls(page, check, { settled, thing, yaml, type, undo, shot, click }) {
    const cx = 580, cy = 430;
    await check('a first visit opens the presets', async () => { await page.waitForSelector('.presets'); await settled(); await shot('presets');
      assert.equal(await page.$$eval('.presets button', (l) => l.length), 9); for (let i = 2; i <= 14; i++) { await click(`#main .kinds button:nth-child(${i})`); assert.ok(await page.$$eval('.presets button', (l) => l.length) >= 3, `kind ${i}`); } await settled(); await shot('presets-holes'); });
    await check('drag orbits, undo and redo restore', async () => {
      const before = await yaml();
      await page.mouse.move(cx, cy); await page.mouse.down({ button: 'middle' });
      await page.mouse.move(cx + 80, cy + 20, { steps: 4 }); await page.mouse.up({ button: 'middle' });
      const after = await yaml(); assert.match(after, /yaw: -\d/);
      await undo(); assert.equal(await yaml(), before);
      await click('#redo'); assert.equal(await yaml(), after);
      await click('#undo'); assert.equal(await yaml(), before);
    });
    await check('wheel zooms', async () => { await page.mouse.move(cx, cy); await page.mouse.wheel({ deltaY: 100 }); assert.ok(!(await yaml()).includes('distance: 3.25')); });
    await check('S with a typed number, G cancelled by Escape', async () => {
      await thing('body');
      await page.focus('#viewport'); await page.keyboard.press('s'); await page.keyboard.type('1.2');
      assert.match(await page.$eval('#status', (e) => e.textContent!), /Scale Planet · 1\.2 .*Size 1\.2/);
      await page.keyboard.press('Enter');
      assert.match(await yaml(), /size: 1\.2/);
      await page.focus('#viewport'); await page.keyboard.press('g'); await page.mouse.move(cx + 120, cy + 60);
      await page.keyboard.press('x'); await page.keyboard.press('Escape');
      assert.match(await yaml(), /size: 1\.2/); assert.ok(!/ x: 0\.[1-9]/.test(await yaml()));
    });
    await check('YAML edits drive the sliders, comments survive', async () => {
      await type('#yaml', (await yaml()).replace('seaLevel: 0.5', 'seaLevel: 0.61'));
      await thing('body');
      assert.equal(await page.$eval('#p-body-seaLevel', (e) => (e as HTMLInputElement).value), '0.61');
      await type('#p-body-seaLevel', '0.4');
      const text = await yaml(); assert.match(text, /seaLevel: 0\.4/); assert.match(text, /# Dark to light/);
    });
    await check('a switch turns a layer off and brings its value back', async () => {
      await thing('sky', 2); await click('#sw-nebula'); assert.match(await yaml(), /nebula: \{ density: 0,/);
      await thing('sky', 2); await click('#sw-nebula'); assert.match(await yaml(), /nebula: \{ density: 0\.5,/);
    });
  },
  async layout(page, check, { settled, thing, yaml, type, shot, click }) {
    await page.waitForSelector('.presets'); await settled();
    await check('the light pad sets both angles', async () => {
      await thing('light');
      const b = (await (await page.$('.pad'))!.boundingBox())!;
      await page.mouse.click(b.x + b.width / 2, b.y + b.height * 0.25);
      const v = await page.evaluate(() => ['azimuth', 'elevation'].map((k) => Number((document.getElementById(`p-light-${k}`) as HTMLInputElement).value)));
      assert.ok(Math.abs(v[0]!) <= 2 && v[1]! > 45, String(v));
    });
    await check('no page is cut off at 1400 x 860, and every object opens', async () => {
      const over: string[] = [], cut = new Set<string>();
      await thing('light'); await click('#panel-home'); await settled();
      const look = async (at: string) => {
        for (const t of await page.$$eval('.knob > label, .label, .colour > span, .c, .k, .t, .tile, .crt h2', (l) => l.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent!))) cut.add(t);
        if (await page.$eval('.content', (e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)) over.push(`${at}: ${await page.$eval('.content', (e) => `${e.scrollHeight - e.clientHeight} tall, ${e.scrollWidth - e.clientWidth} wide`)}`);
      };
      await look('home'); await shot('home');
      for (const id of await page.$$eval('#main .tile', (l) => l.map((e) => (e as HTMLElement).dataset.go!).filter((x) => x !== 'maths'))) {
        await page.evaluate((id) => { if (document.getElementById('main')!.dataset.shown !== 'home') document.getElementById('panel-home')!.click(); document.querySelector<HTMLElement>(`#main [data-go=${id}]`)!.click(); }, id); await settled(); await look(id);
        const n = await page.$$eval('#main .tile', (l) => l.length);
        for (let i = 1; i <= n; i++) { await click(`#main .tile:nth-child(${i})`); await settled(); await look(`${id} ${i}`); await click('#panel-back'); await settled(); }
      }
      assert.deepEqual([over, [...cut]], [[], []]);
    });
    await check('the view and the tablet hold still while one page replaces another', async () => {
      await thing('body'); await shot('panel');
      for (const next of ['#panel-home', '[data-go=maths]', '[data-go=maths]', '#open-presets', '#open-share']) {
        const r = await page.evaluate(async (next) => {
          const c = document.getElementById('canvas') as HTMLCanvasElement, seen = new Set<string>(), t0 = performance.now(), foot = () => { const b = document.getElementById('main')!.getBoundingClientRect(); return `${b.left} ${b.top} ${b.width} ${b.height}`; }, feet = new Set([foot()]);
          (document.querySelector(next) as HTMLElement).click();
          while (performance.now() - t0 < 700) { await new Promise(requestAnimationFrame); seen.add(c.toDataURL()); feet.add(foot()); }
          return [seen.size, feet.size];
        }, next);
        assert.deepEqual(r, [1, 1], next); await settled();
      }
    });
    await check('back goes up one level, home goes to the first menu, and a shut tablet is gone', async () => {
      const at = () => page.$eval('#main', (e) => `${(e as HTMLElement).dataset.shown} ${(e as HTMLElement).dataset.page}`);
      await thing('body', 2); assert.equal(await at(), 'body 1'); await click('#panel-back'); assert.equal(await at(), 'body menu'); await click('#panel-back'); assert.equal(await at(), 'home menu');
      await thing('sky', 2); await click('#panel-home'); assert.equal(await at(), 'home menu'); await thing('share', 2); assert.equal(await at(), 'share import'); await click('#panel-back'); assert.equal(await at(), 'share share'); assert.equal(await page.$('#panel-back, #panel-home'), null, 'a page with its own key stands alone');
      const ways = await page.evaluate(() => { document.getElementById('open-home')!.click(); document.getElementById('panel-home')?.click(); return [...document.querySelectorAll('#main .tile')].filter((e) => document.getElementById(`open-${(e as HTMLElement).dataset.go}`)).length; }); assert.equal(ways, 0, 'one way to everything');
      await thing('body', 2); await click('#panel-shut'); await settled(); await shot('shut');
      assert.equal(await page.$eval('#main', (e) => getComputedStyle(e).visibility), 'hidden'); assert.equal(await page.$eval('#rails', (e) => { const c = e as HTMLCanvasElement; return c.width && c.height && getComputedStyle(c).visibility !== 'hidden' ? c.getContext('2d')!.getImageData(0, 0, c.width, Math.max(1, c.height - 40)).data.some((v) => v > 0) : false; }), false, 'nothing is left of it');
      await click('#open-home'); await settled(); assert.equal(await at(), 'body 1', 'and it comes back where it was'); await click('#open-home'); await settled(); assert.ok(await page.$eval('#main', (e) => !('open' in (e as HTMLElement).dataset)));
      await thing('body');
    });
    await check('another panel is out in under half a second', async () => {
      const ms = await page.evaluate(async () => { document.getElementById('panel-home')!.click(); const t0 = performance.now(), m = document.getElementById('main')!; (document.querySelector('[data-go=light]') as HTMLElement).click(); for (let open = 0; open < 2;) { open = m.dataset.shown === 'light' && !m.querySelector<HTMLElement>('.plate')!.style.clipPath ? open + 1 : 0; await new Promise(requestAnimationFrame); if (performance.now() - t0 > 3000) break; } return performance.now() - t0; });
      console.log('   swap', Math.round(ms), 'ms'); assert.ok(ms < 500, `${ms}`); await settled();
    });
    await check('the scale dial and its names change the scale', async () => {
      await type('.dial-range', '8'); assert.match(await yaml(), /scale: galaxy/);
      await type('.dial-range', '9'); assert.match(await yaml(), /scale: merger/); await type('.dial-range', '7'); assert.match(await yaml(), /scale: remnant/); await click('#scales [data-scale=orbit]'); assert.match(await yaml(), /scale: orbit/);
    });
  },
  async keys(page, check, { wait, settled, thing, click, shot }) {
    await page.waitForSelector('.presets'); await settled();
    await check('every label sits on the 2 px grid, and every key on whole pixels', async () => {
      const off: string[] = [];
      for (const id of ['body', 'light', 'style']) {
        await thing(id);
        off.push(...await page.$$eval('#deck button[data-skin], #main .c, #main .meter, #main .knob > label, #deck .t, #deck .padkey span', (l) => l.filter((e) => { const b = e.getBoundingClientRect(), n = e.matches('[data-skin], .c, .meter') ? 1 : 2, f = (v: number) => Math.abs(v / n - Math.round(v / n)) > 0.02; return b.width && (f(b.left) || f(b.top)); }).map((e) => `${e.textContent}`)));
      }
      assert.deepEqual(off, []);
    });
    await check('a greyed-out key knocks once', async () => {
      const b = await page.$eval('#redo', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, off: (e as HTMLButtonElement).disabled }; }); assert.ok(b.off);
      const n = await page.evaluate(() => (window as any).sounds as number), at = () => page.$eval('#redo', (e) => getComputedStyle(e).backgroundImage + e.querySelector('svg')!.getBoundingClientRect().top), was = await at();
      await page.mouse.move(b.x, b.y); await page.mouse.down(); assert.notEqual(await at(), was, 'it gives a little'); await shot('stuck'); await page.mouse.up(); assert.equal(await at(), was); assert.equal(await page.evaluate(() => (window as any).sounds as number) - n, 1);
    });
    await check('keys and sliders click, and mute is remembered', async () => {
      await page.evaluate(() => localStorage.setItem('music', 'off')); await page.reload(); await settled(); // the drums would be counted too
      const heard = async (f: () => Promise<unknown>) => { const n = await page.evaluate(() => (window as any).sounds as number); await f(); return await page.evaluate(() => (window as any).sounds as number) - n; };
      await thing('style'); await click('#panel-back'); await settled();
      assert.equal(await heard(() => click('.tile:nth-child(2)')), 1, 'glass clicks once'); await thing('style');
      const r = (await (await page.$('#main .meter'))!.boundingBox())!;
      const drag = async () => { await page.mouse.move(r.x + 12, r.y + r.height / 2); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(r.x + 12 + ((r.width - 24) * i) / 20, r.y + r.height / 2); await wait(25); } await page.mouse.up(); };
      const n = await heard(drag); console.log('   slider', n, 'clicks'); assert.ok(n >= 12 && n <= 30, `${n} clicks along a slider`);
      await page.focus('#viewport'); await page.keyboard.press('m');
      assert.equal(await heard(async () => { await drag(); await click('#panel-back'); }), 0, 'muted'); await settled(); assert.equal(await page.evaluate(() => localStorage.getItem('sound')), 'off');
      await page.keyboard.press('m'); assert.equal(await page.evaluate(() => localStorage.getItem('sound')), 'on');
    });
    await check('grids and choices sit together, other keys keep their distance', async () => {
      const gaps = (q: string) => page.$$eval(q, (l) => l.flatMap((row) => { const k = [...row.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width).sort((a, b) => a.top - b.top || a.left - b.left); return k.slice(1).flatMap((b, i) => (Math.abs(b.top - k[i]!.top) < 1 ? [b.left - k[i]!.right] : [])); }));
      const tight = await gaps('[data-group]'), loose = await gaps('.line, .run, #photo .row, #player .row');
      assert.ok(tight.length > 8 && tight.every((g) => g >= -4.1 && g <= -1.9), `${tight}`); assert.ok(loose.every((g) => g >= 4 && g <= 18), `${loose}`);
    });
  },
  async panels(page, check, { settled, thing, shot, click }) {
    await check('quick clicks leave the last panel out, and closing it stays closed', async () => {
      await page.evaluate(async () => { for (const id of ['presets', 'random', 'share']) { (document.querySelector(`#open-${id}`) as HTMLElement).click(); await new Promise((r) => setTimeout(r, 120)); } });
      await settled(); assert.equal(await page.$eval('#main', (e) => (e as HTMLElement).dataset.shown), 'share'); assert.deepEqual(await page.$$eval('#keypad [aria-pressed=true]', (l) => l.map((e) => e.id)), ['open-share']);
      await click('#panel-shut'); await settled(); assert.ok(await page.$eval('#main', (e) => !('open' in (e as HTMLElement).dataset)));
      await thing('body');
    });
    await check('the timeline lights up to where you click', async () => {
      const b = (await (await page.$('#timeline'))!.boundingBox())!, lit = () => page.$eval('.lit', (e) => Number(/- (\d+)px/.exec((e as HTMLElement).style.clipPath)![1]));
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); assert.ok(Math.abs(await lit() - b.width / 2) <= 20, `${await lit()} of ${b.width}`); await shot('timeline');
      await page.mouse.click(b.x + 3, b.y + b.height / 2); assert.ok(await lit() <= 28);
    });
    await check('Escape sends the panel back, N brings it out, P hides everything', async () => {
      await page.focus('#viewport'); await page.keyboard.press('Escape'); await settled();
      const seen = () => page.$$eval('.panel', (l) => l.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.id + ('open' in (e as HTMLElement).dataset ? ' open' : '')).join());
      assert.equal(await seen(), 'deck open');
      await page.keyboard.press('n'); await settled(); assert.equal(await seen(), 'main open,deck open');
      await page.keyboard.press('p'); await settled(); assert.equal(await seen(), ''); await shot('picture');
      await page.keyboard.press('p'); await settled(); assert.equal(await seen(), 'main open,deck open');
    });
  },

  async maths(page, check, { settled, thing, tool, type, image, shot, click, yaml, ready }) {
    await check('a formula renders, a broken one reports its line and keeps the picture', async () => {
      await tool('maths', 1);
      const before = await image();
      await type('#f-height', '0.3 + 0.7*ridged(p*3)');
      const good = await image(); assert.notEqual(good, before);
      await type('#f-height', 'fbm(p*3'); await ready();
      assert.match(await page.$eval('#e-height', (e) => e.textContent!), /line \d+/);
      await shot('maths-error'); assert.equal(await image(), good);
      await type('#f-height', 'float h = 0.0; for (int i = 0; i < 3; i++) h += noise(p * float(i + 1)); return h / 3.0;');
      assert.notEqual(await image(), good); assert.equal(await page.$eval('#e-height', (e) => e.textContent), '');
    });
    await check('a formula using t animates', async () => {
      await type('#f-height', 'fbm(p*2 + sin(TAU*t), 4)');
      await thing('animation'); await type('#p-animation-spin', '0');
      const at = async (v: string) => { await type('#time', v); return image(); };
      const start = await at('0'); assert.notEqual(await at('0.25'), start); assert.equal(await at('0'), start);
    });
    await check('every scale compiles from one recipe', async () => {
      const seen = new Set<string>();
      const all = await page.$$eval('#scales [data-scale]', (l) => l.map((e) => (e as HTMLElement).dataset.scale!));
      for (const k of all) { await click(`#scales [data-scale=${k}]`); seen.add(await image()); assert.equal(await page.$eval('#toast', (e) => (e as HTMLElement).hidden), true); }
      assert.equal(all.length, 13); assert.equal(seen.size, 13);
    });
    await check('a moved nebula keeps its shape when the camera turns', async () => {
      // Renders two angles, then compares the colour of the same directions in the sky
      const off = await page.evaluate(`(async () => {
        const { Renderer, cameraMatrix } = await import('/src/renderer.ts'), { parseRecipe } = await import('/src/recipe.ts'), R = new Renderer(document.createElement('canvas')), W = 512;
        const shot = (yaw, pitch) => { const r = parseRecipe('scale: orbit\\nstyle: { mode: smooth, dither: none, pixel: 2 }\\ncanvas: { width: 512, height: 512 }\\nstars: { density: 0, galaxies: 0 }\\nbody: { size: 0.05 }\\ncamera: { distance: 20, yaw: ' + yaw + ', pitch: ' + pitch + ' }\\nnebula: { density: 1, coverage: 0.7, x: 1.5, y: -1 }').recipe; R.render(r, { time: 0 }); return { d: R.read().data, m: cameraMatrix(r) }; };
        const a = shot(0, 0), b = shot(12, 8), at = (s, x, y) => s.d[(y * W + x) * 4]; let diff = 0, light = 0;
        for (let j = 8; j < W; j += 4) for (let i = 8; i < W; i += 4) {
          const u = (i - 255.5) / 256, v = (255.5 - j) / 256; if (Math.hypot(u, v) < 0.35) continue;
          const d = [0, 1, 2].map((k) => a.m[k] * u + a.m[3 + k] * v - a.m[6 + k] * 2), c = [0, 3, 6].map((k) => b.m[k] * d[0] + b.m[k + 1] * d[1] + b.m[k + 2] * d[2]);
          const x = Math.round(c[0] / -c[2] * 512 + 255.5), y = Math.round(255.5 - c[1] / -c[2] * 512), X = (x - 255.5) / 256, Y = (y - 255.5) / 256;
          if (c[2] >= 0 || x < 8 || y < 8 || x > 503 || y > 503 || Math.hypot(X, Y) < 0.35) continue;
          diff += Math.abs(at(a, i, j) - at(b, x, y)); light += at(a, i, j);
        }
        return diff / light;
      })()`) as number;
      assert.ok(off < 0.08, `${(off * 100).toFixed(1)}% different`);
    });
    await check('randomizers: anything, a surprise, one part, one page', async () => {
      await tool('random');
      const seed = () => page.$eval('#seed', (e) => (e as HTMLInputElement).value), error = () => page.$eval('#toast', (e) => (e as HTMLElement).hidden || !e.classList.contains('error'));
      for (let i = 0; i < 10; i++) { await click('#random-all'); await settled(); assert.ok(await error()); await shot(`random-${i}`); }
      await click('#random-surprise'); await settled(); const s = await seed(), before = await image();
      await click('#random-colors'); assert.notEqual(await image(), before); assert.equal(await seed(), s, 'colours only');
      await click('#scales [data-scale=orbit]'); await thing('light');
      const az = () => page.$eval('#p-light-azimuth', (e) => (e as HTMLInputElement).value), old = await az(); await click('#panel-dice'); assert.notEqual(await az(), old); assert.equal(await seed(), s);
    });
    await check('share and import round-trip as link, string and YAML', async () => {
      await page.evaluate(() => { (window as any).copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as any).copied.push(t); } } }); });
      const text = await yaml();
      await tool('share', 1);
      for (const k of ['link', 'string', 'yaml']) await click(`#copy-${k}`);
      await page.waitForFunction(() => (window as any).copied.length === 3);
      const copied = await page.evaluate(() => (window as any).copied as string[]);
      for (const c of copied) {
        await click('#scales [data-scale=galaxy]');
        await tool('share', 2); await type('#import', c); await click('#import-load'); await page.waitForFunction(() => /^Loaded/.test(document.getElementById('toast')!.textContent!) && !document.getElementById('toast')!.hidden);
        assert.deepEqual(parseRecipe(await yaml()).recipe, parseRecipe(text).recipe);
      }
      await tool('share', 2); await type('#import', 'not a recipe'); await click('#import-load');
      await page.waitForFunction(() => /must be a list/.test(document.querySelector('[role=alert]')!.textContent!));
    });
  },

  async camera(page, check, { settled, wait, shot, click, type, yaml, saved, undo }) {
    const frame = () => page.$eval('#frame', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    const size = () => page.$$eval('#photo .by input', (l) => l.map((e) => Number((e as HTMLInputElement).value)));
    const drag = async (x: number, y: number, dx: number, dy: number) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); };
    const drop = async () => { await page.mouse.up(); await wait(400); await settled(); };
    const aspect = (n: number) => click(`#photo .joined button:nth-child(${n})`);
    /** Saves the frame, and compares it with the pixels on screen inside the frame. */
    const matches = async (n: number) => {
      await click('#photo-save'); await saved(n); await settled();
      return page.evaluate(async (n) => {
        const s = (window as any).saved[n - 1], bmp = await createImageBitmap(s.blob), live = document.getElementById('canvas') as HTMLCanvasElement, f = document.getElementById('frame')!.getBoundingClientRect();
        const read = (src: CanvasImageSource, x: number, y: number, w: number, h: number, cols: number, rows: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.drawImage(src, x, y, w, h, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, out: number[] = [], k = w / cols; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = (Math.floor((j + 0.5) * k) * w + Math.floor((i + 0.5) * k)) * 4; out.push(d[p]!, d[p + 1]!, d[p + 2]!); } return out; };
        const pixel = 3, cols = Math.floor(bmp.width / pixel), rows = Math.floor(bmp.height / pixel), cell = Math.round(f.width / Math.ceil(bmp.width / pixel));
        const a = read(bmp, 0, 0, cols * pixel, rows * pixel, cols, rows), b = read(live, Math.round(f.x), Math.round(f.y), cols * cell, rows * cell, cols, rows);
        let diff = 0; for (let i = 0; i < a.length; i += 3) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) diff++;
        return { width: bmp.width, height: bmp.height, diff: diff / (a.length / 3) };
      }, n);
    };
    await check('C opens camera mode with the frame in sight', async () => {
      await page.focus('#viewport'); await page.keyboard.press('c'); await settled();
      const f = await frame(), deck = await page.$eval('#photo', (e) => e.getBoundingClientRect().top);
      assert.ok(f.y > 0 && f.y + f.h < deck, JSON.stringify([f, deck])); assert.ok(Math.abs(f.w - f.h) < 2); assert.deepEqual(await size(), [1024, 1024]);
    });
    await check('the saved file is the frame, pixel for pixel', async () => { const m = await matches(1); assert.equal(m.width, 1024); assert.ok(m.diff < 0.0005, `${m.diff}`); });
    await check('every aspect ratio, both ways up', async () => {
      for (const [n, r] of [[2, 1], [3, 5 / 4], [4, 4 / 3], [5, 3 / 2], [6, 16 / 9], [7, 2], [8, 21 / 9]] as const) {
        await aspect(n); await wait(60);
        const [w, h] = await size() as [number, number]; assert.ok(Math.abs(w / h / r - 1) < 0.003, `${n}: ${w}x${h}`); assert.equal(Math.min(w, h), 1024);
        await click('#photo-flip'); await wait(60); assert.deepEqual(await size(), [h, w]); await click('#photo-flip'); await wait(60);
      }
      const label = () => page.$eval('#photo .joined button:nth-child(6)', (e) => e.textContent), upright = async () => { const [w, h] = await size() as [number, number]; return h > w; };
      await aspect(6); await wait(60); assert.deepEqual([await label(), await upright()], ['16:9', false]);
      await click('#photo-flip'); await wait(60); assert.deepEqual([await label(), await upright()], ['9:16', true]); await aspect(4); await wait(60); assert.ok(await upright(), 'the next ratio stays upright');
      // From a square, the window decides
      await aspect(2); await wait(60); await click('#photo-done'); await page.setViewport({ width: 390, height: 844 }); await settled(); await page.focus('#viewport'); await page.keyboard.press('c'); await settled();
      assert.equal(await label(), '9:16'); await aspect(6); await wait(60); assert.ok(await upright(), 'portrait on a phone'); await wait(400); await settled(); await shot('camera-phone');
      await aspect(2); await wait(60); await click('#photo-done'); await page.setViewport({ width: 1400, height: 860 }); await settled(); await page.focus('#viewport'); await page.keyboard.press('c'); await settled(); assert.equal(await label(), '16:9');
      await type('#photo input[type=text]', '7:5'); const [w, h] = await size() as [number, number]; assert.ok(Math.abs(w / h - 1.4) < 0.003);
      await settled(); await shot('camera-7-5');
    });
    await check('a corner crop keeps the ratio and holds the scene still, and saves exactly', async () => {
      await aspect(6); await wait(400); await settled();
      const f = await frame(); await drag(f.x + f.w, f.y + f.h, -f.w * 0.45, -20);
      const held = await frame(); assert.ok(Math.abs(held.x - f.x) <= 4 && Math.abs(held.y - f.y) <= 4, 'the far corner stays put');
      await drop();
      const [w, h] = await size() as [number, number]; assert.ok(w < 1820 && Math.abs(w / h / (16 / 9) - 1) < 0.02, `${w}x${h}`);
      const g = await frame(); await drag(g.x + g.w / 2, g.y + g.h / 2, 90, -50); await drop();
      const m = await matches(2); assert.equal(m.width, w); assert.ok(m.diff < 0.0005, `${m.diff}`);
      await shot('camera-crop');
    });
    await check('free crop, then undo', async () => {
      const before = await size(); await aspect(1); await wait(400); await settled();
      const f = await frame(); await drag(f.x + f.w, f.y + f.h / 2, -120, 0); await drop();
      const [w, h] = await size() as [number, number]; assert.ok(w < before[0]! && Math.abs(h - before[1]!) <= 6);
      await undo(); await settled(); assert.ok(Math.abs((await size())[0]! - before[0]!) <= 6);
    });
    await check('an exact size survives cropping', async () => {
      await page.select('#photo-size', '1'); await wait(400); await settled(); assert.deepEqual(await size(), [1920, 1080]);
      const f = await frame(); await drag(f.x, f.y, f.w * 0.2, 10); await drop(); assert.deepEqual(await size(), [1920, 1080]);
      await click('#photo-center'); await wait(400); await settled(); assert.deepEqual(await size(), [1920, 1080]);
    });
    await check('dragging still works with everything selected', async () => {
      const kept = () => page.evaluate(() => Object.values({ ...localStorage }).join('|')), f = await frame(), was = await kept(); await page.evaluate(() => getSelection()!.selectAllChildren(document.body));
      await drag(f.x + f.w / 2, f.y + f.h / 2, 40, 0); await drop(); await wait(500); await settled(); assert.notEqual(await kept(), was); await page.evaluate(() => getSelection()!.removeAllRanges()); await undo(); await settled();
    });
    await check('scene drag orbits, arrows nudge, Escape leaves with the crop kept', async () => {
      const f = await frame(); await page.focus('#frame'); await page.keyboard.press('ArrowRight'); await wait(700); await settled();
      await page.$$eval('#photo .joined', (l) => (l[2]!.lastElementChild as HTMLElement).click());
      await drag(f.x + f.w / 2, f.y + f.h / 2, 60, 0); await drop();
      await page.keyboard.press('Escape'); await settled();
      const text = await yaml(), c = canvasSettings(text); assert.match(text, /yaw: -\d/); assert.equal(c.width, 1920); assert.ok(c.x! > 0, text);
    });
  },

  async files(page, check, { settled, saved, click, shot, tool }) {
    await check('PNG and GIF export', async () => {
      await settled(); await click('.presets button'); await settled();
      await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await saved(1); await settled();
      await page.keyboard.down('Control'); await page.keyboard.press('g'); await page.keyboard.up('Control'); await saved(2); await settled(); await click('#photo-done'); await settled();
      const files = await page.evaluate(async () => Promise.all((window as any).saved.map(async (s: any) => {
        const u = new Uint8Array(await s.blob.arrayBuffer()); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return { name: s.name, data: btoa(b) };
      })));
      for (const f of files) { writeFileSync(`${shots}/${f.name}`, Buffer.from(f.data, 'base64')); console.log('  ', f.name, Math.round((f.data.length * 0.75) / 1024), 'KB'); }
    });
    await check('phone and small laptop layouts fit', async () => {
      for (const [w, h] of [[390, 800], [1280, 720], [1024, 768]] as const) {
        await page.setViewport({ width: w, height: h }); await settled(); await tool('presets'); await settled(); await shot(`size-${w}`);
        const out = await page.$$eval('#main, #photo, #info, #controls, #keypad', (l) => l.filter((e) => getComputedStyle(e).visibility === 'visible' && !(e as HTMLElement).inert).filter((e) => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1; }).map((e) => e.id));
        assert.deepEqual(out, [], `${w}`); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.focus('#viewport'); await page.keyboard.press('c'); await settled(); await shot(`camera-${w}`);
        assert.ok(await page.evaluate(() => { const f = document.getElementById('frame')!.getBoundingClientRect(), d = document.getElementById('photo')!.getBoundingClientRect(); return f.top >= 0 && f.bottom <= d.top && f.left >= 0 && f.right <= innerWidth && d.left >= -1 && d.right <= innerWidth + 1; }), `camera ${w}`);
        await click('#photo-done'); await settled();
      }
    });
  },
  async extras(page, check, { settled, wait, saved, click, shot, tool, thing, yaml, type }) {
    const names = () => page.evaluate(() => (window as any).saved.map((f: any) => [f.name, f.blob.size]) as [string, number][]);
    await check('planet of the day opens, and its link brings it back', async () => {
      await click('#panel-shut'); await settled(); await click('#open-presets'); await settled(); await click('.kinds .c'); await page.waitForSelector('.daily .pic'); await settled(); await shot('daily');
      const name = await page.$eval('#day-name', (e) => e.textContent!);
      await click('#day-open'); await settled(); assert.ok((await yaml()).includes(name));
      const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
      await type('#yaml', 'name: Other\n');
      await page.evaluate((d) => { location.hash = `day=${d}`; }, day); await wait(600); await settled();
      assert.ok((await yaml()).includes(name));
    });
    await check('moons travel around the planet, and the menus have a light for each layer', async () => {
      const lit = () => page.$eval('.led[data-layer=moon]', (e) => !e.classList.contains('off'));
      await thing('around'); if (!(await page.$eval('#sw-moon', (e) => e.getAttribute('aria-checked') === 'true'))) await click('#sw-moon'); assert.equal(await page.$eval('#p-animation-orbit', (e) => (e as HTMLInputElement).value), '0.25');
      await click('#panel-back'); await settled(); assert.equal(await page.$$eval('.led', (l) => l.length), 3); assert.ok(await lit()); await click('#panel-back'); await settled(); assert.ok(await lit());
      await thing('around'); await click('#sw-moon'); await click('#panel-back'); await settled(); assert.ok(!(await lit())); await thing('around'); await click('#sw-moon');
    });
    await check('a copied link opens the same picture, and a link from a later version says so', async () => {
      const text = () => page.evaluate(() => JSON.parse(JSON.stringify(localStorage)) as Record<string, string>).then((o) => Object.values(o).find((v) => v.includes('seed:')) ?? '');
      const copied = async (id: string) => { await click(id); await page.waitForFunction(() => (window as any).copied); return page.evaluate(() => { const c = (window as any).copied as string; (window as any).copied = ''; return c; }); };
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => { (window as any).copied = t; return Promise.resolve(); } } }));
      const go = async (hash: string) => { await page.evaluate((x) => { location.hash = x; }, hash); await wait(700); await settled(); };
      await go('2-quasar'); const was = await text(); assert.match(was, /name: Quasar/);
      await click('#open-share'); await wait(500); assert.match(await copied('#copy-link'), /\/2-quasar\/$/); assert.match(await copied('#copy-yaml'), /^version: 2\n/);
      await go('2-nl-42b'); assert.match(await text(), /name: NL-42b/); await go('2-quasar'); assert.equal(await text(), was);
      await go('3-quasar'); assert.match(await page.$eval('#toast', (e) => (e as HTMLElement).hidden ? '' : e.textContent!), /newer version/); assert.equal(await text(), was, 'the picture stays'); await shot('newer');
      await go('2-nl-42b'); await page.keyboard.press('Escape'); await settled();
      const base = page.url().split(/[?#]/)[0]!, tab = await page.browser().newPage(); await tab.goto(`${base}2-quasar/`); await tab.waitForFunction(() => !location.pathname.includes('quasar') && document.getElementById('name')?.textContent === 'Quasar', { timeout: 15_000 }); await tab.close();
    });
    await check('ID card draws and saves', async () => {
      await click('#open-card'); await page.waitForSelector('.card .pic'); await shot('card'); assert.deepEqual(await page.$eval('.card .pic', (c) => { const g = (c as HTMLCanvasElement).getContext('2d')!; return [[0, 0], [1199, 0], [0, 629], [1199, 629], [600, 20]].map(([x, y]) => g.getImageData(x!, y!, 1, 1).data[3]); }), [0, 0, 0, 0, 255], 'see-through corners');
      const look = () => page.$eval('.card .pic', (c) => (c as HTMLCanvasElement).toDataURL()), was = await look(); await wait(600); assert.notEqual(await look(), was, 'the drawing turns');
      await click('#card-large'); await wait(200); assert.ok(await page.$eval('#big-card canvas', (e) => e.getBoundingClientRect().width > 900)); await shot('card-large');
      const part = () => page.$eval('#big-card canvas', (e) => { const d = (e as HTMLCanvasElement).getContext('2d')!.getImageData(32, 36, 448, 448).data; let n = 0; for (const v of d) n = (n * 31 + v) | 0; return n; });
      const before = await part(); await wait(900); assert.notEqual(await part(), before, 'the picture on the large card moves'); await page.keyboard.press('Escape'); await wait(200); assert.ok(!await page.$('#big-card')); assert.ok(await page.$('.card .pic'), 'the panel stays');
      await click('#card-save'); await saved(1); const [n, size] = (await names())[0]!; assert.match(n, /-card\.png$/); assert.ok(size > 5000);
    });
    await check('photo mode saves sprite sheets', async () => {
      await click('#open-photo'); await settled(); await click('#photo-formats button:nth-child(4)'); await shot('photo-sprites'); await click('#photo-save'); await saved(2); await settled(); await click('#photo-done'); await settled();
    });
    await check('a looping video saves', async () => {
      await page.evaluate(() => { location.hash = ''; });
      await tool('maths', 2); await type('#yaml', 'canvas: { width: 320, height: 320 }\nanimation: { camera: orbit, cameraSpeed: 1, seconds: 2 }\n'); await settled();
      await click('#open-photo'); await settled(); await click('#photo-formats button:nth-child(3)'); await click('#photo-save'); await saved(3);
      const v = await page.evaluate(async () => { const b = (window as any).saved[2], head = new Uint8Array(await b.blob.slice(4, 8).arrayBuffer()); return [b.name, b.blob.size, String.fromCharCode(...head)] as [string, number, string]; });
      assert.match(v[0], /\.mp4$/); assert.ok(v[1] > 2000); assert.equal(v[2], 'ftyp');
      const file = await page.evaluate(async () => { const u = new Uint8Array(await (window as any).saved[2].blob.arrayBuffer()); let b = ''; for (const x of u) b += String.fromCharCode(x); return btoa(b); }); writeFileSync(`${shots}/loop.mp4`, Buffer.from(file, 'base64'));
      await click('#photo-done'); await settled();
    });
  },
  async moving(page, check, { settled, wait, saved, click, shot, thing, yaml }) {
    const names = () => page.evaluate(() => (window as any).saved.map((f: any) => [f.name, f.blob.size]) as [string, number][]);
    await check('the picture plays from the start', async () => {
      const at = () => page.$eval('#time', (e) => (e as HTMLInputElement).valueAsNumber);
      await page.goto(`${url}?console`); await page.waitForFunction(() => (document.querySelector('#time') as HTMLInputElement | null)?.valueAsNumber! > 0.02, { timeout: 15_000 });
      const a = await at(); await wait(400); assert.notEqual(await at(), a); await click('#play'); await settled(); const b = await at(); await wait(300); assert.equal(await at(), b, 'and stops when asked');
      await page.goto(`${url}?still&console`); await settled(); assert.equal(await at(), 0);
    });
    await check('the camera moves while playing, and the recipe does not', async () => {
      const before = await yaml(), grab = () => page.$eval('#canvas', (c) => (c as HTMLCanvasElement).toDataURL());
      const a = await grab(); await click('#play'); await wait(500); const b = await grab(); await click('#play');
      assert.notEqual(a, b); assert.equal(await yaml(), before);
    });
    await check('screensaver starts and Escape ends it', async () => {
      await thing('animation', 2); await click('#saver'); await wait(500);
      assert.ok(await page.evaluate(() => document.body.classList.contains('saver')));
      await page.keyboard.press('Escape'); await wait(300); await settled();
      assert.ok(!(await page.evaluate(() => document.body.classList.contains('saver'))));
    });
    await check('the ID card saves as a moving GIF', async () => {
      const n = (await names()).length, t = Date.now(); await click('#open-card'); await page.waitForSelector('.card .pic'); await click('#card-gif'); await saved(n + 1);
      const [name, size] = (await names()).at(-1)!; assert.match(name, /-card\.gif$/); assert.ok(await page.evaluate(async () => { const b = await createImageBitmap((window as any).saved.at(-1).blob), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d')!; g.drawImage(b, 0, 0); return g.getImageData(0, 0, 1, 1).data[3] === 0 && g.getImageData(300, 10, 1, 1).data[3] === 255; }), 'see-through corners'); console.log(`   card GIF ${(size / 1e6).toFixed(1)} MB in ${((Date.now() - t) / 1000).toFixed(1)} s`);
    });
    await check('the sign hides the panels, and the player remembers what was asked', async () => {
      const hidden = () => page.$eval('#player', (e) => (e as HTMLElement).hidden), kept = (k: string) => page.evaluate((q) => localStorage.getItem(q), k);
      assert.ok(!(await hidden()), 'out from the start'); assert.equal(await page.$eval('#player .kinds [aria-pressed=true]', (e) => e.textContent), 'Arcade'); await click('#player .kinds button:nth-child(4)'); await wait(400); await shot('player');
      assert.equal(await kept('music-style'), 'beats'); assert.notEqual(await kept('music'), 'off');
      const scene = () => page.$eval('#info input', (e) => (e as HTMLInputElement).value), song = () => page.$eval('#player .amber', (e) => e.textContent), was = [await scene(), await song()];
      await click('#music-next'); await wait(400); assert.equal(await scene(), was[0], 'the picture stays'); assert.notEqual(await song(), was[1], 'another song');
      const quiet = () => page.evaluate(async () => { const m = await import('/src/music.ts' as string); return (m.levels(10) as number[]).every((v) => v === 0); });
      await page.waitForFunction(async () => ((await import('/src/music.ts' as string)).levels(10) as number[]).some((v) => v > 0), { timeout: 8000 });
      await click('#music-play'); assert.ok(await quiet(), 'a pause is at once'); await click('#music-play');
      await click('#sound'); assert.ok(await quiet(), 'and so is the switch for all sound'); assert.equal(await kept('sound'), 'off'); assert.notEqual(await kept('music'), 'off'); await click('#sound'); assert.equal(await kept('sound'), 'on');
      const taps = await page.evaluate(async () => { const m = await import('/src/music.ts' as string); const s = AudioContext.prototype.suspend; let at = 0; AudioContext.prototype.suspend = function () { at = performance.now(); return s.call(this); }; const t0 = performance.now(); m.playMusic(false); await new Promise((ok) => setTimeout(ok, 300)); AudioContext.prototype.suspend = s; m.playMusic(true); return at - t0; });
      assert.ok(taps > 0 && taps < 150, `silent after ${taps} ms`);
      await click('#music'); await wait(350); assert.ok(await hidden()); assert.equal(await kept('music'), 'off');
      await click('#hide'); await settled(); assert.ok(await page.$eval('#sign', (e) => (e as HTMLElement).inert));
      await page.keyboard.press('p'); await settled(); assert.ok(!(await page.$eval('#sign', (e) => (e as HTMLElement).inert)));
    });
    await check('quick changes switch the song once', async () => {
      const notes = await page.evaluate(`(async () => {
        const m = await import('/src/music.ts?alone'), rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), make = BaseAudioContext.prototype.createOscillator, all = [];
        BaseAudioContext.prototype.createOscillator = function () { const o = make.call(this); all.push(o); return o; };
        const during = async (f) => { all.length = 0; await f(); await rest(1100); return all.length; };
        m.playMusic(true); await rest(300);
        const one = await during(async () => m.tune(500)), many = await during(async () => { for (let i = 0; i < 15; i++) { m.tune(501 + i); await rest(60); } }), next = await during(async () => { for (let i = 0; i < 10; i++) { m.nextSong(); await rest(60); } });
        m.playMusic(false); BaseAudioContext.prototype.createOscillator = make; return [one, many, next];
      })()`) as number[];
      const [one, many, next] = notes as [number, number, number]; assert.ok(one > 10, `${notes}`); assert.ok(many < one * 2.5 && next < one * 2.5, `notes written for one change, 15 and 10: ${notes}`);
    });
    await check('every kind of music can be heard, and none is too loud', async () => {
      const all = await page.evaluate(`(async () => { const { record } = await import('/src/music.ts'), { STYLES } = await import('/src/score.ts'); return Promise.all(STYLES.map(async ([k]) => { const d = (await record(42, k, 24)).getChannelData(0); let top = 0, sum = 0; for (const v of d) { top = Math.max(top, Math.abs(v)); sum += v * v; } return [k, top, Math.sqrt(sum / d.length)]; })); })()`) as [string, number, number][];
      for (const [k, top, mean] of all) { assert.ok(top < 0.95, `${k} peaks at ${top}`); assert.ok(mean > 0.02 && mean < 0.25, `${k} is at ${mean}`); }
    });
    await check('maximize leaves only the picture, which still moves', async () => {
      await page.focus('#viewport'); await page.keyboard.press('Escape'); await settled(); await click('#hide'); await settled();
      const yaw = () => page.evaluate(() => (document.getElementById('canvas') as HTMLCanvasElement).toDataURL()), was = await yaw();
      await page.mouse.move(600, 400); await page.mouse.down({ button: 'middle' }); await page.mouse.move(700, 420, { steps: 4 }); await page.mouse.up({ button: 'middle' }); await settled();
      assert.notEqual(await yaw(), was, 'a drag turns the view'); await page.mouse.click(300, 600); await settled();
      assert.equal(await page.$eval('#deck', (e) => getComputedStyle(e).visibility), 'hidden', 'a click leaves it on'); await shot('maximize');
      await click('#restore'); await settled(); assert.equal(await page.$eval('#deck', (e) => getComputedStyle(e).visibility), 'visible'); assert.ok(await page.$eval('#restore', (e) => (e as HTMLElement).hidden));
    });
    await check('small windows show every key, nothing overlaps, and the tablet fits', async () => {
      for (const [width, height] of [[1130, 650], [1000, 700], [768, 1024], [390, 844], [320, 568], [844, 390]] as const) {
        await page.setViewport({ width, height }); await settled(); await wait(350); await shot(`keys-${width}`);
        const bad = () => page.evaluate(() => {
          const all = [...document.querySelectorAll<HTMLElement>('#deck button, #deck select, #timeline')].filter((e) => !e.closest('#scales') && e.getClientRects().length), box = all.map((e) => e.getBoundingClientRect()), out: string[] = [];
          box.forEach((a, i) => { if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) out.push(`${all[i]!.id} sticks out`); box.forEach((b, j) => { if (j > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 10) out.push(`${all[i]!.id} covers ${all[j]!.id}`); }); });
          const names = [...document.querySelectorAll('#scales .t')].map((e) => e.getBoundingClientRect()).filter((b) => b.width); names.forEach((a, i) => names.forEach((b, j) => { if (j > i && a.top === b.top && a.left < b.right + 3 && b.left < a.right + 3) out.push(`scale names ${i} and ${j}`); }));
          return out;
        });
        assert.deepEqual(await bad(), [], `${width}`); assert.equal(await page.$$eval('#keypad button', (l) => l.filter((e) => e.getClientRects().length).length), width < 1000 ? 7 : 6);
        await thing('body'); await shot(`tablet-${width}`); assert.deepEqual(await bad(), [], `${width}, with the tablet`);
        const m = await page.evaluate(() => { const a = document.getElementById('main')!.getBoundingClientRect(), k = document.getElementById('info')!.getBoundingClientRect(); return [a.left >= 0 && a.right <= innerWidth && a.top >= 0, Math.abs(k.top - a.bottom - (innerHeight < 700 ? 0 : 51)) <= 3]; }); assert.deepEqual(m, [true, true], `${width}: in the window, and on its lift, or on the console where the window is low`);
        await click('#panel-shut'); await settled();
      }
    });
    await check('on a phone the console folds, and nothing sticks out', async () => {
      await page.setViewport({ width: 390, height: 844 }); await page.keyboard.press('Escape'); await settled();
      const tall = await page.$eval('#deck', (e) => (e as HTMLElement).offsetHeight); assert.ok(tall < 500, `${tall}`); await shot('phone');
      await thing('body'); await shot('phone-open');
      const r = await page.evaluate(() => ({ deck: innerHeight - document.getElementById('info')!.getBoundingClientRect().top, wide: document.documentElement.scrollWidth, main: document.getElementById('main')!.getBoundingClientRect().toJSON() }));
      assert.ok(r.deck < 120, `${r.deck}`); assert.ok(r.wide <= 390); assert.ok(r.main.left >= 0 && r.main.right <= 390);
    });
  },
};

const failed: string[] = [];
const t0 = Date.now();
await Promise.all(Object.entries(GROUPS).filter(([g]) => g.includes(filter)).map(async ([group, run]) => {
  const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true, args: process.env.BROWSER_ARGS?.split(' ') ?? [], defaultViewport: { width: 1400, height: 860 } });
  const crashes: unknown[] = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => crashes.push(e));
    await page.evaluateOnNewDocument(() => {
      const w = window as any; w.saved = []; w.sounds = 0;
      const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { w.sounds++; return start.apply(this, a); };
      URL.createObjectURL = (b: Blob) => { w.last = b; return 'blob:x'; };
      HTMLAnchorElement.prototype.click = function () { w.saved.push({ name: this.download, blob: w.last }); };
    });
    await page.goto(`${url}?still&console`);
    const h = helpers(page);
    await h.settled();
    await run(page, async (name, fn) => {
      try { await fn(); console.log('ok  ', group, '·', name); } catch (e) { failed.push(`${group}: ${name}`); console.log('FAIL', group, '·', name, '\n    ', String((e as Error).message).slice(0, 400)); await h.shot(`fail-${group}-${failed.length}`); }
    }, h);
    assert.deepEqual(crashes, []);
  } catch (e) { failed.push(group); console.log('FAIL', group, e, crashes); } finally { await browser.close(); }
}));
await server.close();
console.log(`${failed.length ? `${failed.length} failed` : 'all passed'} in ${Math.round((Date.now() - t0) / 1000)} s, screenshots in ${shots}`);
process.exitCode = failed.length ? 1 : 0;
