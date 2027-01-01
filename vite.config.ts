import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { presetPages } from './scripts/pages.ts';

// Relative base, so the build works at any path (GitHub Pages, a subfolder, your own host).
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
export default defineConfig({ base: './', plugins: [presetPages()], define: { __VERSION__: JSON.stringify(version) } });
