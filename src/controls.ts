// Blender-style viewport: middle-mouse navigation, and modal G / R / S on the selected object.
import { SCHEMA, type Recipe, type Value } from './schema.ts';

type Op = 'G' | 'R' | 'S';
type Axis = 'X' | 'Y' | null;
/** `k` = change per screen half-height (G), per degree (R). For S: exponent of the scale factor. */
interface Channel { path: [string, string]; k: number; abs?: boolean }
interface Target { label: string; G?: { X: Channel; Y: Channel }; R?: { X: Channel; Y?: Channel }; S?: Channel }

const ch = (a: string, b: string, k: number): Channel => ({ path: [a, b], k });
const VIEW: Target = {
  label: 'View',
  G: { X: ch('camera', 'x', 1), Y: ch('camera', 'y', 1) },
  R: { X: ch('camera', 'roll', 1) },
  S: ch('camera', 'distance', -1),
};
const LIGHT: Target = {
  label: 'Light',
  G: { X: ch('light', 'azimuth', 60), Y: ch('light', 'elevation', 60) },
  R: { X: ch('light', 'azimuth', 1), Y: ch('light', 'elevation', 1) },
  S: ch('light', 'intensity', 1),
};
const NEBULA: Target = { label: 'Nebula', G: { X: ch('nebula', 'x', 1.7), Y: ch('nebula', 'y', 1.7) }, S: ch('nebula', 'scale', -1) };
const MOON: Target = {
  label: 'Moons',
  G: { X: ch('moon', 'angle', 45), Y: ch('moon', 'inclination', 45) },
  R: { X: ch('moon', 'angle', 1), Y: ch('moon', 'inclination', 1) },
  S: ch('moon', 'size', 1),
};
const SATS: Target = {
  label: 'Satellites',
  R: { X: ch('satellites', 'inclination', 1) },
  S: ch('satellites', 'altitude', 1),
};

