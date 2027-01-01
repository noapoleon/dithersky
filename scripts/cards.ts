// Draws the ID card of every preset to public/cards. Sites show it next to a link to that preset, see scripts/pages.ts.
// Usage: npm run cards [-- filter]   (BROWSER_PATH=/path/to/browser to override)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { linkName } from '../src/link.ts';
import { encodeShare } from '../src/recipe.ts';
import { bases } from './links.ts';
import { cardFile } from './pages.ts';

const executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox', todo = bases().filter((b) => linkName(b.id).includes(process.argv[2] ?? ''));
mkdirSync('public/cards', { recursive: true });
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true, defaultViewport: { width: 1400, height: 860 } });
try {
  await Promise.all([0, 1, 2].map(async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e));
    for (let b = todo.shift(); b; b = todo.shift()) {
      await page.goto('about:blank');
      await page.goto(`${server.resolvedUrls!.local[0]}?still#r=${await encodeShare(b.text)}`);
      await page.waitForSelector('#canvas[data-ready]', { timeout: 30_000 });
      await page.evaluate(() => document.getElementById('open-card')!.click());
      await page.waitForSelector('.card .pic');
      const png = await page.$eval('.card .pic', (c) => (c as HTMLCanvasElement).toDataURL('image/png').split(',')[1]!);
      writeFileSync(`public/${cardFile(b)}`, Buffer.from(png, 'base64'));
      console.log(cardFile(b));
    }
  }));
} finally {
  await browser.close();
  await server.close();
}
