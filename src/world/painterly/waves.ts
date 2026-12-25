// The ripples on clear water: a sheet of water that the graphics card moves thirty times a second. What lands on it pushes it
// down, and from there rings run out, cross each other, slow down where it is shallow and turn back from the shore. No Phaser.

import { STEP, type IsoGrid } from '../iso';
import { TILE } from '../constants';
import type { Box } from './land';
import { DEEPEST, DRY } from './shores';
import type { Program, View } from './stage';

/** Something that hits the water: where in the level, in px, how wide it is and how hard it hits. */
export interface Hit { u: number; v: number; r: number; push: number }

/** A piece of the level with water in it, `PIECE` px along a side, from its north corner. Only these are moved. */
export interface Wet { u: number; v: number; z: number }
const PIECE = 8 * TILE;
export function wetIn(g: IsoGrid, { x0, y0, x1, y1 }: Box): Wet[] {
  const out = new Map<number, Wet>();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const t = g.tiles[y * g.w + x], k = (y >> 3) * 65536 + (x >> 3), had = out.get(k);
    if (!t.water && t.ground !== 'bridge') continue;
    if (had) had.z = Math.max(had.z, t.h * STEP); else out.set(k, { u: (x >> 3) * PIECE, v: (y >> 3) * PIECE, z: t.h * STEP });
  }
  return [...out.values()];
}

const CELL = 2, RATE = 30; // px of the level to a number, and steps a second
const MOST = 4, HITS = 600; // steps and hits in one frame
const REST = 8; // s after the last hit when the water lies still, and costs nothing
const EDGE = 48; // px outside the view where the water comes to rest

const MOVE_VERT = `
attribute vec2 aPos; // 0 to 1 across the sheet
varying vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0); }`;
// Red is how high the water stands, green how high it stood a step ago, blue and alpha how it slopes along the two sides of the level.
const MOVE_FRAG = `
precision highp float;
uniform sampler2D uWas, uBasin;
uniform vec4 uAround; // the middle of what is in view, how far it goes, and px across the sheet
uniform vec2 uLevel;
varying vec2 vUv;
float deep(vec2 w) { return texture2D(uBasin, w / uLevel).r * ${DEEPEST + DRY}.0 - ${DRY}.0 - 1.6; }
void main() {
  vec2 w = vUv * uAround.w;
  w += uAround.w * floor((uAround.xy - w) / uAround.w + 0.5); // the sheet goes round: each number is for the nearest such spot
  vec2 far = abs(w - uAround.xy);
  float out_ = max(far.x, far.y), here = deep(w);
  if (here < 0.0 || out_ > uAround.z) { gl_FragColor = vec4(0.0); return; }
  vec2 e = vec2(${CELL}.0, 0.0);
  float px = 1.0 / uAround.w;
  vec4 was = texture2D(uWas, vUv);
  // The shore gives a wave back: beyond it the water would stand as high as here.
  float l = texture2D(uWas, vUv - e.xy * px).r, r = texture2D(uWas, vUv + e.xy * px).r, t = texture2D(uWas, vUv - e.yx * px).r, b = texture2D(uWas, vUv + e.yx * px).r;
  if (here < 6.0) {
    if (deep(w - e.xy) < 0.0) l = was.r;
    if (deep(w + e.xy) < 0.0) r = was.r;
    if (deep(w - e.yx) < 0.0) t = was.r;
    if (deep(w + e.yx) < 0.0) b = was.r;
  }
  float speed = mix(0.09, 0.2, smoothstep(0.0, 18.0, here)), keep = mix(0.92, 0.955, smoothstep(0.0, 10.0, here)) * smoothstep(uAround.z, uAround.z - 32.0, out_);
  float next = (was.r + (was.r - was.g) * keep + speed * (l + r + t + b - 4.0 * was.r)) * 0.997;
  gl_FragColor = vec4(clamp(next, -4.0, 4.0), was.r, r - l, b - t);
}`;
const HIT_VERT = `
attribute vec4 aTex; // where, how wide, how hard
uniform float uSize;
varying float vPush;
void main() {
  vPush = aTex.w;
  gl_Position = vec4(fract(aTex.xy / uSize) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = max(3.0, aTex.z * ${(4 / CELL).toFixed(1)});
}`;
const HIT_FRAG = `
precision highp float;
varying float vPush;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float far = dot(d, d);
  gl_FragColor = vec4(-vPush * (1.0 - 2.0 * far) * exp(-2.5 * far) * step(far, 1.0), 0.0, 0.0, 0.0); // as much goes up round it as down in it
}`;