export function targetsFor(scale: Recipe['scale']): Record<string, Target> {
  if (scale === 'orbit') return {
    body: {
      label: 'Planet',
      G: { X: ch('body', 'x', 1), Y: ch('body', 'y', 1) },
      R: { X: ch('body', 'tilt', 1), Y: ch('body', 'spin', 1) },
      S: ch('body', 'size', 1),
    },
    light: LIGHT, moon: MOON, satellites: SATS, rings: { label: 'Rings', R: { X: ch('body', 'tilt', 1) }, S: ch('rings', 'outer', 1) }, nebula: NEBULA, view: VIEW,
  };
  if (scale === 'ground') return {
    ground: {
      label: 'Terrain',
      G: { X: ch('ground', 'lon', -40), Y: ch('ground', 'lat', -40) },
      R: { X: ch('ground', 'heading', 1), Y: ch('ground', 'look', 1) },
      S: ch('ground', 'relief', 1),
    },
    light: LIGHT, moon: MOON, satellites: SATS, nebula: NEBULA,
  };
  if (scale === 'system') return { view: VIEW, orbits: { label: 'Orbits', S: ch('system', 'spacing', 1) }, star: { label: 'Star', S: ch('system', 'starSize', 1) }, nebula: NEBULA };
  if (scale === 'blackhole') return {
    hole: { label: 'Black hole', G: VIEW.G!, S: ch('blackhole', 'size', 1) },
    disc: { label: 'Disc', R: { X: ch('camera', 'roll', 1), Y: ch('camera', 'pitch', 1) }, S: ch('blackhole', 'outer', 1) },
    nebula: NEBULA, view: VIEW,
  };
  if (scale === 'ringworld') return { ringworld: { label: 'Ring world', R: { X: ch('camera', 'yaw', 1), Y: ch('camera', 'pitch', 1) }, S: ch('ringworld', 'relief', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'merger') return { merger: { label: 'Merger', G: VIEW.G!, R: { X: ch('merger', 'tilt', 1), Y: ch('camera', 'pitch', 1) }, S: ch('merger', 'distance', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'wormhole') return { wormhole: { label: 'Wormhole', G: VIEW.G!, S: ch('wormhole', 'size', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'comet') return { comet: { label: 'Comet', G: VIEW.G!, R: { X: ch('camera', 'roll', 1), Y: ch('camera', 'yaw', 1) }, S: ch('comet', 'length', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'pulsar') return { pulsar: { label: 'Pulsar', G: VIEW.G!, R: { X: ch('pulsar', 'tilt', 1), Y: ch('camera', 'pitch', 1) }, S: ch('pulsar', 'size', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'remnant') return { remnant: { label: 'Remnant', G: VIEW.G!, S: ch('remnant', 'radius', 1) }, nebula: NEBULA, view: VIEW };
  if (scale === 'nebula') return { nebula: NEBULA, view: VIEW };
  if (scale === 'galaxy') return { view: VIEW, nebula: NEBULA };
  return { view: VIEW };
}

export interface Host {
  recipe(): Recipe;
  set(path: [string, string], value: Value): void;
  commit(): void;
  selected(): string;
  select(id: string): void;
  status(text: string | null): void;
  /** Where uv (0, 0) is on screen, and the CSS pixels in one uv unit. */
  view(): { x: number; y: number; half: number };
  action(name: 'png' | 'gif' | 'play' | 'panel' | 'math' | 'undo' | 'redo' | 'frame' | 'help' | 'picture' | 'photo' | 'sound' | 'escape'): void;
}

const wrap = (v: number, lo: number, hi: number): number => lo + ((((v - lo) % (hi - lo)) + (hi - lo)) % (hi - lo));
function limit(path: [string, string], v: number): number {
  const p = SCHEMA[path[0]]!.params[path[1]]!;
  if (p.kind !== 'range') return v;
  if (p.min === -180 && p.max === 180) v = wrap(v, -180, 180);
  return Number(Math.min(p.max, Math.max(p.min, v)).toFixed(3));
}

export function attachControls(el: HTMLElement, host: Host): void {
  const get = (p: [string, string]): number => host.recipe().values[p[0]]![p[1]] as number;
  const put = (p: [string, string], v: number): void => host.set(p, limit(p, v));
  const half = (): number => host.view().half;
  let mouse = { x: 0, y: 0 };

  // ---- modal transform
  let modal: { op: Op; axis: Axis; start: { x: number; y: number }; typed: string; from: Map<string, number>; target: Target } | null = null;

  const channels = (t: Target, op: Op): Channel[] =>
    op === 'S' ? (t.S ? [t.S] : []) : op === 'G' ? (t.G ? [t.G.X, t.G.Y] : []) : t.R ? [t.R.X, ...(t.R.Y ? [t.R.Y] : [])] : [];

  function begin(op: Op): void {
    const target = targetsFor(host.recipe().scale)[host.selected()];
    if (!target) return;
    const chs = channels(target, op);
    if (!chs.length) { host.status(`${target.label} has nothing to ${{ G: 'move', R: 'rotate', S: 'scale' }[op]}`); return; }
    const from = new Map(chs.map((c) => [c.path.join('.'), get(c.path)]));
    modal = { op, axis: null, start: { ...mouse }, typed: '', from, target };
    update(false, false);
  }
  function update(fine: boolean, snap: boolean): void {
    if (!modal) return;
    const { op, axis, start, typed, from, target } = modal, h = half();
    const num = typed && Number.isFinite(Number(typed)) ? Number(typed) : null;
    const slow = fine ? 0.1 : 1, dx = ((mouse.x - start.x) / h) * slow, dy = (-(mouse.y - start.y) / h) * slow;
    const chs = channels(target, op), shown: string[] = [];
    const apply = (c: Channel, v: number): void => { put(c.path, v); shown.push(`${SCHEMA[c.path[0]]!.params[c.path[1]]!.label} ${get(c.path)}`); };
    const orig = (c: Channel): number => from.get(c.path.join('.'))!;
    if (op === 'S') {
      let f = num ?? Math.exp((dx + dy) * 1.2);
      if (snap && num === null) f = Math.max(0.1, Math.round(f * 10) / 10);
      const c = chs[0]!, p = SCHEMA[c.path[0]]!.params[c.path[1]]!;
      const base = orig(c) || (p.kind === 'range' ? p.max * 0.1 : 1); // scaling from zero still works
      apply(c, base * Math.max(f, 0.001) ** c.k);
    } else {
      const amount = (c: Channel, d: number): number => {
        let v = num !== null ? num * (op === 'R' ? 1 : Math.sign(c.k)) : op === 'R' ? d * 90 * c.k : d * c.k;
        const step = Math.abs(c.k) >= 40 || op === 'R' ? 5 : 0.1;
        if (snap && num === null) v = Math.round(v / step) * step;
        return orig(c) + v;
      };
      const [cx, cy] = chs;
      // R follows the horizontal mouse on one axis, like Blender; X / Y pick the axis
      const useX = axis ? axis === 'X' : true, useY = op === 'R' ? axis === 'Y' : axis ? axis === 'Y' : num === null;
      if (cx) apply(cx, useX ? amount(cx, dx) : orig(cx));
      if (cy) apply(cy, useY ? amount(cy, op === 'R' ? dx : dy) : orig(cy));
    }
    host.status(`${{ G: 'Move', R: 'Rotate', S: 'Scale' }[op]} ${target.label}${axis ? ` · ${axis}` : ''}${typed ? ` · ${typed}` : ''}   ${shown.join('   ')}`);
  }
  function end(keep: boolean): void {
    if (!modal) return;
    if (!keep) for (const [k, v] of modal.from) host.set(k.split('.') as [string, string], v);
    modal = null;
    host.status(null);
    if (keep) host.commit();
  }

  // ---- navigation
  let drag: { mode: 'orbit' | 'pan' | 'zoom'; id: number; x: number; y: number; moved: number; click: boolean } | null = null;
  const ground = (): boolean => host.recipe().scale === 'ground';
  const zoom = (f: number): void => {
    const p: [string, string] = ground() ? ['ground', 'altitude'] : ['camera', 'distance'];
    put(p, get(p) * f);
  };
  function pick(e: PointerEvent): void {
    const r = host.recipe(), o = host.view();
    if (r.scale !== 'orbit') return;
    const u = (e.clientX - o.x) / o.half, v = -(e.clientY - o.y) / o.half;
    const cam = r.values.camera!, body = r.values.body!, d = cam.distance as number, R = body.size as number;
    const rad = (2 * R) / Math.sqrt(Math.max(d * d - R * R, 0.01));
    const inside = Math.hypot(u - (cam.x as number) - (body.x as number), v - (cam.y as number) - (body.y as number)) < rad;
    host.select(inside ? 'body' : 'nebula');
  }

  // Two fingers: pinch to zoom, and move both to shift the view
  const fingers = new Map<number, { x: number; y: number }>();
  const spread = (): { d: number; x: number; y: number } => { const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  function pinch(e: PointerEvent): boolean {
    if (!fingers.has(e.pointerId)) return false;
    if (fingers.size < 2) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); return false; }
    const was = spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = spread(), h = half();
    zoom(was.d / now.d);
    if (!ground()) { put(['camera', 'x'], get(['camera', 'x']) + (now.x - was.x) / h); put(['camera', 'y'], get(['camera', 'y']) - (now.y - was.y) / h); }
    return true;
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no autoscroll
  el.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return; // crop handles sit on the viewport
    el.focus({ preventScroll: true });
    mouse = { x: e.clientX, y: e.clientY };
    if (modal) { end(e.button === 0); e.preventDefault(); return; }
    if (e.pointerType === 'touch') { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { if (drag) drag.moved = 1; return; } }
    if (e.button === 2) return;
    if (drag) { host.commit(); drag = null; } // its end was never reported
    const mode = e.shiftKey ? 'pan' : e.ctrlKey ? 'zoom' : 'orbit';
    drag = { mode, id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, click: e.button === 0 && !e.altKey && !e.shiftKey && !e.ctrlKey };
    el.setPointerCapture(e.pointerId);
  });
  addEventListener('pointermove', (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    if (modal) { update(e.shiftKey, e.ctrlKey); return; }
    if (pinch(e)) { if (drag) { const p = fingers.get(drag.id); if (p) { drag.x = p.x; drag.y = p.y; } } return; }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.click && drag.moved + Math.hypot(dx, dy) < 4) return; // still a click
    drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    const h = half();
    if (drag.mode === 'zoom') zoom(Math.exp((dy / h) * 1.5));
    else if (drag.mode === 'orbit') {
      const [a, b]: [[string, string], [string, string]] = ground() ? [['ground', 'heading'], ['ground', 'look']] : [['camera', 'yaw'], ['camera', 'pitch']];
      const k = ground() ? 45 : 100;
      put(a, get(a) - (dx / h) * k);
      put(b, get(b) + (dy / h) * k);
    } else {
      const [a, b]: [[string, string], [string, string]] = ground() ? [['ground', 'lon'], ['ground', 'lat']] : [['camera', 'x'], ['camera', 'y']];
      const k = ground() ? -30 : 1;
      put(a, get(a) + (dx / h) * k);
      put(b, get(b) - (dy / h) * k);
    }
  });
  const stop = (e: PointerEvent): void => {
    fingers.delete(e.pointerId);
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.click && drag.moved === 0 && e.type === 'pointerup') pick(e); else host.commit();
    drag = null;
  };
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    zoom(Math.exp(Math.max(-100, Math.min(100, px)) * 0.0012));
    host.commit();
  }, { passive: false });

  const view = (yaw: number, pitch: number): void => {
    if (ground()) { put(['ground', 'heading'], yaw); put(['ground', 'look'], 0); }
    else { put(['camera', 'yaw'], yaw); put(['camera', 'pitch'], pitch); }
    host.commit();
  };

  addEventListener('keydown', (e) => {
    const from = e.target as HTMLElement;
    const typing = from.matches('input:not([type=range]):not([type=color]), textarea, select');
    const key = e.key.toLowerCase();
    // These also work while typing, or the browser would save the page or search it
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (key === 's' || key === 'g')) { e.preventDefault(); if (!e.repeat) host.action(key === 's' ? 'png' : 'gif'); return; }
    if (typing) { if (e.key === 'Escape') from.blur(); return; }
    if (modal) {
      e.preventDefault();
      if (key === 'escape') return end(false);
      if (key === 'enter' || key === ' ') return end(true);
      if (key === 'x' || key === 'y') modal.axis = modal.axis === key.toUpperCase() ? null : (key.toUpperCase() as Axis);
      else if (/^[0-9.]$/.test(key)) modal.typed += key;
      else if (key === '-') modal.typed = modal.typed.startsWith('-') ? modal.typed.slice(1) : `-${modal.typed}`;
      else if (key === 'backspace') modal.typed = modal.typed.slice(0, -1);
      else if (key === 'g' || key === 'r' || key === 's') { const op = key.toUpperCase() as Op; end(false); return begin(op); }
      return update(e.shiftKey, e.ctrlKey);
    }
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') { e.preventDefault(); host.action(e.shiftKey ? 'redo' : 'undo'); }
      return;
    }
    if (e.altKey) return;
    const onButton = from.closest('button, a, input, summary');
    if (key === 'g' || key === 'r' || key === 's') { e.preventDefault(); begin(key.toUpperCase() as Op); }
    else if (key === 'escape') host.action('escape');
    else if (key === 'n') host.action('panel');
    else if (key === 'p') host.action('picture');
    else if (key === 'm') host.action('sound');
    else if (key === 'c' || key === '0') host.action('photo');
    else if (key === 'tab' && from === el) { e.preventDefault(); host.action('math'); }
    else if (key === ' ' && !onButton) { e.preventDefault(); host.action('play'); }
    else if (key === '?') host.action('help');
    else if (key === '1') view(0, 0);
    else if (key === '3') view(90, 0);
    else if (key === '7') view(0, 90);
    else if (key === 'home' || e.code === 'NumpadDecimal') { e.preventDefault(); host.action('frame'); }
    else if (key === '+' || key === '=') { zoom(0.9); host.commit(); }
    else if (key === '-') { zoom(1.1); host.commit(); }
  });
}
