// Draws public/preview.png, the picture that sites show next to a link to Dithersky.
// Usage: npm run preview-image
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { encodeShare } from '../src/recipe.ts';

const text = readFileSync('src/presets/22-cobalt-crescent.yaml', 'utf8'), executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true, defaultViewport: { width: 1200, height: 630 } });
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls!.local[0]}?still#r=${await encodeShare(text)}`);
  await page.waitForSelector('#canvas[data-ready]');
  await page.evaluate(() => document.getElementById('hide')!.click());
  await new Promise((ok) => setTimeout(ok, 1500));
  await page.addStyleTag({ content: '#toast, #sign { display: none !important } #title { position: fixed; left: 790px; top: 210px; z-index: 9; font: 112px/1 "Jersey 10"; color: #ffb66b; text-shadow: 0 0 6px rgba(255,122,30,.6), 0 0 36px rgba(255,122,30,.6); } #title small { display: block; font: 20px "Dock Seven"; color: #e6e6e7; text-shadow: none; }' });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'title'; d.innerHTML = 'Dithersky<small>Make your own pixel art worlds</small>'; document.body.append(d); });
  await new Promise((ok) => setTimeout(ok, 400));
  writeFileSync('public/preview.png', await page.screenshot());
} finally { await browser.close(); await server.close(); }