type Sheet = { tex: WebGLTexture; frame: WebGLFramebuffer };
/** What `Waves` needs of the stage. */
interface Stand { gl: WebGLRenderingContext | WebGL2RenderingContext; compile(vert: string, frag: string): Program; point(at: number, size: number, stride: number, offset: number): void; release(p: Program): void }

export class Waves {
  private readonly half: number | undefined; // the kind of number the sheet holds. Without it the water only moves by itself
  private readonly move?: Program;
  private readonly push?: Program;
  private readonly spots: WebGLBuffer;
  private readonly data = new Float32Array(HITS * 4);
  private sheets: Sheet[] = [];
  private size = 0; // px of the level across the sheet
  private last = 0;
  private stirred = -Infinity; // when something last hit it
  private moving = new Map<number, string>(); // place on the sheet → the piece of the level that is there now
  private readonly quads = new Float32Array(256 * 12);
  private had?: readonly Hit[]; // a game that stands still shows the same moment again

  constructor(private readonly on: Stand) {
    const { gl } = on, half = gl.getExtension('OES_texture_half_float');
    this.spots = gl.createBuffer()!;
    if (!half || !gl.getExtension('OES_texture_half_float_linear') || !gl.getExtension('EXT_color_buffer_half_float')) return;
    (this.half = half.HALF_FLOAT_OES), (this.move = on.compile(MOVE_VERT, MOVE_FRAG)), (this.push = on.compile(HIT_VERT, HIT_FRAG));
  }

  /** The sheet as it is now, and how many px of the level it goes on for before it goes round. */
  get now(): { tex: WebGLTexture; size: number } | undefined { return this.sheets.length ? { tex: this.sheets[0].tex, size: this.size } : undefined; }

