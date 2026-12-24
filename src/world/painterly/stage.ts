// Draws the Painterly Twilight with WebGL. The level editor gives it a canvas of its own (editor/painterlyPicture.ts), and
// the game lets it draw between its own sprites (painterlyView.ts): the same shaders and numbers, so both look the same.
// It draws the land, the shadows on it and what the water mirrors. No Phaser.

import { turned } from './turn';
import { AIR, type AirSpot } from './air';
import { CAST_VERT, FINAL_FRAG, FINAL_VERT, LAMPS, MIRROR_FRAG, RINGS, SCENE_FRAG, SCENE_VERT, SHADE_FRAG, ZONES } from './glsl';
import { PASS, SHEETS, SQUAD_64 } from './pack';
import { waterLine, type Basins } from './puddles';
import { paintWater, WATER } from './river';
import { TILE } from '../constants';
import type { Air } from './sky';
import type { LandSheet, Slab } from './slabs';

export interface View { x: number; y: number; w: number; h: number } // whole px of the level that are on screen
export interface PoolOfLight { x: number; y: number; z: number; reach: number; power: number; colour: number; height: number } // foot in projected px
export interface Ring { x: number; y: number; r: number; strength: number }
export interface Moment { time: number; air: Air; wet: number; /** How hard it rains, how full the puddles are and how hard it blows, 0 to 1. */ rain: number; pool: number; blow: number; zones: readonly AirSpot[]; lamps: readonly PoolOfLight[]; rings: readonly Ring[] }
/** Part of a texture that stands with its foot (ox, oy) at a projected point, on ground of height z. */
export interface Quad { tex: WebGLTexture; u0: number; v0: number; u1: number; v1: number; w: number; h: number; ox: number; oy: number; x: number; y: number; z: number; scale?: number; sy?: number; flip?: boolean; /** Degrees round (x, y), with the clock. */ turn?: number; alpha?: number; /** Its shadow, when not the usual: how long in per cent, and turned so many degrees. */ cast?: { size: number; turn: number } }
/** A small rectangle in a Squad 64 colour. */
export interface Dot { x: number; y: number; w: number; h: number; c: number; a: number }
/** Slabs that lie at one depth, one after the other in the buffer. */
export interface Run { depth: number; from: number; count: number; left: number; top: number; right: number; bottom: number }

const SHEET_NUMBER: Record<LandSheet, number> = { 'terrain-0': 0, 'terrain-1': 1, 'twilight-pass': 2, water: 3 };
const SIZES: Record<LandSheet, readonly [number, number]> = { 'terrain-0': SHEETS['terrain-0'], 'terrain-1': SHEETS['terrain-1'], 'twilight-pass': SHEETS['twilight-pass'], water: [WATER.w, WATER.h] };
const FLOATS = 12, SPRITES = 512;
const LOOSE = 6, SQUAD = 7, BASIN = 7; // the land needs no colours, and the last pass no puddles

