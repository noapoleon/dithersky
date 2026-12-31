// Milliseconds per frame, GPU included. Usage: npm run bench [-- filter]
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.BROWSER_PATH ?? '/usr/bin/firefox', filter = process.argv[2] ?? '';
const server = await createServer({ logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await puppeteer.launch({ browser: executablePath.includes('firefox') ? 'firefox' : 'chrome', executablePath, headless: true, args: process.env.BROWSER_ARGS?.split(' ') ?? [] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(`${server.resolvedUrls!.local[0]!}README.md`);
  const presets = readdirSync('src/presets').sort().filter((f) => f.includes(filter)).map((f) => [f, readFileSync(`src/presets/${f}`, 'utf8')]);
  const out = await page.evaluate(async (list) => {
    const load = (p: string): Promise<any> => import(/* @vite-ignore */ p);
    const { screenView } = await load('/src/view.ts'), { Renderer } = await load('/src/renderer.ts'), { parseRecipe } = await load('/src/recipe.ts');
    const rd = new Renderer(document.createElement('canvas')), gl = rd.gl as WebGL2RenderingContext, px = new Uint8Array(4);
    const sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const rows: any[] = [];
    for (const [name, text] of list) {
      const { recipe } = parseRecipe(text), cam = recipe.values.camera, g = recipe.values.ground, box = { x: 0, y: 0, w: 1400, h: 860 };
      const view = screenView(recipe, { w: 1400, h: 860, dpr: 1 }, box); // the whole screen, as in the app
      const time = (n: number, f: (i: number) => void) => {
        f(0); sync();
        const t0 = performance.now(); let js = 0;
        for (let i = 1; i <= n; i++) { const a = performance.now(); f(i); js += performance.now() - a; sync(); }
        return [(performance.now() - t0) / n, js / n];
      };
      const [play, js] = time(20, (i) => rd.render(recipe, { time: i / 40, view }));
      const [orbit] = time(20, (i) => { cam.yaw = i; g.heading = i; rd.render(recipe, { time: 0, view }); });
      const [seed] = time(4, (i) => { recipe.seed = i; rd.render(recipe, { time: 0, view }); });
      const [settle] = recipe.values.style.pixel === 1 ? time(4, (i) => { cam.yaw = i; rd.render(recipe, { time: 0, aa: 2, view }); }) : [0];
      rows.push({ preset: name.replace('.yaml', ''), play, orbit, 'new seed': seed, 'final (2x AA)': settle, 'of which JS': js });
    }
    return { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), rows };
  }, presets);
  console.log(out.gpu);
  console.table(Object.fromEntries(out.rows.map(({ preset, ...r }: any) => [preset, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number((v as number).toFixed(2))]))])));
} finally {
  await browser.close();
  await server.close();
}
