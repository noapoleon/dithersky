// Renders the looping GIFs at the top of the README, through the app itself.
// Usage: npm run readme-gifs [-- filter]
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { docText, encodeShare, parseRecipe, setInDoc } from '../src/recipe.ts';

const SIZE = 512, FILES: Record<string, { from: string; animation: Record<string, number | string> }> = {
  'nl-42b': { from: '01-nl-42b', animation: { spin: 1, clouds: 1, orbit: 1, duration: 10, fps: 12 } },
  'barred-spiral': { from: '14-barred-pixel', animation: { spin: 1, duration: 10, fps: 12 } },
  quasar: { from: '17-quasar', animation: { spin: 1, duration: 8, fps: 12 } },
  'cobalt-crescent': { from: '22-cobalt-crescent', animation: { spin: 1, clouds: 1, orbit: 1, satellites: 1, duration: 10, fps: 12 } },
};
const executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox', filter = process.argv[2] ?? '';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true });
try {
  for (const [name, { from, animation }] of Object.entries(FILES).filter(([n]) => n.includes(filter))) {
    const { doc, recipe } = parseRecipe(readFileSync(`src/presets/${from}.yaml`, 'utf8'));
    const scale = SIZE / (recipe.values.canvas!.width as number);
    for (const k of ['width', 'height']) setInDoc(doc, ['canvas', k], SIZE);
    setInDoc(doc, ['style', 'pixel'], Math.max(1, Math.round((recipe.values.style!.pixel as number) * scale)));
    for (const [k, v] of Object.entries(animation)) setInDoc(doc, ['animation', k], v);
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}?still#r=${await encodeShare(docText(doc))}`);
    await page.waitForSelector('#canvas[data-ready]');
    const data = await page.evaluate(async () => {
      const file = new Promise<Blob>((ok) => { URL.createObjectURL = (b) => { ok(b as Blob); return 'blob:x'; }; });
      HTMLAnchorElement.prototype.click = () => {};
      document.getElementById('open-photo')!.click();
      [...document.querySelectorAll<HTMLElement>('#photo-formats button')].find((b) => b.textContent === 'GIF')!.click();
      document.getElementById('photo-save')!.click();
      const u = new Uint8Array(await (await file).arrayBuffer());
      let s = '';
      for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
      return btoa(s);
    });
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(`docs/${name}.gif`, bytes);
    console.log(name, (bytes.length / 1e6).toFixed(1), 'MB');
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
