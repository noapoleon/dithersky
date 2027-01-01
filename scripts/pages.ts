// A small page for every preset, such as /2-quasar/, made with the site. What follows the # in a link never reaches a server,
// so a page of its own is the only way to give a preset its own picture next to a link: its ID card, from public/cards.
// People go straight on to the app.
import type { Plugin } from 'vite';
import { SITE, linkName, type Base } from '../src/link.ts';
import { VERSION, parseRecipe } from '../src/recipe.ts';
import { bases } from './links.ts';

const safe = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const cardFile = (b: Base): string => `cards/${linkName(b.id)}.png`;
export function page(b: Base, version = VERSION): string {
  const { doc, recipe } = parseRecipe(b.text), to = `${version}-${linkName(b.id)}`, name = safe(recipe.name), about = safe(String(doc.get('about') ?? '') || 'A pixel art place, made in the browser.');
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} · Dithersky</title>
<meta name="description" content="${about}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Dithersky">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="https://${SITE}/${to}/">
<meta property="og:image" content="https://${SITE}/${cardFile(b)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="ID card of ${name}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#060607">
<style>body { background: #060607; color: #ffb66b; font: 18px sans-serif; padding: 24px } a { color: inherit }</style>
<script>location.replace('../#${to}')</script>
<a href="../#${to}">Open ${name} in Dithersky</a>
</html>
`;
}
/** Pages for every version that links have had since presets are in them by name. */
export const pages = (): [path: string, html: string][] => bases().flatMap((b) => Array.from({ length: VERSION - 1 }, (_, i): [string, string] => [`${i + 2}-${linkName(b.id)}`, page(b, i + 2)]));

export const presetPages = (): Plugin => ({
  name: 'preset-pages',
  generateBundle() { for (const [path, source] of pages()) this.emitFile({ type: 'asset', fileName: `${path}/index.html`, source }); },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = /^\/(\d+-[a-z0-9-]+)\/?(?:\?.*)?$/.exec(req.url ?? '')?.[1], html = path && pages().find(([p]) => p === path)?.[1];
      if (html) { res.setHeader('Content-Type', 'text/html'); res.end(html); } else next();
    });
  },
});
