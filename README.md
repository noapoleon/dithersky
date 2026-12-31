# Dithersky

Make planets, nebulae, stars, galaxies and black holes from maths and shaders, as pixel art or in smooth colour. It runs in the browser, with no server and no account.

![NL-42b](public/thumbs/01-nl-42b.png) ![Low orbit](public/thumbs/02-low-orbit.png) ![Pale blue](public/thumbs/03-pale-blue.png) ![Event horizon](public/thumbs/16-event-horizon.png)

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

The picture fills the screen, and one console sits below it. Press a key and its settings rise out of the console in a case. Press the same key again, or `Esc`, to send them back.

| Part | What it does |
| --- | --- |
| Info | Name, seed, hints, and the object that `G`, `R` and `S` act on. New seed, and hide everything |
| Scale | Slide from the ground up to galaxy clusters and black holes |
| Keypad | One key per object, then style, camera, canvas, motion and presets. A lamp shows whether a layer is on |
| Controls | Timeline, undo, random, maths, share, shortcuts, sounds, and saving |

**Random** rolls a whole new object, or only its shape, colours, light, camera, sky, moons or pixel style. **Maths** has the formulas and the whole recipe as YAML. **Share** copies a link, a short string or YAML, and imports any of them.

## Camera mode

Press `C`. Drag the corners and edges to crop, and drag inside the frame to move it. Choose a fixed ratio (1:1, 5:4, 4:3, 3:2, 16:9, 2:1, 21:9 or your own), turn it on its side, or pick an exact size. The saved PNG or GIF is what the frame shows.

## Formulas

A formula can be one line:

```glsl
0.3 + 0.7*ridged(warp(p*2, 0.3), 6)
```

or a full GLSL body that ends in `return`. Any knob is available as `section_name`, such as `body_seaLevel`. `t` runs from 0 to 1 over the loop, so `sin(TAU*t)` gives a seamless GIF. Rotations can be fractions: a GIF at 0.25 turns per loop runs for four loops, so it still closes. For a short GIF, set Motion to `swing`.

## Scales

Ground, orbit, system, nebula, galaxy, cluster and black hole are separate generators that share one recipe. Switch from orbit to ground and you land on the same planet. Ground view uses a deliberately tiny planet with tall mountains, so you see both the terrain and the curve of the horizon.

## Controls

These follow Blender. Press `?` in the app for the full list.

- Middle mouse (or drag) to orbit, `Shift` to pan, wheel to zoom
- `G` `R` `S` to move, rotate or scale the selected object, then `X` / `Y` or a number
- `C` camera mode, `P` hides every panel, `N` settings, `Tab` maths, `Space` play, `M` sounds on or off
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

**Share → Copy link** packs the whole recipe into the URL. To add a preset, drop a YAML file in `src/presets` and run `npm run thumbs`. It appears under More, unless you list it in `FEATURED` in `src/presets.ts`.

## Code

| File | Role |
| --- | --- |
| `src/schema.ts` | Every knob and function, declared once. UI, YAML and shader uniforms come from it |
| `src/recipe.ts` | YAML parsing, validation, share links |
| `src/shaders/common.glsl` | Noise library |
| `src/shaders/bake.glsl` | Runs the slow noise once and stores it in textures |
| `src/shaders/scene.glsl` | One generator per scale, reading those textures |
| `src/shaders/style.glsl` | Palette, dithering, tone |
| `src/view.ts` | What part of the scene is on screen, and what part is saved |
| `src/layout.ts` | Which knob sits on which panel |
| `src/metal.ts` | Draws the console, the case and every key. To restyle the keys, change `hard()` and `draws` |
| `src/cabin.ts`, `src/cable.ts` | Move the panels, the lift and its cables |
| `src/glow.ts`, `src/flicker.ts` | The glow around everything lit, and the jitter of the screens |
| `src/sound.ts` | Clicks for keys, sliders and switches. All made in code: tune them in `VOICES`, and the loudness in `VOLUME` |
| `src/photo.ts` | Camera mode |
| `src/controls.ts` | Blender-style viewport controls |

`npm test` runs the unit tests. `npm run e2e` drives the real interface; it needs Firefox, or set `BROWSER_PATH`. `npm run bench` prints milliseconds per frame for every preset.

A formula that uses `t` has to be recomputed on every frame, at a lower resolution. Leave `t` out when nothing needs to move.

Titles use Jersey 10, under the SIL Open Font License (`public/fonts/OFL.txt`). Labels use Dock Seven, drawn for this project so its dots match the interface: edit the letters in `scripts/font.py` and run it to rebuild the font (needs Python with fonttools).

## License

[PolyForm Noncommercial 1.0.0](LICENSE). You can use, change and share Dithersky for anything noncommercial. Selling it, or using it commercially, needs my permission.

The pictures and GIFs you make with it are yours. Use them for anything, including commercial work.

The libraries and fonts it includes keep their own licenses: see `public/licenses.txt`.
