// The Painterly picture from far away. Much of a big level is on screen then, and nobody can see a leaf move. So the level is
// painted once in squares that stay on the graphics card: moving and zooming only lays them side by side, and a change paints the
// few squares it touches again. Until a square is painted, plain colours stand in for it (small.ts). Nothing is ever read back
// from the graphics card: that is what makes such a picture slow.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP } from '../world/iso';
import { MAX_HEIGHT, type Level, type Thing } from '../world/levelFile';
import { rectAt, type Rect } from '../world/near';
import type { Program, Stage, View } from '../world/painterly/stage';
import { lookOf, numberOf, type Places } from './places';
import { smallOf, type Colours } from './small';

const SIDE = 512, WIDE = 2 ** 20; // px of the level: a square. A power of two, so it can be made smaller by the graphics card
const MOVING = 1, RESTING = 4, FRAME = 6; // squares a frame may paint while the view moves and while it rests, and the ms it may take
const MOST = 20e6; // px of kept squares, about a hundred MB on the graphics card

const VERT = `
attribute vec2 aPos;
uniform vec2 uFrom, uAcross, uDown;
uniform float uUp;
varying vec2 vUv;
void main() { vUv = vec2(aPos.x, mix(aPos.y, 1.0 - aPos.y, uUp)); gl_Position = vec4(uFrom + aPos.x * uAcross + aPos.y * uDown, 0.0, 1.0); }`;
const FRAG = `
precision mediump float;
uniform sampler2D uPic;
uniform vec3 uGain;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(uPic, vUv).rgb * uGain, 1.0); }`;

interface Square { mark: number; light: number; tex: WebGLTexture; side: number; k: number; used: number }
/** Paints this part of a level, one px for each px of the level, in the frame that is given. */
export type Paint = (part: View, l: Level, places: Places, onto: WebGLFramebuffer) => void;

export class FarPicture {
  private readonly squares = new Map<number, Square>();
  private readonly gl: WebGLRenderingContext;
  private readonly program: Program;
  private readonly corners: WebGLBuffer;
  private readonly frame: WebGLFramebuffer;
  private readonly whole: WebGLTexture; // a square in full, before it is made smaller
  private under?: { tex: WebGLTexture; w: number; h: number }; // the plain colours
  private known = ''; // what they are of
  private made = 0;
  private count = 0;

  constructor(private readonly stage: Stage, private readonly paint: Paint) {
    const gl = (this.gl = stage.gl as WebGLRenderingContext);
    this.program = stage.compile(VERT, FRAG), (this.corners = gl.createBuffer()!), (this.frame = gl.createFramebuffer()!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners), gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.whole = stage.texture(null, SIDE, SIDE);
  }

  /** The art changed: everything is painted anew. */
  forget() { for (const q of this.squares.values()) this.gl.deleteTexture(q.tex); this.squares.clear(), (this.known = ''); }

