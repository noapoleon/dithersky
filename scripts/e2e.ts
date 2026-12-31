// Drives the real interface in an installed browser. Usage: npm run e2e [-- group]
// Every group gets its own browser, and they run side by side.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer, { type Page } from 'puppeteer-core';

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
  const thing = async (id: string) => { await click(`[data-thing=${id}]`); await page.waitForSelector(`#main[data-shown=${id}] .content`); await settled(); };
  const tool = async (id: string, n = 1) => { if (await page.$eval('#main', (e, id) => (e as HTMLElement).dataset.shown !== id || (e as HTMLElement).inert, id)) await click(`#open-${id}`); await page.waitForSelector(`#main[data-shown=${id}] .content`); await settled(); if (await page.$('.pages')) await click(`.pages button:nth-child(${n})`); };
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
  async controls(page, check, { wait, settled, thing, yaml, type, undo, shot, click }) {
    const cx = 580, cy = 430;
    await check('a first visit opens the presets', async () => { await page.waitForSelector('.presets'); await settled(); await shot('presets'); });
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
    await check('a rocker turns a layer off and brings its value back', async () => {
      await thing('nebula'); await click('#sw-nebula'); assert.match(await yaml(), /nebula: \{ density: 0,/);
      await thing('nebula'); await click('#sw-nebula'); assert.match(await yaml(), /nebula: \{ density: 0\.5,/);
    });
    await check('the light pad sets both angles', async () => {
      await thing('light');
      const b = (await (await page.$('.pad'))!.boundingBox())!;
      await page.mouse.click(b.x + b.width / 2, b.y + b.height * 0.25);
      const v = await page.evaluate(() => ['azimuth', 'elevation'].map((k) => Number((document.getElementById(`p-light-${k}`) as HTMLInputElement).value)));
      assert.ok(Math.abs(v[0]!) <= 2 && v[1]! > 45, String(v));
    });
    await check('no panel page is cut off at 1400 x 860, and every object opens', async () => {
      const over: string[] = [], cut = new Set<string>();
      for (const id of await page.$$eval('[data-thing]', (l) => l.map((e) => (e as HTMLElement).dataset.thing!))) {
        if (await page.$eval('#main', (e, id) => (e as HTMLElement).dataset.shown !== id, id)) await thing(id);
        const n = await page.$$eval('.pages button', (l) => l.length);
        for (let i = 1; i <= Math.max(1, n); i++) {
          if (n) await click(`.pages button:nth-child(${i})`);
          for (const t of await page.$$eval('.knob > label, .k, .t', (l) => l.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent!))) cut.add(t);
          if (await page.$eval('.content', (e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)) over.push(`${id} ${i}: ${await page.$eval('.content', (e) => `${e.scrollHeight - e.clientHeight} tall, ${e.scrollWidth - e.clientWidth} wide`)}`);
        }
      }
      assert.deepEqual([over, [...cut]], [[], []]);
    });
    await check('the view holds still while one panel replaces another, wide ones too', async () => {
      await thing('body'); await shot('panel');
      for (const next of ['[data-thing=light]', '#open-maths', '[data-thing=style]']) {
        const views = await page.evaluate(async (next) => {
          const c = document.getElementById('canvas') as HTMLCanvasElement, seen = new Set<string>(), t0 = performance.now();
          let away = false;
          (document.querySelector(next) as HTMLElement).click();
          while (performance.now() - t0 < 1500) { await new Promise(requestAnimationFrame); seen.add(c.toDataURL()); away ||= getComputedStyle(document.querySelector('#main .body')!).visibility === 'hidden'; }
          return { n: seen.size, away };
        }, next);
        assert.deepEqual(views, { n: 1, away: true }, next); await settled();
      }
    });
    await check('another panel is out in under half a second', async () => {
      const ms = await page.evaluate(async () => { const t0 = performance.now(), m = document.getElementById('main')!; (document.querySelector('[data-thing=light]') as HTMLElement).click(); for (let open = 0; open < 2;) { open = m.dataset.shown === 'light' && !m.querySelector<HTMLElement>('.body')!.style.clipPath ? open + 1 : 0; await new Promise(requestAnimationFrame); if (performance.now() - t0 > 3000) break; } return performance.now() - t0; });
      console.log('   swap', Math.round(ms), 'ms'); assert.ok(ms < 500, `${ms}`); await settled();
    });
    await check('the scale dial and its names change the scale', async () => {
      await type('.dial-range', '4'); assert.match(await yaml(), /scale: galaxy/); await click('#scales button:nth-child(2)'); assert.match(await yaml(), /scale: orbit/);
    });
    await check('every label and key sits on the 2 px grid', async () => {
      const off: string[] = [];
      for (const id of ['body', 'light', 'style']) {
        await thing(id);
        off.push(...await page.$$eval('#deck button[data-skin], #main button[data-skin], #main .rail, #main .knob > label, #deck .t, #deck .padkey span', (l) => l.filter((e) => { const b = e.getBoundingClientRect(), f = (v: number) => Math.abs(v / 2 - Math.round(v / 2)) > 0.02; return b.width && (f(b.left) || f(b.top)); }).map((e) => `${e.textContent}`)));
      }
      assert.deepEqual(off, []);
    });
    await check('keys and sliders click, and mute is remembered', async () => {
      const heard = async (f: () => Promise<unknown>) => { const n = await page.evaluate(() => (window as any).sounds as number); await f(); return await page.evaluate(() => (window as any).sounds as number) - n; };
      await thing('body'); await thing('style');
      assert.equal(await heard(() => click('.pages button:nth-child(2)')), 2, 'down and up'); await settled(); await click('.pages button:nth-child(1)'); await settled();
      const r = (await (await page.$('#main .rail'))!.boundingBox())!;
      const drag = async () => { await page.mouse.move(r.x + 12, r.y + r.height / 2); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(r.x + 12 + ((r.width - 24) * i) / 20, r.y + r.height / 2); await wait(25); } await page.mouse.up(); };
      const n = await heard(drag); console.log('   slider', n, 'clicks'); assert.ok(n >= 12 && n <= 30, `${n} clicks along a slider`);
      await page.focus('#viewport'); await page.keyboard.press('m');
      assert.equal(await heard(async () => { await drag(); await click('.pages button:nth-child(2)'); }), 0, 'muted'); await settled(); assert.equal(await page.evaluate(() => localStorage.getItem('sound')), 'off');
      await click('#sound'); assert.equal(await page.evaluate(() => localStorage.getItem('sound')), 'on');
    });
    await check('keys in a row leave no gaps', async () => {
      const gaps = await page.$$eval('#keypad, .tools, .pages', (l) => l.flatMap((row) => { const k = [...row.children].map((e) => e.getBoundingClientRect()); return k.slice(1).flatMap((b, i) => (Math.abs(b.top - k[i]!.top) < 1 && b.left > k[i]!.right + 0.5 ? [`${row.id || row.className} ${b.left - k[i]!.right}`] : [])); }));
      assert.deepEqual(gaps, []);
    });
    await check('quick clicks leave the last panel out, and closing it stays closed', async () => {
      await page.evaluate(async () => { for (const id of ['light', 'moon', 'rings']) { (document.querySelector(`[data-thing=${id}]`) as HTMLElement)?.click(); await new Promise((r) => setTimeout(r, 120)); } });
      await settled(); assert.equal(await page.$eval('#main', (e) => (e as HTMLElement).dataset.shown), await page.$eval('[data-thing][aria-pressed=true]', (e) => (e as HTMLElement).dataset.thing));
      assert.equal(await page.$eval('#main', (e) => (e as HTMLElement).dataset.shown), 'rings');
      await click('#panel-shut'); await settled(); assert.equal(await page.$eval('#main', (e) => getComputedStyle(e).visibility), 'hidden');
      await thing('body');
    });
    await check('the timeline lights up to where you click', async () => {
      const b = (await (await page.$('#timeline'))!.boundingBox())!, lit = () => page.$eval('.lit', (e) => Number(/- (\d+)px/.exec((e as HTMLElement).style.clipPath)![1]));
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); assert.ok(Math.abs(await lit() - b.width / 2) <= 14, `${await lit()} of ${b.width}`); await shot('timeline');
      await page.mouse.click(b.x + 3, b.y + b.height / 2); assert.ok(await lit() <= 28);
    });
    await check('Escape sends the panel back, N brings it out, P hides everything', async () => {
      await page.focus('#viewport'); await page.keyboard.press('Escape'); await settled();
      const seen = () => page.$$eval('.panel', (l) => l.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.id).join());
      assert.equal(await seen(), 'deck');
      await page.keyboard.press('n'); await settled(); assert.equal(await seen(), 'main,deck');
      await page.keyboard.press('p'); await settled(); assert.equal(await seen(), ''); await shot('picture');
      await page.keyboard.press('p'); await settled(); assert.equal(await seen(), 'main,deck');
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
      for (let i = 1; i <= 7; i++) { await click(`#scales button:nth-child(${i})`); seen.add(await image()); assert.equal(await page.$eval('#toast', (e) => (e as HTMLElement).hidden), true); }
      assert.equal(seen.size, 7);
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
    await check('randomizers: everything, surprise me, chosen aspects, one page', async () => {
      await tool('random');
      const seed = () => page.$eval('#seed', (e) => (e as HTMLInputElement).value), error = () => page.$eval('#toast', (e) => (e as HTMLElement).hidden || !e.classList.contains('error'));
      for (let i = 0; i < 10; i++) { await click('#random-all'); await settled(); assert.ok(await error()); await shot(`random-${i}`); }
      await click('#random-surprise'); await settled(); const s = await seed(), before = await image();
      await click('#random-chosen'); assert.notEqual(await image(), before); assert.equal(await seed(), s, 'colours only');
      await click('#scales button:nth-child(2)'); await thing('light');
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
        await click('#scales button:nth-child(5)');
        await tool('share', 2); await type('#import', c); await click('#import-load'); await page.waitForFunction(() => /^Loaded/.test(document.getElementById('toast')!.textContent!) && !document.getElementById('toast')!.hidden);
        assert.equal((await yaml()).trim(), text.trim());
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
      await click('#photo-png'); await saved(n); await settled();
      return page.evaluate(async (n) => {
        const s = (window as any).saved[n - 1], bmp = await createImageBitmap(s.blob), live = document.getElementById('canvas') as HTMLCanvasElement, f = document.getElementById('frame')!.getBoundingClientRect();
        const read = (src: CanvasImageSource, x: number, y: number, w: number, h: number, cols: number, rows: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.drawImage(src, x, y, w, h, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, out: number[] = [], k = w / cols; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = (Math.floor((j + 0.5) * k) * w + Math.floor((i + 0.5) * k)) * 4; out.push(d[p]!, d[p + 1]!, d[p + 2]!); } return out; };
        const pixel = 6, cols = Math.floor(bmp.width / pixel), rows = Math.floor(bmp.height / pixel), cell = Math.round(f.width / Math.ceil(bmp.width / pixel));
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
      await page.keyboard.down('Control'); await page.keyboard.press('g'); await page.keyboard.up('Control'); await saved(2);
      const files = await page.evaluate(async () => Promise.all((window as any).saved.map(async (s: any) => {
        const u = new Uint8Array(await s.blob.arrayBuffer()); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return { name: s.name, data: btoa(b) };
      })));
      for (const f of files) { writeFileSync(`${shots}/${f.name}`, Buffer.from(f.data, 'base64')); console.log('  ', f.name, Math.round((f.data.length * 0.75) / 1024), 'KB'); }
    });
    await check('phone and small laptop layouts fit', async () => {
      for (const [w, h] of [[390, 800], [1280, 720], [1024, 768]] as const) {
        await page.setViewport({ width: w, height: h }); await settled(); await tool('presets'); await settled(); await shot(`size-${w}`);
        const out = await page.$$eval('.panel', (l) => l.filter((e) => getComputedStyle(e).visibility === 'visible').filter((e) => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1; }).map((e) => e.id));
        assert.deepEqual(out, [], `${w}`); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await click('#open-photo'); await settled(); await shot(`camera-${w}`);
        assert.ok(await page.evaluate(() => { const f = document.getElementById('frame')!.getBoundingClientRect(), d = document.getElementById('photo')!.getBoundingClientRect(); return f.top >= 0 && f.bottom <= d.top && f.left >= 0 && f.right <= innerWidth && d.left >= -1 && d.right <= innerWidth + 1; }), `camera ${w}`);
        await click('#photo-done'); await settled();
      }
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
    await page.goto(url);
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
