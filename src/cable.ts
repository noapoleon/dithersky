// Hoses and wires under the lift: short chains of points that settle back to a rest shape.
import { tone } from './metal.ts';

interface Point { x: number; y: number; a: number; b: number }
const INK = '#09090a';

export class Cable {
  private p: Point[] = Array.from({ length: 10 }, () => ({ x: 0, y: 0, a: 0, b: 0 }));
  private ends: [number, number, number, number] = [0, 0, 0, 0];
  private seg = 1;
  private fresh = true;
  private r: number;
  private color: string;
  private ribs: boolean;

  constructor(r: number, color: string, ribs = false) { this.r = r; this.color = color; this.ribs = ribs; }

  /** Moves the ends. The cable pays out as they part, so it never hangs loose. */
  pin(x0: number, y0: number, x1: number, y1: number): void {
    const n = this.p.length - 1;
    this.ends = [x0, y0, x1, y1]; this.seg = (Math.max(6, Math.hypot(x1 - x0, y1 - y0)) * 1.04) / n;
    if (this.fresh) { this.fresh = false; this.p.forEach((q, i) => { q.x = q.a = x0 + ((x1 - x0) * i) / n; q.y = q.b = y0 + ((y1 - y0) * i) / n; }); for (let i = 0; i < 60; i++) this.step(); }
  }
  /** One tick of movement. Returns how far anything moved. */
  step(): number {
    const P = this.p, n = P.length - 1, [x0, y0, x1, y1] = this.ends;
    let move = 0;
    for (const q of P) { const vx = q.x - q.a, vy = q.y - q.b; q.a = q.x; q.b = q.y; q.x += vx * 0.25; q.y += vy * 0.25 + 0.16; }
    for (let k = 0; k < 10; k++) {
      P[0]!.x = x0; P[0]!.y = y0; P[n]!.x = x1; P[n]!.y = y1;
      for (let i = 0; i < n; i++) { const a = P[i]!, b = P[i + 1]!, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3, f = ((d - this.seg) / d) * 0.5; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f; }
    }
    P.forEach((q, i) => { const t = i / n, s = t * t * (3 - 2 * t); q.x += (x0 + (x1 - x0) * s - q.x) * 0.4; q.y += (y0 + (y1 - y0) * t - q.y) * 0.4; move = Math.max(move, Math.abs(q.x - q.a) + Math.abs(q.y - q.b)); });
    return move > 0.12 ? move : 0;
  }
  draw(g: CanvasRenderingContext2D): void {
    const P = this.p, S: [number, number, number][] = [], r = this.r, c = this.color;
    let len = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!, b = P[i + 1]!, m = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let j = 0; j < m; j++) { const x = a.x + ((b.x - a.x) * j) / m, y = a.y + ((b.y - a.y) * j) / m, q = S.at(-1); if (q) len += Math.hypot(x - q[0], y - q[1]); S.push([x, y, len]); }
    }
    const disc = (x: number, y: number, q: number, col: string): void => { g.fillStyle = col; const X = Math.round(x), Y = Math.round(y), n = Math.floor(q); for (let j = -n; j <= n; j++) { const w = Math.floor(Math.sqrt(q * q - j * j + 0.4)); g.fillRect(X - w, Y + j, 2 * w + 1, 1); } };
    for (const [x, y] of S) disc(x, y, r + 1.2, INK);
    if (r < 2) { for (const [x, y, l] of S) { g.fillStyle = l % 14 < 3 ? tone(c, '#ffffff', 0.35) : c; g.fillRect(Math.round(x), Math.round(y), 2, 2); } return; }
    const dark = tone(c, '#000000', 0.4), rib = tone(c, '#000000', 0.62), lite = tone(c, '#ffffff', 0.4);
    for (const [x, y] of S) disc(x, y, r, dark);
    for (const [x, y] of S) disc(x - 0.6, y - 0.8, r - 1.4, c);
    for (const [x, y] of S) disc(x - r * 0.35, y - r * 0.45, r * 0.18, lite);
    if (this.ribs) S.forEach(([x, y, l], i) => {
      const q = S[i + 1];
      if (!q || Math.floor(l / 5) === Math.floor(q[2] / 5)) return;
      const d = Math.hypot(q[0] - x, q[1] - y) || 1, nx = -(q[1] - y) / d, ny = (q[0] - x) / d;
      g.fillStyle = rib; for (let k = -r; k <= r; k += 0.5) g.fillRect(Math.round(x + nx * k), Math.round(y + ny * k), 1, 1);
    });
  }
}