  /**
   * Draws the level on a canvas of this size. `key`: the version of the level, `light`: what else it is painted by, `moving`:
   * the view is moving, so little time goes to new squares, `hand`: light or air that is held, and how far it reaches. `same`: what
   * changed since the last time was only a part of the level, however wide. True while there is more to paint.
   */
  draw(size: { width: number; height: number }, l: Level, places: Places, key: string, light: string, origin: Vec, scale: number, colours: () => Colours, gain: readonly number[], moving: boolean, hand?: { t: Thing; x: number; y: number; reach: number }, same = false): boolean {
    const { gl, squares } = this, { w, h } = l.grid, began = performance.now(), view: View = { x: -origin.x / scale, y: -origin.y / scale, w: size.width / scale, h: size.height / scale };
    if (this.under && (this.under.w !== w || this.under.h !== h)) this.forget();
    this.count++;
    const lit = numberOf(light), shown = shownIn(view, w, h);
    const markOf = (r: Rect) => Math.imul(places.mark(r) ^ lit, 16777619) ^ (hand && hand.x + hand.reach > r.left && hand.x - hand.reach < r.right && hand.y + hand.reach > r.top && hand.y - hand.reach < r.bottom ? lookOf(hand.t) : 0);
    let k = 1;
    while (k / 2 >= scale && k > 1 / 32) k /= 2;
    // Another landscape altogether, not a change here and there: the old squares would only mislead.
    const old = same ? [] : shown.flatMap(({ i, j, r }) => { const q = squares.get(j * WIDE + i); return q && q.light === lit && q.mark !== markOf(r) ? [j * WIDE + i] : []; });
    const replaced = old.length > 12 && old.length * 2 > shown.length;
    if (replaced) for (const key of old) gl.deleteTexture(squares.get(key)!.tex), squares.delete(key);
    const todo: { i: number; j: number; mark: number; far: number }[] = [];
    for (const { i, j, r } of shown) {
      const mark = markOf(r), had = squares.get(j * WIDE + i);
      if (had) had.used = this.count;
      if (!had || had.mark !== mark || had.k < k) todo.push({ i, j, mark, far: (had && had.mark !== mark ? 0 : had ? 2e9 : 1e9) + Math.hypot(r.left + SIDE / 2 - view.x - view.w / 2, r.top + SIDE / 2 - view.y - view.h / 2) });
    }
    // What was changed comes first: that is where whoever builds is looking. Then what is missing, from the middle of the view, and
    // last what is there but not sharp enough.
    todo.sort((a, b) => a.far - b.far);
    let n = 0;
    for (const { i, j, mark } of todo) {
      if (n >= (moving ? MOVING : RESTING) || (n && performance.now() - began > FRAME)) break;
      n++, this.make(l, places, i, j, k, mark, lit);
    }
    // Only where a square is missing do the plain colours show.
    if (shown.some(({ i, j }) => !squares.has(j * WIDE + i)) && (!this.under || !this.known || replaced || (!moving && this.known !== key && began - this.made > 500))) this.plain(l, colours()), (this.known = key), (this.made = began);

    const { canvas } = gl;
    if (canvas.width !== size.width || canvas.height !== size.height) (canvas.width = size.width), (canvas.height = size.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null), gl.viewport(0, 0, size.width, size.height);
    gl.clearColor(5 / 255, 2 / 255, 25 / 255, 1), gl.clear(gl.COLOR_BUFFER_BIT);
    this.ready();
    // One px a tile, laid down as the tiles lie, in about the light of the hour. The plants on it take some of its colour away.
    if (this.under && shown.some(({ i, j }) => !squares.has(j * WIDE + i))) {
      const grey = (gain[0] + gain[1] + gain[2]) / 3, a = TILE * scale;
      gl.uniform3f(this.program.to('uGain'), (gain[0] + 2 * grey) / 3, (gain[1] + 2 * grey) / 3, (gain[2] + 2 * grey) / 3);
      this.lay(this.under.tex, size, origin.x, origin.y, a * w, (a * w) / 2, -a * h, (a * h) / 2, 0);
    }
    gl.uniform3f(this.program.to('uGain'), 1, 1, 1);
    for (const { i, j } of shown) {
      const q = squares.get(j * WIDE + i);
      if (!q) continue;
      const x = Math.round(origin.x + i * SIDE * scale), y = Math.round(origin.y + j * SIDE * scale), x1 = Math.round(origin.x + (i + 1) * SIDE * scale), y1 = Math.round(origin.y + (j + 1) * SIDE * scale);
      if (x1 > 0 && y1 > 0 && x < size.width && y < size.height) this.lay(q.tex, size, x, y, x1 - x, 0, 0, y1 - y, 1);
    }
    this.stage.release(this.program);
    this.tidy();
    return n < todo.length;
  }

  /** Works out beforehand what the first look from far away needs. For a moment when nothing moves. */
  warm(l: Level, places: Places, key: string, colours: () => Colours) {
    places.mark({ left: 0, top: 0, right: 1, bottom: 1 });
    if (!this.known) this.plain(l, colours()), (this.known = key), (this.made = performance.now());
  }

