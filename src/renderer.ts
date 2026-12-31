import common from './shaders/common.glsl?raw';
import sceneSrc from './shaders/scene.glsl?raw';
import bakeSrc from './shaders/bake.glsl?raw';
import styleSrc from './shaders/style.glsl?raw';
import presentSrc from './shaders/present.glsl?raw';
import { FUNCTIONS, SCALES, SCHEMA, type Recipe } from './schema.ts';
import { MAX_PALETTE, toGLSLBody } from './recipe.ts';
import { frameView, type View } from './view.ts';

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

const BODY_TYPES = ['rocky', 'gas', 'star'];
const MODES = ['smooth', 'posterize', 'ramp', 'nearest'];
const DITHERS = ['none', 'checker', 'bayer4', 'bayer8', 'noise'];
const FN_NAMES = Object.keys(FUNCTIONS);
const TILE = 512;
const FOCAL = { orbit: 2, system: 2, galaxy: 2, nebula: 1.6, cluster: 1.5, blackhole: 2 };
const UNIFORM_NAMES = Object.entries(SCHEMA).flatMap(([sk, sec]) => Object.keys(sec.params).map((k) => `${sk}_${k}`));

export interface ShaderError { fn: string | null; message: string }
export class CompileError extends Error {
  readonly errors: ShaderError[];
  constructor(errors: ShaderError[]) {
    super(errors[0]?.message ?? 'Shader error');
    this.errors = errors;
  }
}
/** `time` counts loops: 2.5 is halfway through the third one. */
export interface RenderOptions {
  time: number;
  aa?: number;
  /** Draws this view into the canvas. Without it, the picture itself is drawn off screen, for `read()`. */
  view?: View;
}

interface Program { handle: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> }
type BakeKind = 'planet' | 'volume' | 'disc' | 'sky' | 'skycube';
const BAKES: BakeKind[] = ['planet', 'volume', 'disc', 'sky', 'skycube'];
const isCube = (k: BakeKind): boolean => k === 'planet' || k === 'skycube';
const isSky = (k: BakeKind): boolean => k === 'sky' || k === 'skycube';
/** The user function(s) each bake runs. */
const BAKE_FNS: Record<BakeKind, string[]> = { planet: ['height', 'clouds'], volume: ['nebula'], disc: ['galaxy'], sky: ['nebula'], skycube: ['nebula'] };
interface Baked { tex: WebGLTexture; w: number; h: number; key: string }
interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

