# Dependencies

As of version 1.1.0. Three small libraries reach visitors. Everything else only runs on a developer's machine or on GitHub.

## In the app (sent to every visitor)

| Name | Version | License | Used by | What for |
| --- | --- | --- | --- | --- |
| [yaml](https://eemeli.org/yaml/) | 2.9.1 | ISC | `recipe.ts`, `presets.ts`, types in `random.ts` and `colors.ts` | Reads and edits recipes without losing comments |
| [gifenc](https://github.com/mattdesl/gifenc) | 1.0.3 | MIT | `export.ts` | GIF files |
| [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) | 5.2.2 | MIT | `video.ts` | Puts encoded frames in an MP4 file. Its author has replaced it with Mediabunny |
| Jersey 10 | font | OFL 1.1 | `public/fonts` | Titles |
| Dock Seven | font | this project | `public/fonts`, drawn by `scripts/font.py` | Labels |

The renderer, interface, metal, glow, sounds, music, camera moves and sprite sheets use no library.

## Browser features

Nothing to install, but an old browser may lack some.

| Feature | Used by | Without it |
| --- | --- | --- |
| WebGL 2 | `renderer.ts` | A still picture and a message |
| Web Audio | `sound.ts`, `music.ts` | No sound |
| WebCodecs | `video.ts` | No video; PNG and GIF still work |
| Clipboard | Share, Export | The link goes in the address bar; cards can be saved |
| Fullscreen | Screensaver | Fills the window instead |

## Build and types

| Name | Version | License | Used by | What for |
| --- | --- | --- | --- | --- |
| [Vite](https://vite.dev) | 8.4.6 | MIT | `npm run dev`, `npm run build`, and every script that opens the app | Development server and bundling |
| [TypeScript](https://www.typescriptlang.org) | 7.1.2 | Apache 2.0 | `npm run typecheck`, `npm run build` | Type checks |
| @types/node | 26.6.12 | MIT | scripts and tests | Types for Node |
| Node.js | 22.18 or newer | MIT | everything | Runs the tools, and TypeScript files directly |

Vite brings Rolldown (MIT), PostCSS (MIT) and Lightning CSS (MPL 2.0). None of them end up in the site.

## Tests and pictures

| Name | Version | License | Used by | What for |
| --- | --- | --- | --- | --- |
| Node's test runner | with Node | MIT | `npm test` | Unit tests |
| [puppeteer-core](https://pptr.dev) | 26.3.0 | Apache 2.0 | `npm run e2e`, `thumbs`, `preview-image`, `readme-gifs`, `bench` | Drives a browser |
| Firefox, or another through `BROWSER_PATH` | yours | MPL 2.0 | the same scripts | Not downloaded: it uses the one you have |
| Python 3 and fonttools | yours | PSF, MIT | `scripts/font.py` | Only to change the letters of Dock Seven |

## Hosting

| Name | Version | Used by | What for |
| --- | --- | --- | --- |
| GitHub Pages | | the live site | Hosting |
| actions/checkout | 7 | deploy workflow | Gets the code |
| actions/setup-node | 7 | deploy workflow | Installs Node |
| actions/configure-pages | 6 | deploy workflow | Pages settings |
| actions/upload-pages-artifact | 5 | deploy workflow | Uploads the site |
| actions/deploy-pages | 5 | deploy workflow | Publishes it |
| node:24-alpine | 24 | `Dockerfile` | Builds the site, optional |
| caddy | 2 | `Dockerfile` | Serves it, optional |