  private ready() {
    const { gl, program: p } = this;
    gl.disable(gl.BLEND), gl.useProgram(p.program), gl.activeTexture(gl.TEXTURE0), gl.uniform1i(p.to('uPic'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners), this.stage.point(p.at.aPos, 2, 8, 0);
  }
  /** One picture, from this point of the canvas: so far across, so far down. `up`: its first row is the lowest. */
  private lay(tex: WebGLTexture, { width: w, height: h }: { width: number; height: number }, x: number, y: number, ax: number, ay: number, dx: number, dy: number, up: number) {
    const { gl, program: p } = this;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform2f(p.to('uFrom'), (2 * x) / w - 1, 1 - (2 * y) / h), gl.uniform2f(p.to('uAcross'), (2 * ax) / w, (-2 * ay) / h), gl.uniform2f(p.to('uDown'), (2 * dx) / w, (-2 * dy) / h), gl.uniform1f(p.to('uUp'), up);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  private onto(tex: WebGLTexture) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); }
  /** Smaller and smaller copies of a picture, for when it is seen from further away. */
  private smaller(tex: WebGLTexture, min: number) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0), gl.bindTexture(gl.TEXTURE_2D, tex), gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  private make(l: Level, places: Places, i: number, j: number, k: number, mark: number, light: number) {
    const { gl, squares, whole } = this, key = j * WIDE + i, side = SIDE * k;
    let q = squares.get(key);
    if (q && q.side !== side) gl.deleteTexture(q.tex), (q = undefined);
    q ??= { mark, light, tex: this.stage.texture(null, side, side), side, k, used: this.count };
    this.onto(k === 1 ? q.tex : whole);
    this.paint({ x: i * SIDE, y: j * SIDE, w: SIDE, h: SIDE }, l, places, this.frame);
    if (k < 1) {
      this.smaller(whole, gl.LINEAR_MIPMAP_NEAREST), this.onto(q.tex);
      gl.viewport(0, 0, side, side), this.ready(), gl.uniform3f(this.program.to('uGain'), 1, 1, 1);
      this.lay(whole, { width: side, height: side }, 0, 0, side, 0, 0, side, 1), this.stage.release(this.program);
    }
    this.smaller(q.tex, gl.LINEAR_MIPMAP_LINEAR);
    (q.mark = mark), (q.light = light), squares.set(key, q);
  }

  private plain(l: Level, colours: Colours) {
    if (this.under) this.gl.deleteTexture(this.under.tex);
    const pic = smallOf(l, colours), { gl } = this;
    this.under = { tex: this.stage.texture(pic), w: pic.width, h: pic.height };
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
  }

  /** Lets go of the squares that were not on screen for the longest time. */
  private tidy() {
    let px = 0;
    for (const q of this.squares.values()) px += q.side ** 2;
    if (px <= MOST) return;
    for (const [key, q] of [...this.squares].sort((a, b) => a[1].used - b[1].used)) {
      if (px <= MOST || q.used === this.count) return;
      (px -= q.side ** 2), this.gl.deleteTexture(q.tex), this.squares.delete(key);
    }
  }
}

/** The squares in this view. */
function shownIn(view: View, w: number, h: number) {
  const out: { i: number; j: number; r: Rect }[] = [];
  const left = Math.max(view.x, -h * TILE - 140), right = Math.min(view.x + view.w, w * TILE + 140), top = Math.max(view.y, -(MAX_HEIGHT + 1) * STEP - 140), low = Math.min(view.y + view.h, ((w + h) * TILE) / 2 + STEP);
  for (let j = Math.floor(top / SIDE); j * SIDE < low; j++) for (let i = Math.floor(left / SIDE); i * SIDE < right; i++) {
    const r = rectAt({ x: i * SIDE, y: j * SIDE, w: SIDE, h: SIDE });
    if (onLevel(r, w, h)) out.push({ i, j, r });
  }
  return out;
}

/** Whether any of the level, or a tree on its edge, can be in this part of the screen. */
export function onLevel(r: Rect, w: number, h: number): boolean {
  const l = r.left - 140, t = r.top - 20, rt = r.right + 140, b = r.bottom + (MAX_HEIGHT + 1) * STEP + 140;
  // The level is a diamond: each corner of the part must not lie wholly on the outer side of one of its edges.
  return 2 * b + rt > 0 && 2 * b - l > 0 && 2 * t + l < 2 * w * TILE && 2 * t - rt < 2 * h * TILE && project(0, 0).y < b;
}
