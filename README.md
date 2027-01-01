<div align="center">

# Dithersky

**Pixel art planets, stars, galaxies and black holes, made from maths and shaders in your browser.**

<img src="docs/nl-42b.gif" width="24%" alt="NL-42b, a red planet with a red moon behind it"> <img src="docs/barred-spiral.gif" width="24%" alt="A violet barred spiral galaxy"> <img src="docs/quasar.gif" width="24%" alt="A teal and orange quasar with two jets"> <img src="docs/cobalt-crescent.gif" width="24%" alt="Cobalt crescent, a blue and gold planet">

### [Open Dithersky](https://dithersky.noalegrand.com)

No account, no install, no server. Free for anything noncommercial.

[Features](#features) · [Run it](#run-it) · [The console](#the-console) · [Recipes](#recipes) · [Code](#code) · [License](#license)

</div>

![The console, with the settings of a planet on the tablet next to the picture](docs/console.png)

## Features

| | |
| --- | --- |
| **13 kinds of place** | From the ground of a planet to comets, ring worlds, colliding galaxies, black holes and wormholes, all from one seed |
| **Real pixel art** | Your palette, pixel size and dithering, or smooth colour |
| **Moving camera** | Orbit, fly over the poles, drift, push in or fly by, always as a perfect loop |
| **Export** | PNG, GIF and MP4, wallpapers, sprite sheets and ID cards |
| **Planet of the day** | A new world every day, the same for everyone |
| **Music** | Six kinds, from calm to arcade, written by the app itself from the seed |
| **Formulas** | Replace the terrain, clouds and more with your own maths |
| **Links** | A whole world fits in a link |

## Run it

```sh
npm install
npm run dev
```

Or with Docker, which serves the finished site on <http://localhost:8080>:

```sh
docker compose up --build
```

Set `PORT` to use another port. Docker is optional: `npm run dev` never needs it.

`npm run build` writes a static site to `dist/`. It uses relative paths, so any host or subfolder works. For GitHub Pages, set **Settings → Pages → Source** to **GitHub Actions**, then push to `main`.

## The console

The picture fills the screen, and a console with two parts sits below it. The left part says what this place is, and has the keys that bring up the tablet. The right part holds what works right away. Press a key again, or `Esc`, to put the tablet away.

| Part | What it does |
| --- | --- |
| Place | Name, kind and seed |
| Keys | **Settings**, presets, random, ID card, share and help. Each opens its page on the tablet |
| Tablet | Settings starts with a button for each thing you can change, from the planet to the camera, with the maths at the end. Small lights show which layers are in the picture. Back and home lead to the menus again |
| Scale | Slide from the ground up to galaxy clusters and black holes |
| Controls | Timeline, undo, redo and photo mode |
| Sign | At the top right: GitHub, maximize, and the music player, with music made from the seed and one switch for all sound |

**Random** rolls a whole new object, or only its shape, colours, light, camera, sky, moons or pixel style. **Maths** has the formulas and the whole recipe as YAML. **Share** copies a link, a short string or YAML, and imports any of them. A link to a preset shows its ID card in chats and posts. A link to your own settings shows the general Dithersky picture, because the settings are in the part of the link that never leaves the browser.

**Presets → Daily** is the planet of the day: the date picks it, so everyone gets the same one. Its link looks like `#day=2026-12-31`.

In a small window the two parts share one frame. While the tablet is open, only the keys stay. On a phone, the key with three bars holds GitHub, maximize, music and sound. Pinch the picture to zoom.

## Moving camera

**Motion → Camera** moves the camera while the scene plays: orbit, over the poles, drift, push in or flyby. Every move ends where it began, so GIFs and videos loop. **Screensaver** plays full screen until you click or press `Esc`.

## Photo mode

Every picture is made here. Press the big **Photo mode** key, or `C`. Drag the corners and edges to crop, and drag inside the frame to move it. Choose a fixed ratio (1:1, 5:4, 4:3, 3:2, 16:9, 2:1, 21:9 or your own), switch between landscape and portrait, or pick an exact size. The saved PNG, GIF or video is what the frame shows.

Then choose what to save: a PNG, a looping GIF, a looping MP4, or a sprite sheet for games, with a clear background if you want one. Among the exact sizes are wallpapers for phones, desktops and ultrawide screens. **ID card**, in the keys, makes a card of the place, as a picture or a looping GIF.

## Formulas

A formula can be one line:

```glsl
0.3 + 0.7*ridged(warp(p*2, 0.3), 6)
```

or a full GLSL body that ends in `return`. Any knob is available as `section_name`, such as `body_seaLevel`. `t` runs from 0 to 1 over the loop, so `sin(TAU*t)` gives a seamless GIF. Rotations can be fractions: a GIF at 0.25 turns per loop runs for four loops, so it still closes. For a short GIF, set Motion to `swing`.

## Scales

Ground, ring world, orbit, comet, system, pulsar, nebula, remnant, galaxy, merger, cluster, wormhole and black hole are separate generators that share one recipe. The slider has names above and below its line, and each name has its own stop. Switch from orbit to ground and you land on the same planet. Ground view uses a deliberately tiny planet with tall mountains, so you see both the terrain and the curve of the horizon.

## Controls

These follow Blender. Press `?` in the app for the full list.

- Middle mouse (or drag) to orbit, `Shift` to pan, wheel to zoom
- `G` `R` `S` to move, rotate or scale the selected object, then `X` / `Y` or a number
- `C` photo mode, `P` maximize (only the picture), `N` settings, `Tab` maths, `Space` play, `M` sounds on or off
- `Ctrl+S` PNG, `Ctrl+G` GIF

## Recipes

A recipe only lists what differs from the defaults:

```yaml
name: My planet
seed: 42
scale: orbit
style: { mode: ramp, pixel: 6, palette: ["#0A0A0D", "#6E1027", "#E0284F", "#ECE8E1"] }
body: { seaLevel: 0.55 }
functions:
  height: fbm(p*2, 6)
```

**Share → Copy link** packs the whole recipe into the URL, with no server behind it. `#2-quasar` is a preset, `#2-quasar=…` a preset with changes, and `#2=…` anything else. The number is the version of the format, so later versions can still open old links, or say why they cannot. YAML copied or saved from the app has the same number.

To add a preset, drop a YAML file in `src/presets`, then run `npm run thumbs`, `npm run cards` and `npm run links`. Links refer to presets by name, so read the top of `src/link.ts` before you change an existing one. It appears under the key for its scale. The ones under Best are listed in `FEATURED` in `src/presets.ts`.

## Code

| File | Role |
| --- | --- |
| `src/schema.ts` | Every knob and function, declared once. UI, YAML and shader uniforms come from it |
| `src/recipe.ts` | YAML parsing and validation |
| `src/link.ts`, `src/link-table.ts` | Share links, and the numbers they use for each setting |
| `src/shaders/common.glsl` | Noise library |
| `src/shaders/bake.glsl` | Runs the slow noise once and stores it in textures |
| `src/shaders/scene.glsl` | One generator per scale, reading those textures |
| `src/shaders/style.glsl` | Palette, dithering, tone |
| `src/view.ts` | What part of the scene is on screen, and what part is saved |
| `src/layout.ts` | Which knob sits on which page |
| `src/metal.ts` | Draws the console, the tablet's frame, the icons and every key. The shapes come from `src/solid.ts`: to restyle the keys, change `keycap()` |
| `src/cabin.ts` | Moves the panels, and draws the tablet's frame where it is |
| `src/ui.ts`, `src/crt.ts` | The menus and pages on the tablet's screen, and the flat widgets on them |
| `src/glow.ts`, `src/flicker.ts` | The glow around everything lit, and the jitter of the screens |
| `src/sound.ts`, `src/thock.ts` | Heavy button sounds, generated from measurements of a real keyboard, with no recordings: tune them in `VOICES`, and the loudness in `VOLUME` |
| `src/score.ts`, `src/music.ts`, `src/sign.ts` | The composer, the player's sound, and the sign at the top right with its player |
| `src/motion.ts` | Camera moves |
| `scripts/pages.ts`, `scripts/cards.ts` | A page for every preset, so that a link to it shows its ID card, and the cards themselves |
| `src/daily.ts`, `src/facts.ts`, `src/card.ts` | Planet of the day, the facts about a place, and its ID card |
| `src/export.ts`, `src/video.ts`, `src/sheet.ts` | GIFs, videos and sprite sheets |
| `src/photo.ts` | Photo mode: framing, and saving in every format |
| `src/controls.ts` | Blender-style viewport controls |

`npm test` runs the unit tests. `npm run e2e` drives the real interface; it needs Firefox, or set `BROWSER_PATH`. `npm run readme-gifs` renders the GIFs above, and `npm run preview-image` redraws the picture that sites show next to a link. `npm run bench` prints milliseconds per frame for every preset.

A formula that uses `t` has to be recomputed on every frame, at a lower resolution. Leave `t` out when nothing needs to move.

Titles use Jersey 10, under the SIL Open Font License (`public/fonts/OFL.txt`). Labels use Dock Seven, drawn for this project so its dots match the interface: edit the letters in `scripts/font.py` and run it to rebuild the font (needs Python with fonttools).

## License

[PolyForm Noncommercial 1.0.0](LICENSE). You can use, change and share Dithersky for anything noncommercial. Selling it, or using it commercially, needs my permission.

The pictures and GIFs you make with it are yours. Use them for anything, including commercial work.

The libraries and fonts it includes keep their own licenses: see `public/licenses.txt`. [DEPENDENCIES.md](DEPENDENCIES.md) lists everything the project uses, and where.
