// The small sign that comes out of the hull on rods, at the top left: GitHub, photo mode, hiding the panels and music. The music player is bolted under it.
import { choice, group, h, key } from './dom.ts';
import { icon, skin } from './metal.ts';
import { levels, musicOn, musicStyle, musicVolume, musicWanted, playMusic, setMusicStyle, setMusicVolume, tuneName, wantMusic } from './music.ts';
import { STYLES } from './score.ts';
import { track } from './controls-ui.ts';

export const REPO = 'https://github.com/noapoleon/dithersky';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const big = (name: string, tip: string, id: string, click: () => void, pressed?: boolean): HTMLButtonElement => { const b = key('', click, { id, tip, skin: 'flat', class: 'signkey', pressed }); b.append(icon(name, true)); return b; };
/** What a sign stands on. */
export const rods = (): HTMLElement => h('div', { class: 'rods', 'aria-hidden': 'true' }, h('i'), h('i'));

export class Sign {
  private el: HTMLElement;
  private unit: HTMLElement;
  private name = h('span', { class: 'amber' });
  private bars = h('canvas', { width: 40, height: 10, 'aria-hidden': 'true' });
  private play: HTMLButtonElement;
  private toggle: HTMLButtonElement;
  private seed: () => number;
  private last = 0;

  constructor(root: HTMLElement, o: { camera(): void; picture(): void; newSeed(): void; seed(): number }) {
    this.el = root; this.seed = o.seed;
    this.toggle = big('note', 'Music, made from the seed', 'music', () => { const on = this.unit.hidden === true; this.show(on); this.choose(on); }, false);
    this.play = key('', () => this.choose(!musicOn()), { skin: 'flat', icon: 'play', id: 'music-play', tip: 'Play or pause the music' });
    const volume = h('input', { type: 'range', class: 'rail', min: 0, max: 1, step: 0.01, value: musicVolume(), 'aria-label': 'Music volume', 'data-tip': 'Music volume', input: () => { setMusicVolume(volume.valueAsNumber); show(); } }), show = track(volume);
    const styles = choice('Kind of music', STYLES, (k) => { setMusicStyle(k); styles.show(k); if (!musicOn()) this.choose(true); });
    styles.el.classList.remove('joined'); styles.el.classList.add('kinds'); styles.show(musicStyle());
    this.unit = h('div', { id: 'player', hidden: true }, rods(), skin(h('div', { class: 'plate' },
      h('div', { class: 'row' }, skin(h('div', { class: 'tune' }, this.name, this.bars), 'screen')),
      h('div', { class: 'row' }, group('set', this.play, key('', () => o.newSeed(), { skin: 'flat', icon: 'next', id: 'music-next', tip: 'New seed: another place, and its music' })), volume), styles.el), 'sign'));
    root.append(rods(), skin(h('div', { class: 'plate' }, group('set', big('github', 'Dithersky on GitHub: the code, and a star if you like it', 'github', () => window.open(REPO, '_blank', 'noopener')),
      big('camera', 'Photo mode: frame the picture and save it', 'camera', o.camera), big('eye', 'Hide every panel. Click the picture to bring them back', 'hide', o.picture), this.toggle)), 'sign'), this.unit);
    this.refresh();
    // The player is out and ready from the start where there is room for it. Browsers keep it silent until the first click or key
    if (musicWanted() && innerWidth >= 1000 && innerHeight >= 640) {
      this.show(true);
      const first = (e: Event): void => {
        for (const k of ['click', 'keydown']) removeEventListener(k, first, true);
        if (!(e.target as Element).closest?.('#player, #music') && !this.unit.hidden) this.set(true);
      };
      for (const k of ['click', 'keydown']) addEventListener(k, first, true);
    }
  }
  private show(on: boolean): void { this.unit.hidden = !on; this.toggle.setAttribute('aria-pressed', String(on)); }
  /** Someone asked for this, so it is kept for the next visit. */
  private choose(on: boolean): void { wantMusic(on); this.set(on); }
  private set(on: boolean): void {
    playMusic(on);
    this.play.firstElementChild!.replaceWith(icon(on ? 'pause' : 'play'));
    if (on) requestAnimationFrame((t) => this.meter(t)); else this.draw();
  }
  refresh(): void { const n = tuneName(this.seed()); if (this.name.textContent !== n) this.name.textContent = n; }
  /** Lifts the sign out of the picture, or lets it down again. */
  away(on: boolean): void { this.el.classList.toggle('away', on); this.el.inert = on; }

  private meter(now: number): void {
    if (!musicOn()) { this.draw(); return; }
    if (now - this.last > (still.matches ? 1000 : 66)) { this.last = now; this.draw(); }
    requestAnimationFrame((t) => this.meter(t));
  }
  private draw(): void {
    const g = this.bars.getContext('2d')!, l = levels(10);
    g.clearRect(0, 0, 40, 10);
    l.forEach((v, i) => { for (let j = 0; j < 5; j++) { g.fillStyle = v * 5 > j ? (j > 3 ? '#ffd696' : '#ff8a2e') : '#202329'; g.fillRect(i * 4, 8 - j * 2, 3, 1); } });
  }
}