  /** Lets time go by until `time`. `tallest`: how high the land in view goes. `wet`: where there is water near the view. */
  step(view: View, time: number, hits: readonly Hit[], tallest: number, basin: WebGLTexture, level: number, wet: readonly Wet[]) {
    const { on, move, push } = this, { gl } = on, fresh = hits !== this.had && hits.length > 0;
    if (!move || !push) return;
    this.had = hits;
    const y = view.y + (view.h + tallest) / 2, x = (view.x + view.w / 2) / 2, far = (view.h + tallest) / 2 + view.w / 4 + EDGE, cells = 2 * far > 512 * CELL ? 1024 : 512;
    if (this.size !== cells * CELL) this.fresh(cells);
    if (!this.sheets.length) return;
    // Each piece has its own place on the sheet. One that comes into view there finds still water.
    const across = this.size / PIECE, now = new Map<number, string>(), half = Math.min(far, this.size / 2);
    let n = 0;
    for (const w of wet) {
      if (w.u - w.v - PIECE > view.x + view.w + EDGE || w.u - w.v + PIECE < view.x - EDGE || (w.u + w.v) / 2 - w.z > view.y + view.h + EDGE || (w.u + w.v) / 2 + PIECE < view.y - EDGE || Math.abs(w.u + PIECE / 2 - y - x) > half || Math.abs(w.v + PIECE / 2 - y + x) > half) continue;
      const i = (w.u / PIECE) % across, j = (w.v / PIECE) % across, k = j * across + i, name = `${w.u},${w.v}`;
      if (now.has(k) || n >= 256) continue;
      now.set(k, name);
      if (this.moving.get(k) !== name) this.still(i, j);
      const [l, t, r, b] = [i / across, j / across, (i + 1) / across, (j + 1) / across];
      this.quads.set([l, t, r, t, l, b, l, b, r, t, r, b], n++ * 12);
    }
    for (const k of this.moving.keys()) if (!now.has(k)) this.still(k % across, Math.floor(k / across)); // nothing reads what is left behind
    this.moving = now;
    if (fresh) this.stirred = time;
    if (time - this.stirred > REST || time < this.stirred) { this.last = time; return; }
    const past = time - this.last, steps = past < 0 || past > 1 ? 1 : Math.min(MOST, Math.floor(past * RATE));
    if (!steps) { if (fresh) this.hit(hits); return; }
    this.last = past < 0 || past * RATE > MOST ? time : this.last + steps / RATE;
    gl.disable(gl.BLEND), gl.viewport(0, 0, cells, cells);
    gl.useProgram(move.program);
    gl.uniform1i(move.to('uWas'), 0), gl.uniform1i(move.to('uBasin'), 1);
    gl.uniform4f(move.to('uAround'), y + x, y - x, half, this.size), gl.uniform2f(move.to('uLevel'), level, level);
    gl.activeTexture(gl.TEXTURE1), gl.bindTexture(gl.TEXTURE_2D, basin);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spots), gl.bufferData(gl.ARRAY_BUFFER, this.quads.subarray(0, n * 12), gl.DYNAMIC_DRAW), on.point(move.at.aPos, 2, 8, 0);
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < steps; i++) {
      gl.bindTexture(gl.TEXTURE_2D, this.sheets[0].tex), gl.bindFramebuffer(gl.FRAMEBUFFER, this.sheets[1].frame);
      gl.drawArrays(gl.TRIANGLES, 0, n * 6);
      this.sheets.reverse();
    }
    on.release(move);
    if (fresh) this.hit(hits);
  }

  private still(i: number, j: number) {
    const { gl } = this.on, side = PIECE / CELL;
    gl.enable(gl.SCISSOR_TEST), gl.scissor(i * side, j * side, side, side), gl.clearColor(0, 0, 0, 0);
    for (const s of this.sheets) gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame), gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
  }

  private hit(hits: readonly Hit[]) {
    const { on, push: p, data } = this, { gl } = on, n = Math.min(HITS, hits.length), cells = this.size / CELL;
    for (let i = 0; i < n; i++) { const h = hits[i]; (data[i * 4] = h.u), (data[i * 4 + 1] = h.v), (data[i * 4 + 2] = h.r), (data[i * 4 + 3] = h.push); }
    gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sheets[0].frame), gl.viewport(0, 0, cells, cells);
    gl.useProgram(p!.program), gl.uniform1f(p!.to('uSize'), this.size);
    gl.enable(gl.BLEND), gl.blendEquation(gl.FUNC_ADD), gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spots), gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 4), gl.DYNAMIC_DRAW);
    on.point(p!.at.aTex, 4, 16, 0);
    gl.drawArrays(gl.POINTS, 0, n);
    on.release(p!);
  }

  /** Still water, on a sheet of so many numbers across. */
  private fresh(cells: number) {
    const { gl } = this.on;
    this.moving.clear(), this.drop(), (this.size = cells * CELL);
    for (let i = 0; i < 2; i++) {
      const tex = gl.createTexture()!, frame = gl.createFramebuffer()!;
      gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cells, cells, 0, gl.RGBA, this.half!, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.sheets.push({ tex, frame });
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return this.drop();
      gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
  private drop() { const { gl } = this.on; for (const s of this.sheets) gl.deleteTexture(s.tex), gl.deleteFramebuffer(s.frame); this.sheets = []; }
  destroy() { const { gl } = this.on; this.drop(), gl.deleteBuffer(this.spots); for (const p of [this.move, this.push]) if (p) gl.deleteProgram(p.program); }
}
