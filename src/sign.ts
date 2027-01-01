// The small sign that comes out of the hull on rods, at the top right: GitHub, hiding the panels and music. The music player is bolted under it.
import { choice, group, h, key } from './dom.ts';
import { icon, skin } from './metal.ts';
import { levels, musicOn, musicSeed, musicStyle, musicVolume, musicWanted, nextSong, playMusic, setMusicStyle, setMusicVolume, silence, tuneName, wantMusic } from './music.ts';
import { STYLES } from './score.ts';
import { setSound, soundOn } from './sound.ts';
import { track } from './controls-ui.ts';

export const REPO = 'https://github.com/noapoleon/dithersky';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const big = (name: string, tip: string, id: string, click: () => void, pressed?: boolean): HTMLButtonElement => { const b = key('', click, { id, tip, skin: 'flat', class: 'signkey', pressed }); b.append(icon(name, true)); return b; };
/** What a sign stands on. */
export const rods = (): HTMLElement => h('div', { class: 'rods', 'aria-hidden': 'true' }, h('i'), h('i'));

/** How long a sign takes to go up or come down. The same as in style.css. */
const LIFT_MS = still.matches ? 0 : 220;
/** Draws a board out of the edge above it, or back in. What is not out yet is cut off there, so nothing slides past the sign it hangs from. `done` runs at the end, unless it turned around on the way. */
function hang(el: HTMLElement, down: boolean, done?: () => void, edge?: number): void {
  for (const a of el.getAnimations()) a.cancel();
  if (still.matches || !el.offsetHeight) { done?.(); return; }
  const box = el.getBoundingClientRect(), line = edge ?? box.top, far = Math.ceil(box.bottom - line);
  const at = (up: number): Keyframe => ({ transform: `translateY(-${up}px)`, clipPath: `inset(${up + line - box.top}px -30px -30px)` }), a = el.animate(down ? [at(far), at(0)] : [at(0), at(far)], { duration: LIFT_MS, easing: down ? 'ease-out' : 'ease-in', fill: 'forwards' });
  el.classList.add('moving');
  a.oncancel = () => el.classList.remove('moving');
  a.onfinish = () => { done?.(); a.cancel(); };
}

export class Sign {
  private el: HTMLElement;
  private unit: HTMLElement;
  private name = h('span', { class: 'amber' });
  private bars = h('canvas', { width: 40, height: 10, 'aria-hidden': 'true' });
  private play: HTMLButtonElement;
  private sound: HTMLButtonElement;
  private toggle: HTMLButtonElement;
  private menu: HTMLButtonElement;
  private last = 0;

  constructor(root: HTMLElement, o: { picture(): void }) {
    this.el = root;
    this.toggle = big('note', 'Music and sound', 'music', () => { const on = this.toggle.getAttribute('aria-pressed') !== 'true'; this.show(on); this.choose(on); }, false);
    this.play = key('', () => { if (!musicOn()) this.mute(false); this.choose(!musicOn()); }, { skin: 'flat', icon: 'play', id: 'music-play', tip: 'Play or pause the music' });
    this.sound = key('', () => this.mute(soundOn()), { skin: 'flat', icon: 'sound', id: 'sound', tip: 'All sound on or off: the music and the keys' });
    const volume = h('input', { type: 'range', class: 'rail', min: 0, max: 1, step: 0.01, value: musicVolume(), 'aria-label': 'Music volume', 'data-tip': 'Music volume', input: () => { setMusicVolume(volume.valueAsNumber); show(); } }), show = track(volume);
    const styles = choice('Kind of music', STYLES, (k) => { setMusicStyle(k); styles.show(k); this.mute(false); if (!musicOn()) this.choose(true); });
    styles.el.classList.remove('joined'); styles.el.classList.add('kinds'); styles.show(musicStyle());
    this.unit = h('div', { id: 'player', hidden: true }, rods(), skin(h('div', { class: 'plate' },
      h('div', { class: 'row' }, skin(h('div', { class: 'tune' }, this.name, this.bars), 'screen')),
      h('div', { class: 'row' }, group('set', this.play, key('', () => { nextSong(); this.refresh(); }, { skin: 'flat', icon: 'next', id: 'music-next', tip: 'Another song. The picture stays as it is' }), this.sound), volume), styles.el), 'sign'));
    // On small windows the keys hang below a single one
    this.menu = big('menu', 'More: GitHub, maximize, music and sound', 'more', () => this.open(!root.classList.contains('open')), false);
    root.append(h('div', { id: 'menu' }, rods(), skin(h('div', { class: 'plate' }, group('set', this.menu)), 'sign')), h('div', { id: 'links' }, rods(), skin(h('div', { class: 'plate' }, group('set', big('github', 'Dithersky on GitHub: the code, and a star if you like it', 'github', () => window.open(REPO, '_blank', 'noopener')),
      big('maximize', 'Maximize: only the picture, and you can still move around in it', 'hide', o.picture), this.toggle)), 'sign')), this.unit);
    this.refresh(); silence(!soundOn()); this.faces();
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
  private open(on: boolean): void {
    if (on === this.el.classList.contains('open')) return;
    const boards = [document.getElementById('links')!, this.unit], edge = document.getElementById('menu')!.getBoundingClientRect().bottom;
    this.menu.setAttribute('aria-pressed', String(on));
    if (on) { this.el.classList.add('open'); for (const b of boards) hang(b, true, undefined, edge); } else for (const b of boards) { hang(b, false, undefined, edge); this.el.classList.remove('open'); }
  }
  private show(on: boolean): void {
    this.toggle.setAttribute('aria-pressed', String(on));
    if (on) { this.unit.hidden = false; hang(this.unit, true); } else hang(this.unit, false, () => { this.unit.hidden = true; });
  }
  /** Someone asked for this, so it is kept for the next visit. */
  private choose(on: boolean): void { wantMusic(on); this.set(on); }
  private set(on: boolean): void {
    playMusic(on);
    this.play.firstElementChild!.replaceWith(icon(on ? 'pause' : 'play'));
    if (on) requestAnimationFrame((t) => this.meter(t)); else this.draw();
  }
  /** One switch for everything that can be heard. */
  mute(on: boolean): void { if (on === !soundOn()) return; setSound(!on); silence(on); this.faces(); }
  private faces(): void { this.sound.firstElementChild!.replaceWith(icon(soundOn() ? 'sound' : 'mute')); this.toggle.querySelector('.icon')!.replaceWith(icon(soundOn() ? 'note' : 'quiet', true)); }
  refresh(): void { const n = tuneName(musicSeed()); if (this.name.textContent !== n) this.name.textContent = n; }
  /** Lifts the sign out of the picture, or lets it down again. */
  away(on: boolean): void { if (on) this.open(false); this.el.classList.toggle('away', on); this.el.inert = on; }

  private meter(now: number): void {
    if (!musicOn()) { this.draw(); return; }
    if (now - this.last > (still.matches ? 1000 : 66)) { this.last = now; this.draw(); }
    requestAnimationFrame((t) => this.meter(t));
  }
  private draw(): void {
    const g = this.bars.getContext('2d')!, l = levels(10);
    g.clearRect(0, 0, 40, 10);
    l.forEach((v, i) => { for (let j = 0; j < 5; j++) { g.fillStyle = v * 5 > j ? (j > 3 ? '#ffd696' : '#ff8a2e') : '#4a2c17'; g.fillRect(i * 4, 8 - j * 2, 3, 1); } });
  }
}