export const hexToRgb = (h: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
const luminance = (h: string): number => { const [r, g, b] = hexToRgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; };

function uniformDecls(): string {
  let out = 'uniform float t;\nuniform float turn;\nuniform float seed;\nuniform vec2 uGrid, uOrigin, uCenter;\nuniform float uHalf;\n';
  for (const [sk, sec] of Object.entries(SCHEMA)) {
    for (const [k, p] of Object.entries(sec.params)) {
      if (p.kind === 'range') out += `uniform float ${sk}_${k};\n`;
      if (p.kind === 'color') out += `uniform vec3 ${sk}_${k};\n`;
    }
  }
  return out;
}
const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 outColor;
${uniformDecls()}`;

function userCode(r: Recipe): string {
  const protos = Object.entries(FUNCTIONS).map(([k, f]) => `${f.ret} ${k}(${f.args});`).join('\n');
  // The second number in #line tags compiler errors with the function they came from
  const bodies = Object.entries(FUNCTIONS)
    .map(([k, f], i) => `${f.ret} ${k}(${f.args}) {\n#line 1 ${i + 1}\n${toGLSLBody(r.functions[k]!)}\n}`).join('\n');
  return `${protos}\n#line 1 ${FN_NAMES.length + 1}\n${r.helpers}\n${bodies}\n#line 1 0\n`;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private programs = new Map<string, Program>();
  private baked = new Map<BakeKind, Baked>();
  private fbo!: WebGLFramebuffer;
  private targets: (Target | null)[] = [null, null, null];
  private float = false;
  private turn = 0;
  private present!: Program;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'default' });
    if (!gl) throw new Error('This browser or device does not support WebGL 2.');
    this.gl = gl;
    this.init();
  }

  /** Also called after the browser restores a lost GPU context. */
  init(): void {
    this.programs.clear();
    this.baked.clear();
    this.fbo = this.gl.createFramebuffer();
    this.targets = [null, null, null];
    this.float = !!this.gl.getExtension('EXT_color_buffer_float') || !!this.gl.getExtension('EXT_color_buffer_half_float');
    this.present = this.link(`${HEAD}uniform sampler2D uScene; uniform vec2 uOut; uniform float uPixel, uScan, uTop;\n${presentSrc}`);
  }

  private link(frag: string): Program {
    const gl = this.gl;
    const make = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const vs = make(gl.VERTEX_SHADER, VERT), fs = make(gl.FRAGMENT_SHADER, frag);
    const handle = gl.createProgram();
    gl.attachShader(handle, vs);
    gl.attachShader(handle, fs);
    gl.linkProgram(handle);
    const ok = gl.getProgramParameter(handle, gl.LINK_STATUS);
    const log = ok || gl.isContextLost() ? '' : gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(handle) || 'Unknown shader error';
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!ok) {
      gl.deleteProgram(handle);
      throw new CompileError(parseLog(log));
    }
    return { handle, loc: new Map() };
  }

  private program(key: string, src: () => string): Program {
    let p = this.programs.get(key);
    if (p) this.programs.delete(key);
    else p = this.link(src());
    this.programs.set(key, p); // re-inserted, so the first key is the least recently used
    if (this.programs.size > 24) {
      const [old, prog] = this.programs.entries().next().value!;
      this.gl.deleteProgram(prog.handle);
      this.programs.delete(old);
    }
    return p;
  }

  private u(p: Program, name: string): WebGLUniformLocation | null {
    if (!p.loc.has(name)) p.loc.set(name, this.gl.getUniformLocation(p.handle, name));
    return p.loc.get(name)!;
  }

  private setUniforms(p: Program, r: Recipe, time: number): void {
    const gl = this.gl;
    gl.useProgram(p.handle);
    gl.uniform1f(this.u(p, 't'), time);
    gl.uniform1f(this.u(p, 'turn'), this.turn);
    gl.uniform1f(this.u(p, 'seed'), r.seed);
    for (const [sk, sec] of Object.entries(SCHEMA)) {
      for (const [k, d] of Object.entries(sec.params)) {
        const v = r.values[sk]![k]!;
        if (d.kind === 'range') gl.uniform1f(this.u(p, `${sk}_${k}`), v as number);
        if (d.kind === 'color') gl.uniform3f(this.u(p, `${sk}_${k}`), ...hexToRgb(v as string));
      }
    }
  }

  private target(i: number, w: number, h: number): Target {
    const gl = this.gl, old = this.targets[i];
    if (old && old.w === w && old.h === h) return old;
    if (old) { gl.deleteFramebuffer(old.fbo); gl.deleteTexture(old.tex); }
    const tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.float && i === 0 ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (this.targets[i] = { fbo, tex, w, h });
  }

  /**
   * Runs one bake, unless nothing it depends on has changed. The dependencies are
   * found by looking for knob names in the source, so user formulas count too.
   */
  private bake(kind: BakeKind, r: Recipe, time: number, w: number, h: number, extra: Record<string, number | number[]> = {}): void {
    const gl = this.gl, { fns, body } = reach(r, BAKE_FNS[kind]);
    const src = body + section(kind);
    const timed = /\bt\b/.test(body);
    if (timed && kind !== 'sky') { w = Math.min(w, kind === 'volume' ? 64 : 256); h = w; } // redone every frame, so keep it small
    const moving = timed || (isSky(kind) && (r.values.animation!.drift as number) > 0);
    const uses = UNIFORM_NAMES.filter((n) => src.includes(n)).map((n) => { const [a, b] = n.split('_') as [string, string]; return r.values[a]![b]; });
    const key = JSON.stringify([fns, r.helpers, r.seed, w, h, extra, uses, moving ? time : 0]);
    let b = this.baked.get(kind);
    if (b?.key === key) return;

    const p = this.program(`bake|${kind}|${JSON.stringify([r.functions, r.helpers])}`, () =>
      `${HEAD}${common}\n#define BAKE ${BAKES.indexOf(kind)}\nuniform vec2 uSize;\n${userCode(r)}${bakeSrc}`);
    const target = isCube(kind) ? gl.TEXTURE_CUBE_MAP : kind === 'volume' ? gl.TEXTURE_3D : gl.TEXTURE_2D;
    const format = this.float ? gl.RGBA16F : gl.RGBA8;
    if (!b || b.w !== w || b.h !== h) {
      if (b) gl.deleteTexture(b.tex);
      b = { tex: gl.createTexture(), w, h, key: '' };
      this.baked.set(kind, b);
      gl.bindTexture(target, b.tex);
      if (kind === 'volume') gl.texStorage3D(target, 1, format, w, w, w); else gl.texStorage2D(target, 1, format, w, h);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(target, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, f, gl.CLAMP_TO_EDGE);
    }
    this.setUniforms(p, r, time);
    gl.uniform2f(this.u(p, 'uSize'), w, h);
    for (const [k, v] of Object.entries(extra)) this.setAny(p, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, w, h);
    const layers = isCube(kind) ? 6 : kind === 'volume' ? w : 1;
    for (let i = 0; i < layers; i++) {
      if (kind === 'volume') gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, b.tex, 0, i);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, isCube(kind) ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + i : target, b.tex, 0);
      gl.uniform1i(this.u(p, 'uFace'), i);
      gl.uniform1f(this.u(p, 'uSlice'), (i + 0.5) / layers);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (i % 16 === 15) gl.flush();
    }
    b.key = key;
  }

  private setAny(p: Program, name: string, v: number | number[]): void {
    const gl = this.gl, loc = this.u(p, name);
    if (typeof v === 'number') gl.uniform1f(loc, v);
    else if (v.length === 2) gl.uniform2fv(loc, v);
    else if (v.length === 3) gl.uniform3fv(loc, v);
    else gl.uniformMatrix3fv(loc, false, v);
  }

  /** Prepares every texture this scale needs, and binds them for the scene pass. */
  private bakeAll(r: Recipe, time: number, view: View): Record<string, number | number[]> {
    const { gridW: gw, gridH: gh } = view, gl = this.gl, v = r.values, grid = 2 * view.half, // by the detail of the picture, so the live view and the file match
      n = (a: string, b: string): number => v[a]![b] as number;
    const s = r.scale, star = v.body!.type === 'star', out: Record<string, number | number[]> = { uVolC: [0, 0, 0], uVolH: 1, uTexel: 0 };
    if (s === 'orbit' || s === 'ground' || s === 'system') {
      const size = s === 'system' || star ? 256 : grid > 1536 ? 2048 : s === 'ground' || grid > 400 ? 1024 : grid > 260 ? 512 : 256;
      this.bake('planet', r, time, size, size);
      out.uTexel = 2 / this.baked.get('planet')!.w;
    }
    if (s === 'nebula') {
      const k = n('nebula', 'scale') * 0.6, d = n('animation', 'drift'), half = 2.6 * k + d;
      out.uVolC = [n('nebula', 'x') * k - d, n('nebula', 'y') * k, 0];
      out.uVolH = half;
      const size = grid > 1536 ? 256 : grid > 400 ? 192 : 128;
      this.bake('volume', r, time, size, size, { uVolC: out.uVolC, uVolH: half });
    }
    if (s === 'galaxy') { const size = grid > 1536 ? 2048 : grid > 400 ? 1024 : 512; this.bake('disc', r, time, size, size); }
    if (s === 'blackhole') {
      if (n('nebula', 'density') > 0) { const size = grid > 400 ? 512 : 256; this.bake('skycube', r, time, size, size); }
    } else if (s !== 'nebula' && s !== 'cluster' && n('nebula', 'density') > 0) {
      // Soft enough to draw at a third of the size when pixels are small
      const div = grid > 400 ? 3 : 1;
      const uFocal = s === 'ground' ? 2.2 + (0.8 - 2.2) * n('ground', 'wide') : FOCAL[s];
      const uShift = s === 'ground' ? [0, 0] : [n('camera', 'x') * 0.15, n('camera', 'y') * 0.15];
      this.bake('sky', r, time, Math.ceil(gw / div), Math.ceil(gh / div), { uCam: cameraMatrix(r), uFocal, uShift, ...place(view) });
    }
    BAKES.forEach((kind, i) => {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(isCube(kind) ? gl.TEXTURE_CUBE_MAP : kind === 'volume' ? gl.TEXTURE_3D : gl.TEXTURE_2D, this.baked.get(kind)?.tex ?? null);
    });
    gl.activeTexture(gl.TEXTURE0);
    return out;
  }

  /** Draws the recipe: a view of it into the canvas, or the finished picture off screen. */
  render(r: Recipe, { time: loops, aa = 1, view }: RenderOptions): void {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    // `t` repeats every loop. `turn` keeps counting, so part-rotations carry on instead of jumping back
    const time = loops - Math.floor(loops);
    this.turn = r.values.animation!.motion === 'swing' ? 0.5 - 0.5 * Math.cos(2 * Math.PI * time) : loops;
    const st = r.values.style!, body = BODY_TYPES.indexOf(r.values.body!.type as string);
    const fnKey = JSON.stringify([r.functions, r.helpers]);
    const head = HEAD + common;
    const scene = this.program(`scene|${r.scale}|${body}|${fnKey}`, () =>
      `${head}\n#define SCALE ${SCALES.indexOf(r.scale)}\n#define BODY ${body}\nuniform mat3 uCam;\nuniform int uAA;\n${userCode(r)}${sceneSrc}`);
    const style = this.program(`style|${fnKey}`, () =>
      `${head}\nuniform sampler2D uScene;\nuniform vec2 uFrame;\nuniform int uMode, uDither, uPalSize;\nuniform vec3 uPal[${MAX_PALETTE}];\n${userCode(r)}${styleSrc}`);

    const v = view ?? frameView(r), { gridW: gw, gridH: gh } = v;
    const width = r.values.canvas!.width as number, height = r.values.canvas!.height as number;
    const w = view ? gw * v.cell : width, h = view ? gh * v.cell : height;

    // 1. scene, in tiles so that huge exports do not trip the GPU watchdog
    const extra = { ...this.bakeAll(r, time, v), ...place(v) };
    const a = this.target(0, gw, gh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
    gl.viewport(0, 0, gw, gh);
    this.setUniforms(scene, r, time);
    gl.uniform1i(this.u(scene, 'uAA'), aa);
    for (const [k, v] of Object.entries(extra)) this.setAny(scene, k, v);
    ['uPlanet', 'uVolume', 'uDisc', 'uSky', 'uSkyCube'].forEach((k, i) => gl.uniform1i(this.u(scene, k), i + 1));
    gl.uniformMatrix3fv(this.u(scene, 'uCam'), false, cameraMatrix(r));
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < gh; y += TILE) for (let x = 0; x < gw; x += TILE) {
      gl.scissor(x, y, TILE, TILE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);

    // 2. palette and dither
    const b = this.target(1, gw, gh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    this.setUniforms(style, r, time);
    for (const [k, x] of Object.entries(place(v))) this.setAny(style, k, x);
    gl.uniform2f(this.u(style, 'uFrame'), v.fw, v.fh);
    gl.uniform1i(this.u(style, 'uMode'), MODES.indexOf(st.mode as string));
    gl.uniform1i(this.u(style, 'uDither'), DITHERS.indexOf(st.dither as string));
    const pal = [...(st.palette as string[])].sort((p, q) => luminance(p) - luminance(q));
    gl.uniform1i(this.u(style, 'uPalSize'), pal.length);
    gl.uniform3fv(this.u(style, 'uPal'), pal.flatMap(hexToRgb));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3. upscale
    if (view) {
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else gl.bindFramebuffer(gl.FRAMEBUFFER, this.target(2, w, h).fbo);
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    this.setUniforms(this.present, r, time);
    gl.uniform2f(this.u(this.present, 'uOut'), w, h);
    gl.uniform1f(this.u(this.present, 'uPixel'), v.cell);
    // Scan lines are sized for the saved file, so scale them to the view
    const scan = Math.max(1, Math.round(height / 1024));
    gl.uniform1f(this.u(this.present, 'uScan'), view ? Math.max(1, (scan * v.fh * v.cell) / height) : scan);
    gl.uniform1f(this.u(this.present, 'uTop'), (gh - v.oy - v.fh) * v.cell);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The last finished picture (a render without `view`) as RGBA rows, top to bottom. */
  read(): { data: Uint8Array<ArrayBuffer>; width: number; height: number } {
    const gl = this.gl, { w: width, h: height, fbo } = this.targets[2]!, row = width * 4;
    const raw = new Uint8Array(row * height), data = new Uint8Array(row * height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (let y = 0; y < height; y++) data.set(raw.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    return { data, width, height };
  }
}

/** Where the picture sits in the grid, as uniforms. */
const place = (v: View): Record<string, number | number[]> =>
  ({ uGrid: [v.gridW, v.gridH], uOrigin: [v.ox, v.oy], uCenter: [v.cx, v.cy], uHalf: v.half });

/** The given functions plus every user function they call. */
function reach(r: Recipe, names: string[]): { fns: string[]; body: string } {
  const seen = new Set(names);
  let body = r.helpers;
  for (const k of seen) {
    const src = r.functions[k]!;
    body += `\n${src}`;
    for (const other of FN_NAMES) if (new RegExp(`\\b${other}\\s*\\(`).test(src + r.helpers)) seen.add(other);
  }
  return { fns: [...seen].map((k) => r.functions[k]!), body };
}

/** The part of bake.glsl that one bake uses. */
const section = (kind: BakeKind): string => {
  const parts = bakeSrc.split(/^#(?:if|elif).*$/m); // the first part holds the shared sky code
  return (isSky(kind) ? parts[0]! : '') + parts[BAKES.indexOf(kind) + 1]!;
};

/** Columns: right, up, backward. */
export function cameraMatrix(r: Recipe): number[] {
  const ground = r.scale === 'ground', cam = r.values.camera!, g = r.values.ground!, rad = Math.PI / 180;
  let yaw: number, pitch: number, roll = 0;
  if (ground) {
    // Aim at the horizon by default, whatever the altitude
    const dip = Math.acos(1 / (1 + (g.altitude as number)));
    yaw = -(g.heading as number) * rad;
    pitch = dip - (g.look as number) * rad;
  } else {
    yaw = (cam.yaw as number) * rad;
    pitch = (cam.pitch as number) * rad;
    roll = (cam.roll as number) * rad;
  }
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const back = [sy * cp, sp, cy * cp], right0 = [cy, 0, -sy], up0 = [-sy * sp, cp, -cy * sp];
  const c = Math.cos(roll), s = Math.sin(roll);
  const right = right0.map((v, i) => v * c + up0[i]! * s), up = up0.map((v, i) => v * c - right0[i]! * s);
  return [...right, ...up, ...back];
}

function parseLog(log: string): ShaderError[] {
  const out: ShaderError[] = [];
  for (const line of log.split('\n')) {
    const m = /^\s*(?:ERROR|error):\s*(\d+):(\d+):\s*(.*)$/.exec(line);
    if (!m) continue;
    const src = Number(m[1]);
    const fn = src === FN_NAMES.length + 1 ? 'helpers' : (FN_NAMES[src - 1] ?? null);
    out.push({ fn, message: fn ? `line ${m[2]}: ${m[3]}` : m[3]! });
  }
  return out.length ? out : [{ fn: null, message: log.trim() }];
}
