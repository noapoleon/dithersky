// Bloom: everything lit is drawn again as a soft glow, on the same pixel grid as the metal.
import { h } from './dom.ts';

const layers = new WeakMap<HTMLElement, { c: HTMLCanvasElement; sign: string }>(), asked = new Set<HTMLElement>();
const ART = 2; // the glow is as fine as the letters
const range = document.createRange();
let queued = false;

/** Redraws the glow over a panel on the next frame, if anything lit has changed. */
export function glow(...panels: HTMLElement[]): void {
  // The tablet's screen glows by itself, see `.crt` in style.css
  for (const p of panels) if (p.id !== 'main') asked.add(p);
  if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; const l = [...asked]; asked.clear(); l.forEach(draw); }); }
}

type Lamp = { x: number; y: number; w: number; h: number; a: number; text?: string; big?: boolean };
function draw(all_: HTMLElement): void {
  // In the cockpit only the timeline needs it: the screens glow by themselves
  const panel = all_.querySelector<HTMLElement>(':scope > .hull-bc') ?? all_;
  let l = layers.get(panel);
  if (!l) { l = { c: h('canvas', { class: 'bloom', 'aria-hidden': 'true' }), sign: '' }; panel.append(l.c); layers.set(panel, l); }
  if (panel.classList.contains('sign')) panel.append(l.c);
  if (!panel.isConnected || (panel.id && getComputedStyle(panel).visibility === 'hidden')) return;
  const o = panel.getBoundingClientRect(), W = Math.ceil(o.width / ART), H = Math.ceil(o.height / ART), S: Lamp[] = [];
  const add = (e: Element, f: (x: number, y: number, w: number, h: number) => Omit<Lamp, 'a'> & { a?: number }, r = e.getBoundingClientRect()): void => {
    if (!r.width || r.right <= o.left || r.left >= o.right) return;
    const q = f(Math.round((r.left - o.left) / ART), Math.round((r.top - o.top) / ART), Math.round(r.width / ART), Math.round(r.height / ART));
    if (q.w > 0) S.push({ a: 1, ...q });
  };
  const all = (s: string): Iterable<HTMLElement> => panel.querySelectorAll<HTMLElement>(s);
  const words = (e: HTMLElement, a: number): void => { range.selectNodeContents(e); add(e, (x, y, w, hh) => ({ x, y, w, h: hh, text: e.textContent!, big: parseFloat(getComputedStyle(e).fontSize) > 30, a }), range.getBoundingClientRect()); };
  for (const e of all('.amber')) words(e, 0.8);
  for (const e of all('input.num')) { const v = (e as HTMLInputElement).value; if (v) add(e, (x, y, w, hh) => ({ x: e.id === 'seed' ? x + 2 : x + w - 4 - v.length * 4, y: y + 3, w: v.length * 4, h: hh - 7, a: 0.35 })); }
  for (const e of all('button[data-skin][aria-pressed=true] > span')) words(e, 0.7);
  for (const e of all('button[data-skin=main]:not(:disabled)')) add(e, (x, y, w, hh) => ({ x: x + 6, y: y + hh - 5, w: w - 12, h: 2 }));
  // Slider marks are lit up to the value, on both sides of the groove
  for (const e of all('.rail')) add(e, (x, y) => ({ x: x + 2, y: y + 8, w: parseFloat(e.style.getPropertyValue('--x')) / 2 || 0, h: 2, a: 0.6 }));
  for (const e of all('.lit')) add(e, (x, y, _w, hh) => ({ x: x + 1, y: y + 2, w: Number(e.dataset.on ?? 0) * 6 - 1, h: hh - 5 }));
  for (const e of all('.dial-mark')) add(e, (x, y, w, hh) => ({ x, y, w, h: hh }));
  const sign = `${W}x${H}${JSON.stringify(S)}`;
  if (sign === l.sign) return;
  l.sign = sign;
  const c = l.c, g = c.getContext('2d')!;
  c.width = W; c.height = H; c.style.width = `${W * ART}px`; c.style.height = `${H * ART}px`;
  // Only the shadows land on the canvas: the shapes themselves are drawn far off to the left
  const off = W + 100;
  g.shadowOffsetX = off; g.fillStyle = '#ff8a2e';
  for (const [blur, a] of [[3, 0.42], [14, 0.46]] as const) {
    g.shadowBlur = blur;
    for (const q of S) {
      g.shadowColor = `rgba(255, 122, 30, ${a * q.a})`;
      if (q.text) { g.font = q.big ? '18.667px "Jersey 10"' : '10px "Dock Seven", "Jersey 10"'; g.fillText(q.text, q.x - off, q.y + (q.big ? 15 : 8), q.w + 1); } else g.fillRect(q.x - off, q.y, q.w, q.h);
    }
  }
}
