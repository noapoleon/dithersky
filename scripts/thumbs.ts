// Renders presets to public/thumbs, using an installed browser.
// Usage: npm run thumbs [-- filter]   (BROWSER_PATH=/path/to/browser to override)
// Set OUT and SIZE to write somewhere else, or at another size.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { encodeShare } from '../src/recipe.ts';

const executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox';
const out = process.env.OUT ?? 'public/thumbs', size = Number(process.env.SIZE ?? 256), filter = process.argv[2] ?? '';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls!.local[0]!;
const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  for (const f of readdirSync('src/presets').filter((f) => f.endsWith('.yaml')).sort().filter((x) => x.includes(filter))) {
    await page.goto('about:blank');
    await page.goto(`${url}?still#r=${await encodeShare(readFileSync(`src/presets/${f}`, 'utf8'))}`);
    await page.waitForSelector('#canvas[data-ready]', { timeout: 15_000 });
    const png = await page.evaluate(async (n) => {
      // Save the picture through the interface, and catch the file
      const file = new Promise<Blob>((ok) => { URL.createObjectURL = (b) => { ok(b as Blob); return 'blob:x'; }; });
      HTMLAnchorElement.prototype.click = () => {};
      const toast = document.getElementById('toast')!, error = toast.hidden ? '' : toast.textContent;
      document.getElementById('photo-save')!.click();
      const src = await createImageBitmap(await file), c = document.createElement('canvas');
      c.width = c.height = n;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, n, n);
      return { data: c.toDataURL('image/png').split(',')[1]!, error };
    }, size);
    writeFileSync(`${out}/${f.replace('.yaml', '.png')}`, Buffer.from(png.data, 'base64'));
    console.log(f, png.error);
  }
} finally {
  await browser.close();
  await server.close();
}