/** Tells apart the 32 × 32 × 32 colours the last pass looks up: the nearest Squad 64 colour, green weighed most. */
export function squadTable(): Uint8Array {
  const out = new Uint8Array(1024 * 32 * 4), rgb = SQUAD_64.map((c) => [1, 3, 5].map((i) => parseInt(c.replace(/^#?/, '#').slice(i, i + 2), 16)));
  for (let r = 0; r < 32; r++) for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) {
    let best = Infinity, on = rgb[0];
    for (const c of rgb) {
      const d = (c[0] - r * 8 - 4) ** 2 + 1.4 * (c[1] - g * 8 - 4) ** 2 + (c[2] - b * 8 - 4) ** 2;
      if (d < best) (best = d), (on = c);
    }
    out.set([on[0], on[1], on[2], 255], (g * 1024 + b * 32 + r) * 4);
  }
  return out;
}

type Picture = HTMLImageElement | HTMLCanvasElement;
type Program = { program: WebGLProgram; at: Record<string, number>; to: (name: string) => WebGLUniformLocation | null };

export class Stage {
  private readonly scene: Program;
  private readonly shade: Program;
  private readonly mirror: Program;
  private readonly last: Program;
  private readonly sheets: WebGLTexture[];
  private readonly squad: WebGLTexture;
  private readonly targets = new Map<string, { frame: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }>();
  private readonly land: WebGLBuffer;
  private readonly alpha: WebGLBuffer;
  private readonly loose: WebGLBuffer;
  private readonly looseAlpha: WebGLBuffer;
  private readonly index: WebGLBuffer;
  private readonly full: WebGLBuffer;
  private basin?: { tex: WebGLTexture; w: number; h: number }; // w, h: px of the world
  private colours?: WebGLTexture;
  private indexed = 0;
  private alphas = new Float32Array(0);
  private tiles = new Map<number, number[]>();
  private readonly verts = new Float32Array(SPRITES * 4 * FLOATS);
  private readonly fades = new Float32Array(SPRITES * 4);
  private readonly max: number | undefined;
  private shadeView: View = { x: 0, y: 0, w: 1, h: 1 };
  private tallest = 0;
  private lit = false;
  runs: Run[] = [];

  constructor(readonly gl: WebGLRenderingContext | WebGL2RenderingContext, pictures: Record<'terrain-0' | 'terrain-1' | 'twilight-pass', Picture>) {
    this.scene = this.compile(SCENE_VERT, SCENE_FRAG);
    this.shade = this.compile(CAST_VERT, SHADE_FRAG);
    this.mirror = this.compile(CAST_VERT, MIRROR_FRAG);
    this.last = this.compile(FINAL_VERT, FINAL_FRAG);
    const pass = document.createElement('canvas'), [w, h] = SHEETS['twilight-pass'];
    (pass.width = w), (pass.height = h);
    const ctx = pass.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(pictures['twilight-pass'], 0, 0);
    this.sheets = [this.texture(pictures['terrain-0']), this.texture(pictures['terrain-1']), this.texture(pictures['twilight-pass']), this.texture(paintWater(ctx.getImageData(0, 0, w, h).data), WATER.w, WATER.h)];
    this.squad = this.texture(squadTable(), 1024, 32);
    [this.land, this.alpha, this.loose, this.looseAlpha, this.index, this.full] = Array.from({ length: 6 }, () => gl.createBuffer()!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.full);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.max = 'MAX' in gl ? gl.MAX : gl.getExtension('EXT_blend_minmax')?.MAX_EXT;
  }

  private compile(vert: string, frag: string): Program {
    const { gl } = this, program = gl.createProgram()!, names = ['aPos', 'aTex', 'aHigh', 'aMove', 'aAlpha'];
    for (const [type, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text), gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Painterly shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Painterly shader: ${gl.getProgramInfoLog(program)}`);
    const found = new Map<string, WebGLUniformLocation | null>();
    return { program, at: Object.fromEntries(names.map((n) => [n, gl.getAttribLocation(program, n)])), to: (n) => { if (!found.has(n)) found.set(n, gl.getUniformLocation(program, n)); return found.get(n)!; } };
  }

  texture(from: Picture | Uint8Array | Uint8ClampedArray | null, w = 0, h = 0): WebGLTexture {
    const { gl } = this, tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + LOOSE);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (from && 'width' in from) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, from && new Uint8Array(from.buffer, from.byteOffset, from.length));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return tex;
  }

  private target(name: string, w: number, h: number) {
    const { gl } = this, had = this.targets.get(name);
    if (had && had.w >= w && had.h >= h && had.w * had.h < 4 * w * h) return had;
    if (had) gl.deleteTexture(had.tex), gl.deleteFramebuffer(had.frame);
    const round = (n: number) => Math.ceil(n / 64) * 64, tex = this.texture(null, round(w), round(h)), frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const made = { frame, tex, w: round(w), h: round(h) };
    gl.bindTexture(gl.TEXTURE_2D, this.squad); // nothing may read the picture it draws into
    this.targets.set(name, made);
    return made;
  }

  private quads(n: number) {
    const { gl } = this;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    if (n <= this.indexed) return;
    this.indexed = Math.min(16384, Math.max(n, SPRITES));
    const list = new Uint16Array(this.indexed * 6);
    for (let i = 0; i < this.indexed; i++) list.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3], i * 6);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
  }

  /** Puts a level's land in the graphics card. It stays there until the land changes. */
  setLand(slabs: readonly Slab[]) {
    const { gl } = this, order = [...slabs].sort((a, b) => (a.depth === b.depth ? 0 : a.depth - b.depth)), verts = new Float32Array(order.length * 4 * FLOATS);
    this.alphas = new Float32Array(order.length * 4).fill(1);
    (this.runs = []), this.tiles.clear(), (this.tallest = 0);
    order.forEach((s, i) => {
      const [sw, sh] = SIZES[s.sheet], sheet = SHEET_NUMBER[s.sheet];
      for (let c = 0; c < 4; c++) {
        const px = (c & 1) * s.w, py = (c >> 1) * s.h, u = (s.sx + (s.flip ? s.w - px : px)) / sw;
        verts.set([s.x + px, s.y + py, u, (s.sy + py) / sh, sheet, s.kind, s.z + s.zx * px + s.zy * py, s.lo, s.hi, s.steps ?? 0, s.phase ?? 0, PASS.size / sw], (i * 4 + c) * FLOATS);
      }
      this.tallest = Math.max(this.tallest, s.hi);
      if (s.depth > -1e9) { const on = this.tiles.get(s.tile); if (on) on.push(i); else this.tiles.set(s.tile, [i]); }
      const run = this.runs[this.runs.length - 1];
      if (run?.depth === s.depth) run.count++, (run.left = Math.min(run.left, s.x)), (run.top = Math.min(run.top, s.y)), (run.right = Math.max(run.right, s.x + s.w)), (run.bottom = Math.max(run.bottom, s.y + s.h));
      else this.runs.push({ depth: s.depth, from: i, count: 1, left: s.x, top: s.y, right: s.x + s.w, bottom: s.y + s.h });
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.land);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.alpha);
    gl.bufferData(gl.ARRAY_BUFFER, this.alphas, gl.DYNAMIC_DRAW);
  }

  /** Where puddles gather. It goes with the land; without it there are none. */
  setBasins(b: Basins, tiles: { w: number; h: number }) {
    const { gl } = this, all = new Uint8Array(b.low.length * 4);
    b.low.forEach((v, i) => { all[i * 4] = v; });
    if (this.basin) gl.deleteTexture(this.basin.tex);
    this.basin = { tex: this.texture(all, b.w, b.h), w: tiles.w * TILE, h: tiles.h * TILE };
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  /** Lets what is behind a raised tile show through. */
  fade(tile: number, a: number) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.alpha);
    for (const i of this.tiles.get(tile) ?? []) this.alphas.fill(a, i * 4, i * 4 + 4), gl.bufferSubData(gl.ARRAY_BUFFER, i * 16, this.alphas.subarray(i * 4, i * 4 + 4));
  }

  private blend(on: boolean) {
    const { gl } = this;
    gl.disable(gl.SCISSOR_TEST), gl.disable(gl.STENCIL_TEST), gl.disable(gl.DEPTH_TEST), gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    if (!on) return void gl.disable(gl.BLEND);
    gl.enable(gl.BLEND), gl.blendEquation(gl.FUNC_ADD), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Draws the shadows and the mirror image of whoever stands on screen. Call it before anything else in a frame. */
  prepare(view: View, m: Moment, casters: readonly Quad[], mirrored: readonly Quad[] = casters) {
    const { gl } = this, { angle, length, strength } = m.air.sun, s = Math.sin(angle) * length, c = Math.cos(angle) * length;
    this.lit = m.air.shade > 0.004 && strength > 0.001 && casters.length > 0;
    if (this.lit) {
      // Ground at height z looks at the plane z + z * sun further down, so the picture of it is that much larger.
      const far = this.tallest, left = Math.min(0, s * far), right = Math.max(0, s * far), at = { x: view.x + Math.floor(left), y: view.y, w: view.w + Math.ceil(right - left) + 2, h: view.h + Math.ceil(far + Math.max(0, c * far / 2)) + 2 };
      const t = this.target('shade', at.w, at.h);
      this.shadeView = { x: at.x, y: at.y, w: t.w, h: t.h };
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
      gl.viewport(0, 0, t.w, t.h);
      this.blend(true);
      gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT);
      if (this.max !== undefined) gl.blendEquation(this.max), gl.blendFunc(gl.ONE, gl.ONE); else gl.disable(gl.BLEND);
      const k = Math.cos(angle), n = Math.sin(angle);
      this.sprites(this.shade, this.shadeView, casters, (q, a, b, out) => {
        const long = b * (q.cast ? q.cast.size / 100 : 1), way = q.cast?.turn ? angle + (q.cast.turn * Math.PI) / 180 : angle, d = q.z + long; // how high the light was stopped
        out[0] = q.x + q.z * s + long * Math.sin(way) * length + a * (way === angle ? k : Math.cos(way));
        out[1] = q.y + q.z + (q.z * c + long * Math.cos(way) * length - a * (way === angle ? n : Math.sin(way))) / 2;
        return d;
      });
    }
    const t = this.target('mirror', view.w, view.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.viewport(0, t.h - view.h, view.w, view.h);
    this.blend(false);
    gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT);
    this.sprites(this.mirror, view, mirrored, (q, a, b, out) => { (out[0] = q.x + a), (out[1] = q.y + b); return q.z; });
    gl.blendEquation(gl.FUNC_ADD);
  }

  private sprites(p: Program, view: View, list: readonly Quad[], put: (q: Quad, a: number, b: number, out: number[]) => number) {
    const { gl } = this, on = [0, 0];
    gl.useProgram(p.program);
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    gl.uniform1i(p.to('uLoose'), LOOSE);
    this.quads(SPRITES);
    for (let i = 0; i < list.length;) {
      const { tex } = list[i];
      let n = 0;
      for (; i < list.length && list[i].tex === tex && n < SPRITES; i++, n++) {
        const q = list[i], k = q.scale ?? 1;
        for (let c = 0; c < 4; c++) {
          const [a, b] = turned([((c & 1) * q.w - q.ox) * k, ((c >> 1) * q.h - q.oy) * k * (q.sy ?? 1)], q.turn), high = put(q, a, -b, on), along = q.flip ? 1 - (c & 1) : c & 1;
          this.verts.set([on[0], on[1], q.u0 + (q.u1 - q.u0) * along, q.v0 + (q.v1 - q.v0) * (c >> 1), high, 0], (n * 4 + c) * 6);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.loose);
      gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, n * 24), gl.DYNAMIC_DRAW);
      this.point(p.at.aPos, 2, 24, 0), this.point(p.at.aTex, 4, 24, 8);
      gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    }
    this.release(p);
  }

  private point(at: number, size: number, stride: number, offset: number) {
    if (at < 0) return;
    this.gl.enableVertexAttribArray(at);
    this.gl.vertexAttribPointer(at, size, this.gl.FLOAT, false, stride, offset);
  }
  private release(p: Program) { for (const at of Object.values(p.at)) if (at >= 0) this.gl.disableVertexAttribArray(at); }

  /** Readies the shader of the land for a frame. After `prepare`, and with the frame's own target bound. */
  begin(view: View, m: Moment) {
    const { gl, scene: p } = this, { air } = m;
    gl.useProgram(p.program);
    ['uSheet0', 'uSheet1', 'uSheet2', 'uSheet3', 'uShade', 'uMirror', 'uLoose', 'uBasin'].forEach((n, i) => gl.uniform1i(p.to(n), i));
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    gl.uniform1f(p.to('uTime'), m.time);
    gl.uniform1f(p.to('uTick'), Math.floor(m.time * 1000 / 105) % 24);
    const mirror = this.targets.get('mirror'); // it can be larger than the view, which has its top left corner
    gl.uniform2f(p.to('uMirrorPart'), mirror ? view.w / mirror.w : 1, mirror ? view.h / mirror.h : 1);
    const { angle, length } = air.sun, s = this.shadeView;
    gl.uniform4f(p.to('uShadeAt'), s.x, s.y, s.w, s.h);
    gl.uniform2f(p.to('uSun'), Math.sin(angle) * length, Math.cos(angle) * length / 2);
    gl.uniform3f(p.to('uGain'), air.gain[0], air.gain[1], air.gain[2]);
    gl.uniform3f(p.to('uLift'), air.lift[0], air.lift[1], air.lift[2]);
    gl.uniform3f(p.to('uTint'), air.tint[0], air.tint[1], air.tint[2]);
    gl.uniform4f(p.to('uAir'), this.lit ? air.shade : 0, air.rays, air.fog, m.wet);
    gl.uniform1f(p.to('uSlope'), air.slope);
    const pool = this.basin ? m.pool : 0, [deep, pale] = air.skies;
    gl.uniform2f(p.to('uLevel'), this.basin?.w ?? 1, this.basin?.h ?? 1);
    gl.uniform4f(p.to('uRain'), m.rain, waterLine(pool), pool, m.blow);
    gl.uniform3f(p.to('uSkyDeep'), deep[0], deep[1], deep[2]), gl.uniform3f(p.to('uSkyPale'), pale[0], pale[1], pale[2]);
    const middle = { x: view.x + view.w / 2, y: view.y + view.h / 2 }, near = <T extends { x: number; y: number }>(list: readonly T[], most: number) => (list.length <= most ? list : [...list].sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y)).slice(0, most));
    const seen = (a: AirSpot) => a.on && a.power > 0 && AIR[a.kind].zone >= 0 && Math.abs(a.x - middle.x) < view.w / 2 + 3 * a.radius && Math.abs(a.y - middle.y) < view.h / 2 + 2.2 * a.radius;
    const zone = new Float32Array(ZONES * 4), is = new Float32Array(ZONES * 2);
    near(m.zones.filter(seen), ZONES).forEach((a, i) => (zone.set([a.x, a.y, a.radius, a.power / 100], i * 4), is.set([AIR[a.kind].zone, a.seed * 1.7], i * 2)));
    gl.uniform4fv(p.to('uZone[0]'), zone), gl.uniform2fv(p.to('uZoneIs[0]'), is);
    const lamp = new Float32Array(LAMPS * 4), lampIs = new Float32Array(LAMPS * 4);
    near(m.lamps.filter((l) => l.power > 0.004), LAMPS).forEach((l, i) => (lamp.set([l.x, l.y + l.z, l.reach, l.power], i * 4), lampIs.set([(l.colour >> 16) / 255, ((l.colour >> 8) & 255) / 255, (l.colour & 255) / 255, l.z + l.height], i * 4)));
    gl.uniform4fv(p.to('uLamp[0]'), lamp), gl.uniform4fv(p.to('uLampIs[0]'), lampIs);
    const ring = new Float32Array(RINGS * 4);
    near(m.rings.filter((r) => r.strength > 0), RINGS).forEach((r, i) => ring.set([r.x, r.y, r.r, r.strength], i * 4));
    gl.uniform4fv(p.to('uRing[0]'), ring);
  }

  private ready() {
    const { gl } = this;
    gl.useProgram(this.scene.program);
    this.blend(true);
    this.sheets.forEach((t, i) => (gl.activeTexture(gl.TEXTURE0 + i), gl.bindTexture(gl.TEXTURE_2D, t)));
    (['shade', 'mirror'] as const).forEach((n, i) => (gl.activeTexture(gl.TEXTURE0 + 4 + i), gl.bindTexture(gl.TEXTURE_2D, this.targets.get(n)?.tex ?? this.squad)));
    gl.activeTexture(gl.TEXTURE0 + BASIN), gl.bindTexture(gl.TEXTURE_2D, this.basin?.tex ?? this.squad);
  }
  private points(buffer: WebGLBuffer, alpha: WebGLBuffer, from: number) {
    const { gl } = this, { at } = this.scene, wide = FLOATS * 4, start = from * 4 * wide;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    this.point(at.aPos, 2, wide, start), this.point(at.aTex, 4, wide, start + 8), this.point(at.aHigh, 3, wide, start + 24), this.point(at.aMove, 3, wide, start + 36);
    gl.bindBuffer(gl.ARRAY_BUFFER, alpha);
    this.point(at.aAlpha, 1, 4, from * 16);
  }

  /** Draws `count` slabs, as `runs` counts them. */
  drawLand(from: number, count: number) {
    if (!count) return;
    const { gl } = this;
    this.ready();
    for (let n = from; n < from + count; n += 8192) {
      const now = Math.min(8192, from + count - n);
      this.quads(now), this.points(this.land, this.alpha, n);
      gl.drawElements(gl.TRIANGLES, now * 6, gl.UNSIGNED_SHORT, 0);
    }
    this.release(this.scene);
  }

  /** Draws pictures that stand on the land, in this order. The game has its own sprites for them. */
  drawSprites(list: readonly Quad[], from = 0, to = list.length) {
    const { gl, verts, fades } = this;
    if (from >= to) return;
    this.ready();
    this.quads(SPRITES);
    for (let i = from; i < to;) {
      const { tex } = list[i];
      let n = 0;
      for (; i < to && list[i].tex === tex && n < SPRITES; i++, n++) {
        const q = list[i], k = q.scale ?? 1, left = Math.round(q.x - q.ox * k), top = Math.round(q.y - q.oy * k * (q.sy ?? 1));
        for (let c = 0; c < 4; c++) {
          const along = q.flip ? 1 - (c & 1) : c & 1, [a, b] = turned([left - q.x + (c & 1) * q.w * k, top - q.y + (c >> 1) * q.h * k * (q.sy ?? 1)], q.turn);
          verts.set([q.x + a, q.y + b, q.u0 + (q.u1 - q.u0) * along, q.v0 + (q.v1 - q.v0) * (c >> 1), 4, 0, 0, 0, 0, 0, 0, 0], (n * 4 + c) * FLOATS);
          fades[n * 4 + c] = q.alpha ?? 1;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.loose), gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, n * 4 * FLOATS), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.looseAlpha), gl.bufferData(gl.ARRAY_BUFFER, fades.subarray(0, n * 4), gl.DYNAMIC_DRAW);
      this.points(this.loose, this.looseAlpha, 0);
      gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    }
    this.release(this.scene);
  }

  /**
   * Draws the land and what stands on it, back to front, from depth `from` up to `to`. `keys`: the depth of each quad, in
   * order. The game calls it once for what lies between two of its own sprites, the editor once for everything.
   */
  drawSorted(view: View, list: readonly Quad[], keys: readonly number[], from = -Infinity, to = Infinity) {
    let n = 0, first = 0, count = 0;
    while (n < keys.length && keys[n] < from) n++;
    const flush = () => { if (count) this.drawLand(first, count); count = 0; };
    const upTo = (key: number) => { let next = n; while (next < keys.length && keys[next] < key) next++; if (next > n) flush(), this.drawSprites(list, n, next), (n = next); };
    for (const run of this.runs) {
      if (run.depth < from) continue;
      if (run.depth >= to) break;
      if (run.right < view.x || run.left > view.x + view.w || run.bottom < view.y || run.top > view.y + view.h) continue;
      upTo(run.depth);
      if (count && first + count !== run.from) flush();
      if (!count) first = run.from;
      count += run.count;
    }
    flush(), upTo(to);
  }

  /** One px of each Squad 64 colour, side by side, for the small things that fly about. */
  dot(d: Dot): Quad {
    this.colours ??= this.texture(new Uint8Array(SQUAD_64.flatMap((c) => [...[1, 3, 5].map((i) => parseInt(c.replace(/^#?/, '#').slice(i, i + 2), 16)), 255])), SQUAD_64.length, 1);
    const u = (d.c + 0.5) / SQUAD_64.length;
    return { tex: this.colours, u0: u, v0: 0.5, u1: u, v1: 0.5, w: d.w, h: d.h, ox: 0, oy: 0, x: Math.round(d.x), y: Math.round(d.y), z: 0, alpha: d.a };
  }

  // ---------- the editor's own canvas ----------

  /** Everything after this goes into a picture that `finish` puts on the canvas. */
  open(view: View, back: readonly [number, number, number]) {
    const { gl } = this, t = this.target('scene', view.w, view.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.viewport(0, t.h - view.h, view.w, view.h);
    gl.clearColor(back[0], back[1], back[2], 1), gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** `plain`: without the Squad 64 step. */
  finish(view: View, plain: boolean) {
    const { gl, last: p } = this, t = this.targets.get('scene')!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, view.w, view.h);
    this.blend(false);
    gl.useProgram(p.program);
    gl.uniform1i(p.to('uLoose'), LOOSE), gl.uniform1i(p.to('uSquad'), SQUAD), gl.uniform1f(p.to('uPlain'), plain ? 1 : 0);
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    gl.uniform4f(p.to('uPart'), view.w / t.w, view.h / t.h, 0, 1 - view.h / t.h);
    gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.activeTexture(gl.TEXTURE0 + SQUAD), gl.bindTexture(gl.TEXTURE_2D, this.squad);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.full);
    this.point(p.at.aPos, 2, 8, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, this.squad); // the next frame draws into the other one
    this.release(p);
  }

  destroy() {
    const { gl } = this;
    for (const t of this.targets.values()) gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.frame);
    for (const t of [...this.sheets, this.squad, ...(this.colours ? [this.colours] : []), ...(this.basin ? [this.basin.tex] : [])]) gl.deleteTexture(t);
    for (const b of [this.land, this.alpha, this.loose, this.looseAlpha, this.index, this.full]) gl.deleteBuffer(b);
    for (const p of [this.scene, this.shade, this.mirror, this.last]) gl.deleteProgram(p.program);
  }
}
