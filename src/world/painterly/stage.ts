// Draws the Painterly Twilight with WebGL. The level editor gives it a canvas of its own (editor/painterlyPicture.ts), and
// the game lets it draw between its own sprites (painterlyView.ts): the same shaders and numbers, so both look the same.
// It draws the land, the shadows on it and what the water mirrors. No Phaser.

import { turned } from './turn';
import { AIR, type AirSpot } from './air';
import { ALIVE, CAST_VERT, CROWN_FRAG, FINAL_FRAG, FINAL_VERT, MIRROR_FRAG, RINGS, VEIL_FRAG, SCENE_FRAG, SCENE_VERT, SHADE_FRAG, ZONES } from './glsl';
import { PASS, SHEETS, SQUAD_64 } from './pack';
import { GAP, PER_TILE, waterLine } from './puddles';
import { CELLS, LampMap } from './lampMap';
import { NONE, type Cover } from './cover';
import { EVEN, TRACK, type Tracks } from './tracks';
import { SQUARE, squaresIn, WET, type Box, type Land } from './land';
import type { Air } from './sky';
import { rippling, waterWay } from './river';
import { FLAT, LIT as BRIGHT, spanOf, type LandSheet, type Slab } from './slabs';
import { flowOf, stones } from './flow';
import { sameWater } from './waters';
import { goOn, finish, type Slices } from '../../slices';
import { Waves, wetIn, type Hit, type Wet } from './waves';

export interface View { x: number; y: number; w: number; h: number } // whole px of the level that are on screen
export interface PoolOfLight { x: number; y: number; z: number; reach: number; power: number; colour: number; height: number; /** Px round it where snow melts, at any hour. */ melts?: number } // foot in projected px
export interface Ring { x: number; y: number; r: number; strength: number }
export interface Moment { time: number; air: Air; wet: number; /** How hard it rains, how full the puddles are and how hard it blows, 0 to 1. */ rain: number; pool: number; blow: number; /** How far the rivers have risen after rain, 0 to 1. */ swell?: number; zones: readonly AirSpot[]; lamps: readonly PoolOfLight[]; /** How brightly painted windows and flames shine. */ glow: number; rings: readonly Ring[]; /** What has hit the water since the last frame, and which way the wind blows, -1 to the left and 1 to the right. Without it, clear water has no ripples. */ hits?: readonly Hit[]; lean?: number; /** The snow of the whole level. What was painted lies there without it. */ snow?: Cover; /** All water is frozen that has nothing else painted on it. */ ice?: boolean }
/** Part of a texture that stands with its foot (ox, oy) at a projected point, on ground of height z. */
export interface Quad { tex: WebGLTexture; u0: number; v0: number; u1: number; v1: number; w: number; h: number; ox: number; oy: number; x: number; y: number; z: number; scale?: number; sy?: number; /** Px its top leans to the right. The foot stays, and in between it bends. */ bow?: number; flip?: boolean; /** Degrees round (x, y), with the clock. */ turn?: number; /** It lies between whole px, as a part of something that bends does. */ exact?: boolean; alpha?: number; /** How the light falls on it. Without it, it keeps its own colours. */ takes?: Takes; /** Its shadow, when not the usual: how long in per cent, and turned so many degrees. */ cast?: { size: number; turn: number }; /** Px its crown reaches to each side, which keeps snow off the ground. */ crown?: number; /** Px to each side that it stops the wind, so that snow piles up behind it. */ stops?: number }
/** `stands`: as everything does. `shines`: its windows and flames glow in the dark. `lives`: someone, who never gets so dark that one loses sight of them. */
export const TAKES = { stands: 5, shines: 6, lives: 7 } as const;
export type Takes = keyof typeof TAKES;
/** A small rectangle in a Squad 64 colour. */
export interface Dot { x: number; y: number; w: number; h: number; c: number; a: number }
/** Slabs that lie at one depth, one after the other in the buffer. The flat ground (depth FLAT) is drawn square by square instead. */
export interface Run { depth: number; from: number; count: number; left: number; top: number; right: number; bottom: number }

const SHEET_NUMBER: Record<LandSheet, number> = { 'terrain-0': 0, 'terrain-1': 1, 'twilight-pass': 2, water: 3 };
const DIAMOND = [[0, 0.5], [0.5, 0], [0.5, 1], [1, 0.5]], BETWEEN = [[0, 2], [0, 1], [2, 3], [1, 3]]; // the corners of the picture that each of them is between
const FLOATS = 12, SPRITES = 512;
/**
 * Where a bent picture is cut, as shares of the way from its foot to its top. Each piece leans in a straight line, which moves
 * every row by whole px, as each px of the screen takes the px of the picture it lies in. Three of them pass for a curve.
 */
const BEND = [1, 0.62, 0.32, 0], TIE = 0.013, LOW = 26; // TIE: px, so that no row lies right between two. LOW: px high, and small enough for one piece
/** How many pieces it is drawn in. Most plants in view are small, or stand still. */
const piecesOf = (q: Quad) => (q.bow && q.oy > LOW ? BEND.length - 1 : 1);
/** Where piece `i` of `n` begins, in rows from the top, and how far it leans there. */
const row = (q: Quad, i: number, n: number) => (i === 0 ? 0 : i === n ? q.h : Math.round(q.oy * (1 - BEND[i])));
const lean = (q: Quad, i: number, n: number) => (!q.bow || i === n ? 0 : q.bow * BEND[i] ** 2 + TIE);
/** One square of the land, as the graphics card has it. */
interface Square { mark: number; flat?: WebGLBuffer; count: number; /** What is raised, from the back: `verts` is all of it in one, `depth` and `tile` go slab by slab. */ verts: Float32Array; slabs: Slab[]; tallest: number }
/** The puddle map goes round: a square lies at the same place in it as the one so many squares further on. */
const ROUND = 16, POOLS = ROUND * SQUARE * PER_TILE;
const KEEP = 160; // squares the graphics card remembers
const SOON = 256, FRAME = 5; // px outside the view that are made ready, and ms a frame that puddles may take
const WALKED = 4; // squares of tracks along a side of their texture, which goes round like the puddle map
const LOOSE = 6, SQUAD = 7, BASIN = 7, LIT = 8, HIGH = 9, WAVES = 10, NOISE = 11, FLOW = 12, COAT = 13, CROWNS = 14, TROD = 15; // the land needs no colours, and the last pass no puddles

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
export type Program = { program: WebGLProgram; at: Record<string, number>; to: (name: string) => WebGLUniformLocation | null };

export class Stage {
  private readonly scene: Program;
  private readonly shade: Program;
  private readonly mirror: Program;
  private readonly crown: Program;
  private readonly last: Program;
  private storm?: Program; // made for the first blizzard
  private readonly sheets: WebGLTexture[];
  private readonly squad: WebGLTexture;
  private readonly targets = new Map<string, { frame: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }>();
  private readonly land: WebGLBuffer;
  private readonly alpha: WebGLBuffer;
  private readonly loose: WebGLBuffer;
  private readonly looseAlpha: WebGLBuffer;
  private readonly index: WebGLBuffer;
  private readonly full: WebGLBuffer;
  private basin?: WebGLTexture;
  private readonly pooled = new Map<number, string>(); // place in the puddle map → the square and its mark
  private level?: Land;
  private readonly squares = new Map<number, Square>(); // in the order they were last seen
  private near: Square[] = [];
  private known = ''; // which squares, and how they were, the raised land was put together from
  private readonly ones: WebGLBuffer;
  private oneCount = 0;
  private readonly seen = new Map<number, number>(); // tiles that are see-through now
  private colours?: WebGLTexture;
  private indexed = 0;
  private alphas = new Float32Array(0);
  private tiles = new Map<number, number[]>();
  private readonly verts = new Float32Array(SPRITES * 4 * FLOATS);
  private readonly fades = new Float32Array(SPRITES * 4);
  private readonly max: number | undefined;
  private shadeView: View = { x: 0, y: 0, w: 1, h: 1 };
  private readonly burning = new LampMap(); // the lamps that light this frame
  private highTex?: WebGLTexture; // how high each tile of the level is
  private highs = false; // it is of this level
  /** Snow was painted somewhere in this level, or a spot that stays bare. */
  painted = false;
  private frosty = false; // and ice, thin or firm
  private snows = false; // any snow at all, this frame
  private coat?: { of: WebGLTexture; tex: WebGLTexture }; // where it settles on what has its picture in that sheet
  /** What was trodden in the snow, in a level that is being played. */
  tracks?: Tracks;
  private trodTex?: WebGLTexture;
  private readonly trod = new Map<number, number>(); // place in that texture → the square it has
  private lampTex?: WebGLTexture;
  private lampRows = 0; // of the texture, which only grows
  private readonly exact: number | undefined; // the texture format for numbers that are not rounded. Without it no lamp shines, and all else is as it should be
  private tallest = 0;
  private readonly waves: Waves; // the ripples on clear water
  private readonly watery = new Map<number, Wet[]>(); // place in the puddle map → where there is water in that square
  private lakes: Wet[] = []; // those in view
  private readonly rough: WebGLTexture; // red is noise, green and blue the stones of a river bed
  private ran = 0; // s the rivers have run: more than have passed while they are high
  private then?: number;
  private flowTex?: WebGLTexture; // which way each tile of river runs: flow.ts
  /** The same numbers, for whoever swims there. */
  flow?: Uint8Array;
  private flowing?: Slices<Uint8Array | undefined>; // it is being worked out
  private rippled = false; // and moves, this frame
  private lit = false;
  runs: Run[] = [];
  private readonly sizes: Record<LandSheet, readonly [number, number]>;

  constructor(readonly gl: WebGLRenderingContext | WebGL2RenderingContext, pictures: Record<LandSheet, Picture>) {
    this.scene = this.compile(SCENE_VERT, SCENE_FRAG);
    this.shade = this.compile(CAST_VERT, SHADE_FRAG);
    this.mirror = this.compile(CAST_VERT, MIRROR_FRAG);
    this.crown = this.compile(CAST_VERT, CROWN_FRAG);
    this.last = this.compile(FINAL_VERT, FINAL_FRAG);
    const { 'twilight-pass': pass } = pictures; // it is as high as there are tilesets in it
    this.sizes = { 'terrain-0': SHEETS['terrain-0'], 'terrain-1': SHEETS['terrain-1'], 'twilight-pass': [pass.width, pass.height], water: SHEETS.water };
    this.sheets = [this.texture(pictures['terrain-0']), this.texture(pictures['terrain-1']), this.texture(pictures['twilight-pass']), this.texture(pictures.water)];
    this.squad = this.texture(squadTable(), 1024, 32);
    [this.land, this.alpha, this.loose, this.looseAlpha, this.index, this.full, this.ones] = Array.from({ length: 7 }, () => gl.createBuffer()!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.full);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.exact = 'RGBA32F' in gl ? gl.RGBA32F : gl.getExtension('OES_texture_float') ? gl.RGBA : undefined;
    this.waves = new Waves(this);
    let n = 1; // the same every time, so the edge of a ground is where whoever built the level saw it
    this.rough = this.texture(stones(Uint8Array.from({ length: 256 * 256 * 4 }, () => (n = Math.imul(n, 1664525) + 1013904223) >>> 24)), 256, 256);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.max = 'MAX' in gl ? gl.MAX : gl.getExtension('EXT_blend_minmax')?.MAX_EXT;
  }

  compile(vert: string, frag: string): Program {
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

  /** The land of a level. `look` brings what is in view to the graphics card. `same`: the level it was, with changes in it, so only the squares that changed go there again. */
  setLand(land: Land, same = false) {
    const other = land.grid.w !== this.level?.grid.w || land.grid.h !== this.level.grid.h;
    if (other) this.seen.clear();
    this.level = land;
    if (other || !same) (this.highs = this.painted = this.frosty = false); // brought by `look`: the game sets the land where WebGL is still Phaser's
  }

  /** Brings the heights of these tiles, and the snow that was painted on them, to the graphics card. `all`: the level may be another. */
  private heights(b: Box, all = false) {
    const { gl } = this, w = b.x1 - b.x0, h = b.y1 - b.y0, data = this.level!.heights(b);
    for (let i = 1; !this.painted && i < data.length; i += 2) if (data[i] % WET && data[i] < WET) this.painted = true;
    for (let i = 1; !this.frosty && i < data.length; i += 2) if (data[i] > WET) this.frosty = true;
    this.highTex ??= this.texture(null, 1, 1);
    gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, this.highTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false), gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (all) gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, w, h, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, data);
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, b.x0, b.y0, w, h, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /** The ice of these tiles is another than it was, while the level is played. */
  thaw(tiles: readonly { x: number; y: number }[]) { for (const { x, y } of tiles) this.heights({ x0: x, y0: y, x1: x + 1, y1: y + 1 }); }

  /** The corners of these slabs, as the shader reads them. */
  private corners(slabs: readonly Slab[]): Float32Array {
    const out = new Float32Array(slabs.length * 4 * FLOATS);
    let n = 0;
    for (const s of slabs) {
      const [sw, sh] = this.sizes[s.sheet], sheet = SHEET_NUMBER[s.sheet], { bend, cut, tops, lit } = s, mask = s.mask || tops, inside = tops && !s.mask ? (n: number, of: number) => of / 2 + (n - of / 2) * 0.93 : (n: number) => n; // the edge of a diamond is stairs of pixels, with gaps that would show when it is bent
      const down = (s.y + s.z) / 16, over = s.x / 32 + 0.5, east = Math.round(down + over), south = Math.round(down - over); // the tile it is
      for (let c = 0; c < 4; c++) {
        // A diamond has its corners at its left, top, bottom and right.
        const px = mask ? DIAMOND[c][0] * s.w : (c & 1) * s.w, py = mask ? DIAMOND[c][1] * s.h : cut ? cut[c] : (c >> 1) * s.h, corner = [3, 0, 2, 1][c], up = tops ? -tops[corner] : !bend ? 0 : mask ? BETWEEN[c].reduce((n, k) => n + bend[k] / 2, 0) : bend[c];
        (out[n++] = s.x + px), (out[n++] = s.y + py + up), (out[n++] = (s.sx + inside(s.flip ? s.w - px : px, s.w)) / sw), (out[n++] = (s.sy + inside(py, s.h)) / sh), (out[n++] = sheet), (out[n++] = s.kind ? s.kind + (lit ? lit[corner] * BRIGHT : s.ledge ?? 0) : TAKES.stands);
        if (!s.kind) { (out[n++] = s.z), (out[n++] = s.y + s.h), (out[n++] = s.x + s.w / 2), (out[n++] = -1), (out[n++] = 0), (out[n++] = 1 / sh); continue; } // it stands, and any lamp may reach it
        (out[n++] = s.z + (tops ? tops[corner] : s.zx * px + s.zy * py)), (out[n++] = s.lo), (out[n++] = s.hi), (out[n++] = s.steps ?? 0), (out[n++] = s.mask ? 1 + s.mask + ((east & 1) + 2 * (south & 1)) / 8 : (s.phase ?? 0)), (out[n++] = s.phase! < 0 ? 1 / sh : PASS.size / sw);
      }
    }
    return out;
  }

  private square(sx: number, sy: number): Square {
    const { gl, squares } = this, key = sy * 65536 + sx, had = squares.get(key), mark = this.level!.mark(sx, sy);
    if (had?.mark === mark) return squares.delete(key), squares.set(key, had), had;
    // A brush changed a river, maybe, or the land was made anew while nobody looked here.
    if (had ? this.watery.has(this.slot(sx, sy)) || this.level!.shores(sx, sy) : !this.flowing && !sameWater(this.level!.grid, this.flow, this.level!.box(sx, sy))) this.flowing = flowOf(this.level!.grid);
    this.heights(this.level!.box(sx, sy));
    const all = this.level!.slabs(sx, sy), flat = all.filter((s) => s.depth === FLAT), slabs = all.filter((s) => s.depth !== FLAT).sort((a, b) => a.depth - b.depth);
    const made: Square = { mark, flat: had?.flat, count: flat.length, verts: this.corners(slabs), slabs, tallest: all.reduce((n, s) => Math.max(n, s.hi), 0) };
    if (flat.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, (made.flat ??= gl.createBuffer()!)), gl.bufferData(gl.ARRAY_BUFFER, this.corners(flat), gl.STATIC_DRAW);
      if (flat.length > this.oneCount) (this.oneCount = flat.length), gl.bindBuffer(gl.ARRAY_BUFFER, this.ones), gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(flat.length * 4).fill(1), gl.STATIC_DRAW);
    }
    squares.delete(key), squares.set(key, made);
    return made;
  }

  /** Whether `look` would have anything to do for this view. */
  settled(view: View, pool: number): boolean {
    const { level } = this;
    if (!level) return true;
    if (!this.highs || this.flowing) return false;
    const near = squaresIn(level.grid, view, SOON);
    return near.every(({ sx, sy }) => this.squares.get(sy * 65536 + sx)?.mark === level.mark(sx, sy) && this.pooled.get(this.slot(sx, sy)) === this.lain(sx, sy, pool)) && this.known === this.nameOf(squaresIn(level.grid, view));
  }
  private nameOf(list: readonly { sx: number; sy: number }[]) { return list.map(({ sx, sy }) => `${sx},${sy},${this.level!.mark(sx, sy)}`).join(); }

  /** Makes the land in this view ready to be drawn, and a little of what lies outside it, unless `ahead` is off. Call it before `prepare`. */
  look(view: View, pool = 0, ahead = true) {
    const { gl, level, squares } = this;
    if (!level) return;
    if (!this.highs) (this.highs = true), this.heights({ x0: 0, y0: 0, x1: level.grid.w, y1: level.grid.h }, true), (this.flowing = flowOf(level.grid));
    const list = squaresIn(level.grid, view), name = this.nameOf(list);
    this.near = list.map(({ sx, sy }) => this.square(sx, sy));
    const soon = squaresIn(level.grid, view, SOON), next = ahead && soon.find(({ sx, sy }) => squares.get(sy * 65536 + sx)?.mark !== level.mark(sx, sy));
    if (next) this.square(next.sx, next.sy);
    if (squares.size > KEEP + this.near.length) for (const [key, s] of squares) {
      if (squares.size <= KEEP) break;
      if (this.near.includes(s)) continue;
      if (s.flat) gl.deleteBuffer(s.flat);
      squares.delete(key);
    }
    if (name !== this.known) (this.known = name), this.raise();
    this.puddle(list, soon, pool);
    this.course(ahead);
  }

  /** Whether it is known where the rivers run. */
  get charted(): boolean { return !!this.flow || (this.highs && !this.flowing); }
  /** Works out which way the rivers run, a little each frame, and brings it to the graphics card. Until then they run as they did. */
  private course(ahead: boolean) {
    if (!this.flowing) return;
    const { gl } = this, { w, h } = this.level!.grid, done = ahead ? goOn(this.flowing, 2) : { value: finish(this.flowing) };
    if (!done) return;
    this.flowing = undefined;
    if (this.flowTex) gl.deleteTexture(this.flowTex);
    this.flowTex = (this.flow = done.value) && this.texture(done.value!, w, 2 * h);
    if (this.flowTex) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  /** Puts the raised land of the squares in view together, from the back to the front. */
  private raise() {
    const { gl, near } = this, order: { s: Slab; from: Float32Array; at: number }[] = [];
    for (const q of near) q.slabs.forEach((s, i) => order.push({ s, from: q.verts, at: i * 4 * FLOATS }));
    order.sort((a, b) => a.s.depth - b.s.depth);
    const verts = new Float32Array(order.length * 4 * FLOATS);
    this.alphas = new Float32Array(order.length * 4).fill(1);
    (this.runs = near.some((q) => q.count) ? [{ depth: FLAT, from: 0, count: 0, left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity }] : []), this.tiles.clear();
    this.tallest = near.reduce((n, q) => Math.max(n, q.tallest), 0);
    order.forEach(({ s, from, at }, i) => {
      const [top, bottom] = spanOf(s);
      verts.set(from.subarray(at, at + 4 * FLOATS), i * 4 * FLOATS);
      const on = this.tiles.get(s.tile), a = this.seen.get(s.tile), run = this.runs[this.runs.length - 1];
      if (on) on.push(i); else this.tiles.set(s.tile, [i]);
      if (a !== undefined) this.alphas.fill(a, i * 4, i * 4 + 4);
      if (run?.depth === s.depth) run.count++, (run.left = Math.min(run.left, s.x)), (run.top = Math.min(run.top, top)), (run.right = Math.max(run.right, s.x + s.w)), (run.bottom = Math.max(run.bottom, bottom));
      else this.runs.push({ depth: s.depth, from: i, count: 1, left: s.x, top, right: s.x + s.w, bottom });
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.land), gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.alpha), gl.bufferData(gl.ARRAY_BUFFER, this.alphas, gl.DYNAMIC_DRAW);
  }

  private slot(sx: number, sy: number) { return ((sy % ROUND + ROUND) % ROUND) * ROUND + (sx % ROUND + ROUND) % ROUND; }
  /** What a square of the puddle map holds when it is up to date. */
  private lain(sx: number, sy: number, pool: number) { return `${sx},${sy},${this.level!.mark(sx, sy)},${pool ? 'wet' : 'dry'}`; }
  /** Brings the map of puddles, lakes and rivers up to date. Puddles that take too long are dry for a frame or two. */
  private puddle(list: readonly { sx: number; sy: number }[], soon: readonly { sx: number; sy: number }[], pool: number) {
    const { gl, pooled, level } = this, first = !this.basin, began = performance.now(), size = SQUARE * PER_TILE, { w, h } = level!.grid;
    if (!this.basin) {
      this.basin = this.texture(null, 1, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, POOLS, POOLS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array(POOLS * POOLS));
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    // The squares beside the level are dry: at its edge the graphics card reads a little of them too.
    const beside = list.flatMap(({ sx, sy }) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([x, y]) => ({ sx: sx + x, sy: sy + y })).filter(({ sx: x, sy: y }) => x < 0 || y < 0 || x * SQUARE >= w || y * SQUARE >= h));
    const lay = ({ sx, sy }: { sx: number; sy: number }, must: boolean) => {
      const out = sx < 0 || sy < 0 || sx * SQUARE >= w || sy * SQUARE >= h, slot = this.slot(sx, sy), name = out ? `${sx},${sy},out` : this.lain(sx, sy, pool), is = pooled.get(slot);
      if (is === name) return;
      const later = !out && !first && !!pool && performance.now() - began > FRAME;
      if (later && (!must || is?.startsWith(`${sx},${sy},`))) return;
      const all = new Uint8Array(size * size);
      if (!out && pool && !later) { const b = level!.low(sx, sy); for (let y = 0; y < b.h; y++) all.set(b.low.subarray(y * b.w, (y + 1) * b.w), y * size); }
      const shores = out ? undefined : level!.shores(sx, sy);
      if (shores) this.watery.set(slot, wetIn(level!.grid, level!.box(sx, sy))); else this.watery.delete(slot);
      if (shores) { const { x0, x1 } = level!.box(sx, sy), wide = (x1 - x0) * PER_TILE; shores.forEach((v, i) => { const k = Math.floor(i / wide) * size + (i % wide); if (v > all[k]) all[k] = v; }); } // no puddle comes near them
      gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, this.basin!);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false), gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (slot % ROUND) * size, Math.floor(slot / ROUND) * size, size, size, gl.LUMINANCE, gl.UNSIGNED_BYTE, all);
      pooled.set(slot, later ? '' : name);
    };
    for (const q of [...list, ...beside]) lay(q, true);
    const taken = new Set([...list, ...beside].map(({ sx, sy }) => this.slot(sx, sy))), spare = soon.find(({ sx, sy }) => !taken.has(this.slot(sx, sy)) && pooled.get(this.slot(sx, sy)) !== this.lain(sx, sy, pool));
    if (spare) lay(spare, false);
    this.lakes = list.flatMap(({ sx, sy }) => this.watery.get(this.slot(sx, sy)) ?? []);
  }

  /** Whether there can be snow in this picture, and nobody has said yet where it settles on the things of this sheet. */
  lacksCoat(sheet: WebGLTexture, snow?: Cover) { return this.coat?.of !== sheet && (this.painted || (!!snow && snow.much > NONE)); }
  /** Where snow settles on what has its picture in this sheet: coat.ts. */
  wear(sheet: WebGLTexture, coat: Uint8Array, w: number, h: number) {
    const { gl } = this, tex = this.coat?.tex ?? this.texture(null, 1, 1);
    gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false), gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, coat);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.coat = { of: sheet, tex };
  }

  /** Brings the tracks near this view to the graphics card: what changed, or all of a square that takes the place of another. */
  private tread({ x, y, w, h }: View) {
    const { gl, tracks, trod } = this;
    if (!tracks?.squares.size) return;
    const all = TRACK * WALKED, send = (sx: number, sy: number, b: { x0: number; y0: number; x1: number; y1: number }, px: Uint8Array) => gl.texSubImage2D(gl.TEXTURE_2D, 0, (sx % WALKED) * TRACK + b.x0, (sy % WALKED) * TRACK + b.y0, b.x1 - b.x0, b.y1 - b.y0, gl.LUMINANCE, gl.UNSIGNED_BYTE, px);
    const made = !this.trodTex;
    this.trodTex ??= this.texture(null, 1, 1);
    gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, this.trodTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false), gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (made) gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, all, all, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array(all * all).fill(EVEN)), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    // The part of the level that can be in view: on low land, and on the highest.
    const on = (n: number) => Math.max(0, Math.floor(n / TRACK)), whole = { x0: 0, y0: 0, x1: TRACK, y1: TRACK };
    for (let sy = on(y - (x + w) / 2); sy <= on(y + h + 224 - x / 2); sy++) for (let sx = on(y + x / 2); sx <= on(y + h + 224 + (x + w) / 2); sx++) {
      const s = tracks.square(sx, sy), key = sy * 65536 + sx, slot = (sy % WALKED) * WALKED + (sx % WALKED), had = trod.get(slot);
      if (had !== key && (s || had !== undefined)) send(sx, sy, whole, s?.px ?? new Uint8Array(TRACK * TRACK).fill(EVEN)), trod.set(slot, key);
      else if (s?.fresh) {
        const { x0, y0, x1, y1 } = s.fresh, part = new Uint8Array((x1 - x0) * (y1 - y0));
        for (let v = y0; v < y1; v++) part.set(s.px.subarray(v * TRACK + x0, v * TRACK + x1), (v - y0) * (x1 - x0));
        send(sx, sy, s.fresh, part);
      }
      if (s) s.fresh = undefined;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /** Lets what is behind a raised tile show through. */
  fade(tile: number, a: number) {
    const { gl } = this;
    if (a < 1) this.seen.set(tile, a); else this.seen.delete(tile);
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
    this.snows = this.painted || (!!m.snow && m.snow.much > NONE);
    if (this.snows) this.crowns(view, casters, mirrored, m), this.tread(view);
    this.rippled = !!m.hits && this.lakes.length > 0 && rippling();
    if (this.rippled) this.waves.step(view, m.time, m.hits!, this.tallest, this.basin!, POOLS * GAP, this.lakes);
  }

  /** What trees keep off the ground, where the wind piles snow up and where lamps melt it, as soft spots. Half as sharp as the screen: nobody sees where they end. */
  private crowns(view: View, casters: readonly Quad[], all: readonly Quad[], { snow, lamps }: Moment) {
    const { gl } = this, at = this.crownView(view), t = this.target('crowns', at.w / 2, at.h / 2), trees: Quad[] = [];
    for (const q of casters) if (q.crown) trees.push({ tex: this.squad, u0: -1, v0: -1, u1: 1, v1: 1, w: 2 * q.crown, h: q.crown, ox: q.crown, oy: q.crown / 2, x: q.x, y: q.y, z: q.z });
    // Beside a thing as wide as its foot is: a tree lets the wind through under its crown, a rock or a house stops it.
    const drift = snow?.drift ?? 0, flat = (what: number, x: number, y: number, z: number, wide: number, flip = false): Quad => ({ tex: this.squad, u0: 4 * what - 1, v0: -1, u1: 4 * what + 1, v1: 1, w: 2 * wide, h: wide, ox: wide, oy: wide / 2, x, y, z, flip });
    if (drift) for (const q of all) if (q.stops) { const long = Math.min(70, 14 + 1.5 * q.stops); trees.push(flat(1, q.x + Math.sign(drift) * (long - 0.2 * q.stops), q.y, q.z, long, drift < 0)); }
    for (const l of lamps) if (l.melts && l.x > at.x - 80 && l.x < at.x + at.w + 80 && l.y > at.y - 80 && l.y < at.y + at.h + 80) trees.push(flat(2, l.x, l.y, l.z, l.melts));
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.viewport(0, t.h - at.h / 2, at.w / 2, at.h / 2);
    this.blend(true);
    gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT);
    this.sprites(this.crown, at, trees, (q, a, b, out) => { (out[0] = q.x + a), (out[1] = q.y - b); return q.z; });
  }
  /** On even px, so that the spots stay where they are as the view moves. */
  private crownView({ x, y, w, h }: View): View { const left = 2 * Math.floor(x / 2), top = 2 * Math.floor(y / 2); return { x: left, y: top, w: 2 * Math.ceil((x + w - left) / 2), h: 2 * Math.ceil((y + h - top) / 2) }; }

  private sprites(p: Program, view: View, list: readonly Quad[], put: (q: Quad, a: number, b: number, out: number[]) => number) {
    const { gl } = this, on = [0, 0];
    gl.useProgram(p.program);
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    gl.uniform1i(p.to('uLoose'), LOOSE);
    this.quads(SPRITES);
    for (let i = 0; i < list.length;) {
      const { tex } = list[i];
      let n = 0;
      for (; i < list.length && list[i].tex === tex; i++) {
        const q = list[i], k = q.scale ?? 1, high = k * (q.sy ?? 1), { verts } = this, pieces = piecesOf(q);
        if (n + pieces > SPRITES) break;
        for (let p = 0, r0 = 0, d0 = lean(q, 0, pieces); p < pieces; p++, n++) {
          const r1 = row(q, p + 1, pieces), d1 = lean(q, p + 1, pieces);
          for (let c = 0, at = n * 24; c < 4; c++, at += 6) {
            const right = c & 1, low = c >> 1, r = low ? r1 : r0;
            let a = (right * q.w - q.ox + (low ? d1 : d0)) * k, b = (r - q.oy) * high;
            if (q.turn) [a, b] = turned([a, b], q.turn);
            const stood = put(q, a, -b, on);
            (verts[at] = on[0]), (verts[at + 1] = on[1]), (verts[at + 2] = !!q.flip === !right ? q.u1 : q.u0), (verts[at + 3] = q.v0 + (q.v1 - q.v0) * (r / q.h)), (verts[at + 4] = stood), (verts[at + 5] = 0);
          }
          (r0 = r1), (d0 = d1);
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

  point(at: number, size: number, stride: number, offset: number) {
    if (at < 0) return;
    this.gl.enableVertexAttribArray(at);
    this.gl.vertexAttribPointer(at, size, this.gl.FLOAT, false, stride, offset);
  }
  release(p: Program) { for (const at of Object.values(p.at)) if (at >= 0) this.gl.disableVertexAttribArray(at); }

  /** Readies the shader of the land for a frame. After `prepare`, and with the frame's own target bound. */
  begin(view: View, m: Moment) {
    const { gl, scene: p } = this, { air } = m;
    gl.useProgram(p.program);
    ['uSheet0', 'uSheet1', 'uSheet2', 'uSheet3', 'uShade', 'uMirror', 'uLoose', 'uBasin'].forEach((n, i) => gl.uniform1i(p.to(n), i));
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    const swell = m.swell ?? 0;
    (this.ran += this.then === undefined ? m.time : Math.max(0, Math.min(0.5, m.time - this.then)) * (1 + 0.9 * swell)), (this.then = m.time);
    gl.uniform1f(p.to('uTime'), m.time), gl.uniform2f(p.to('uRiver'), this.ran, swell);
    gl.uniform1f(p.to('uTick'), Math.floor(m.time * 1000 / 105) % 24);
    const mirror = this.targets.get('mirror'); // it can be larger than the view, which has its top left corner
    gl.uniform2f(p.to('uMirrorPart'), mirror ? view.w / mirror.w : 1, mirror ? view.h / mirror.h : 1);
    const { angle, length } = air.sun, s = this.shadeView;
    gl.uniform4f(p.to('uShadeAt'), s.x, s.y, s.w, s.h);
    gl.uniform2f(p.to('uSun'), Math.sin(angle) * length, Math.cos(angle) * length / 2);
    gl.uniform3f(p.to('uGain'), air.gain[0], air.gain[1], air.gain[2]);
    gl.uniform3f(p.to('uLift'), air.lift[0], air.lift[1], air.lift[2]);
    gl.uniform3f(p.to('uTint'), air.tint[0], air.tint[1], air.tint[2]);
    gl.uniform4f(p.to('uStand'), air.stand[0], air.stand[1], air.stand[2], air.open);
    gl.uniform4f(p.to('uRaise'), air.raise[0], air.raise[1], air.raise[2], m.glow);
    gl.uniform4f(p.to('uSunlit'), air.sunlit[0], air.sunlit[1], air.sunlit[2], Math.abs(air.sun.angle) < 0.15 ? 0 : -Math.sign(air.sun.angle)); // the side the light comes from
    gl.uniform1f(p.to('uDark'), air.dark), gl.uniform1f(p.to('uCover'), air.cover);
    gl.uniform4f(p.to('uAir'), this.lit ? air.shade : 0, air.rays, air.fog, m.wet);
    gl.uniform1f(p.to('uSlope'), air.slope);
    gl.uniform1i(p.to('uHigh'), HIGH), gl.uniform2f(p.to('uGrid'), this.level?.grid.w ?? 1, this.level?.grid.h ?? 1);
    const { snow } = m, crowns = this.targets.get('crowns'), c = this.crownView(view);
    gl.uniform1i(p.to('uCoat'), COAT), gl.uniform1i(p.to('uCrowns'), CROWNS), gl.uniform1f(p.to('uWorn'), 0);
    gl.uniform1i(p.to('uTrod'), TROD), gl.uniform1f(p.to('uWalked'), this.trodTex ? 1 : 0);
    gl.uniform4f(p.to('uSnow'), snow?.much ?? NONE, snow?.higher ?? 0, snow?.line ?? 0, this.painted ? 2 : this.snows ? 1 : 0);
    gl.uniform1f(p.to('uDrift'), snow?.drift ?? 0), gl.uniform1f(p.to('uIce'), m.ice ? 2 : this.frosty ? 1 : 0);
    if (crowns) gl.uniform4f(p.to('uCrownsAt'), c.x, c.y, 0.5 / crowns.w, 0.5 / crowns.h);
    const pool = this.basin ? m.pool : 0, [deep, pale] = air.skies;
    gl.uniform2f(p.to('uLevel'), POOLS * GAP, POOLS * GAP);
    gl.uniform4f(p.to('uRain'), m.rain, waterLine(pool), pool, m.blow);
    gl.uniform1i(p.to('uSheet'), WAVES), gl.uniform1i(p.to('uNoise'), NOISE), gl.uniform1i(p.to('uFlow'), FLOW), gl.uniform1f(p.to('uRuns'), this.flowTex ? 1 : 0), gl.uniform4f(p.to('uWaves'), waterWay() === 'pure' ? 2 : waterWay() === 'clear' ? 1 : 0, this.rippled ? this.waves.now?.size ?? 0 : 0, m.lean ?? 1, air.sun.moon ? 0 : Math.min(1, air.shade));
    gl.uniform3f(p.to('uSkyDeep'), deep[0], deep[1], deep[2]), gl.uniform3f(p.to('uSkyPale'), pale[0], pale[1], pale[2]);
    const middle = { x: view.x + view.w / 2, y: view.y + view.h / 2 }, near = <T extends { x: number; y: number }>(list: readonly T[], most: number) => (list.length <= most ? list : [...list].sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y)).slice(0, most));
    const seen = (a: AirSpot) => a.on && a.power > 0 && AIR[a.kind].zone >= 0 && Math.abs(a.x - middle.x) < view.w / 2 + 3 * a.radius && Math.abs(a.y - middle.y) < view.h / 2 + 2.2 * a.radius;
    const zone = new Float32Array(ZONES * 4), is = new Float32Array(ZONES * 2);
    near(m.zones.filter(seen), ZONES).forEach((a, i) => (zone.set([a.x, a.y, a.radius, a.power / 100], i * 4), is.set([AIR[a.kind].zone, a.seed * 1.7], i * 2)));
    gl.uniform4fv(p.to('uZone[0]'), zone), gl.uniform2fv(p.to('uZoneIs[0]'), is);
    this.light(m.lamps, view);
    const ring = new Float32Array(RINGS * 4);
    near(m.rings.filter((r) => r.strength > 0), RINGS).forEach((r, i) => ring.set([r.x, r.y, r.r, r.strength], i * 4));
    gl.uniform4fv(p.to('uRing[0]'), ring);
  }

  /** Brings the lamps of this frame to the graphics card. */
  private light(lamps: readonly PoolOfLight[], view: View) {
    const { gl, scene: p, burning, exact } = this, on = exact === undefined ? [] : lamps.filter((l) => l.power > 0.004), { row } = CELLS;
    burning.fill(on, view, this.tallest);
    const { at, height, data } = burning;
    if (exact !== undefined && on.length) {
      const grow = !this.lampTex || height > this.lampRows;
      this.lampTex ??= this.texture(null, 1, 1);
      gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, this.lampTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false), gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (grow) (this.lampRows = data.length / row / 4), gl.texImage2D(gl.TEXTURE_2D, 0, exact, row, this.lampRows, 0, gl.RGBA, gl.FLOAT, data);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, row, height, gl.RGBA, gl.FLOAT, data.subarray(0, height * row * 4));
    }
    gl.uniform1i(p.to('uLamps'), LIT), gl.uniform1f(p.to('uLampRows'), Math.max(1, this.lampRows));
    gl.uniform4f(p.to('uLampsAt'), at.x, at.y, on.length ? at.cols : 0, on.length ? at.rows : 0);
  }

  private ready() {
    const { gl } = this;
    gl.useProgram(this.scene.program);
    this.blend(true);
    this.sheets.forEach((t, i) => (gl.activeTexture(gl.TEXTURE0 + i), gl.bindTexture(gl.TEXTURE_2D, t)));
    (['shade', 'mirror'] as const).forEach((n, i) => (gl.activeTexture(gl.TEXTURE0 + 4 + i), gl.bindTexture(gl.TEXTURE_2D, this.targets.get(n)?.tex ?? this.squad)));
    gl.activeTexture(gl.TEXTURE0 + BASIN), gl.bindTexture(gl.TEXTURE_2D, this.basin ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + LIT), gl.bindTexture(gl.TEXTURE_2D, this.lampTex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + HIGH), gl.bindTexture(gl.TEXTURE_2D, this.highTex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + WAVES), gl.bindTexture(gl.TEXTURE_2D, this.waves.now?.tex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + NOISE), gl.bindTexture(gl.TEXTURE_2D, this.rough);
    gl.activeTexture(gl.TEXTURE0 + FLOW), gl.bindTexture(gl.TEXTURE_2D, this.flowTex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + COAT), gl.bindTexture(gl.TEXTURE_2D, this.coat?.tex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + CROWNS), gl.bindTexture(gl.TEXTURE_2D, this.targets.get('crowns')?.tex ?? this.squad);
    gl.activeTexture(gl.TEXTURE0 + TROD), gl.bindTexture(gl.TEXTURE_2D, this.trodTex ?? this.squad);
  }
  private points(buffer: WebGLBuffer, alpha: WebGLBuffer, from: number) {
    const { gl } = this, { at } = this.scene, wide = FLOATS * 4, start = from * 4 * wide;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    this.point(at.aPos, 2, wide, start), this.point(at.aTex, 4, wide, start + 8), this.point(at.aHigh, 3, wide, start + 24), this.point(at.aMove, 3, wide, start + 36);
    gl.bindBuffer(gl.ARRAY_BUFFER, alpha);
    this.point(at.aAlpha, 1, 4, from * 16);
  }

  /** Draws the flat ground of the squares in view. */
  private drawFlat() {
    const { gl } = this;
    this.ready();
    for (const q of this.near) if (q.count) this.quads(q.count), this.points(q.flat!, this.ones, 0), gl.drawElements(gl.TRIANGLES, q.count * 6, gl.UNSIGNED_SHORT, 0);
    this.release(this.scene);
  }
  /** Draws `count` raised slabs, as `runs` counts them. */
  private drawLand(from: number, count: number) {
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
      const { tex } = list[i], alive = list[i].takes === 'lives';
      let n = 0;
      for (; i < to && list[i].tex === tex && (list[i].takes === 'lives') === alive; i++) {
        const q = list[i], pieces = piecesOf(q), k = q.scale ?? 1, high = k * (q.sy ?? 1), whole = q.exact ? (n: number) => n : Math.round, left = whole(q.x - q.ox * k), top = whole(q.y - q.oy * high), alpha = q.alpha ?? 1, wide = ((q.u1 - q.u0) / (q.w * k)) * (q.flip ? -1 : 1), tall = (q.v1 - q.v0) / (q.h * high); // one px to the right and down, in its texture
        if (n + pieces > SPRITES) break;
        const across = (q.turn ? q.h : 0) * high + q.w * k, near = q.takes && this.burning.any(q.x - across, q.x + across, q.y + q.z) ? -1 : 0;
        // Thousands of these are written for every picture, so it is done without a list for each corner.
        for (let p = 0, r0 = 0, d0 = lean(q, 0, pieces); p < pieces; p++, n++) {
          const r1 = row(q, p + 1, pieces), d1 = lean(q, p + 1, pieces);
          for (let c = 0, at = n * 4 * FLOATS; c < 4; c++, at += FLOATS) {
            const right = c & 1, low = c >> 1, r = low ? r1 : r0;
            let x = left + (right * q.w + (low ? d1 : d0)) * k, y = top + r * high;
            if (q.turn) { const [a, b] = turned([x - q.x, y - q.y], q.turn); (x = q.x + a), (y = q.y + b); }
            (verts[at] = x), (verts[at + 1] = y), (verts[at + 2] = !!q.flip === !right ? q.u1 : q.u0), (verts[at + 3] = q.v0 + (q.v1 - q.v0) * (r / q.h)), (verts[at + 4] = 4), (verts[at + 5] = q.takes ? TAKES[q.takes] : 0), (verts[at + 6] = q.z), (verts[at + 7] = q.y), (verts[at + 8] = q.x), (verts[at + 9] = near), (verts[at + 10] = wide), (verts[at + 11] = tall);
            fades[n * 4 + c] = alpha;
          }
          (r0 = r1), (d0 = d1);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.loose), gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, n * 4 * FLOATS), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.looseAlpha), gl.bufferData(gl.ARRAY_BUFFER, fades.subarray(0, n * 4), gl.DYNAMIC_DRAW);
      this.points(this.loose, this.looseAlpha, 0);
      gl.activeTexture(gl.TEXTURE0 + LOOSE), gl.bindTexture(gl.TEXTURE_2D, tex);
      if (this.snows) gl.uniform1f(this.scene.to('uWorn'), tex === this.coat?.of ? 1 : 0);
      if (alive) gl.blendColor(0, 0, 0, ALIVE), gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
      if (alive) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    if (this.snows) gl.uniform1f(this.scene.to('uWorn'), 0);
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
      if (run.depth === FLAT) { this.drawFlat(); continue; }
      if (run.right < view.x || run.left > view.x + view.w || run.bottom < view.y || run.top > view.y + view.h) continue;
      upTo(run.depth);
      if (count && first + count !== run.from) flush();
      if (!count) first = run.from;
      count += run.count;
    }
    flush(), upTo(to);
  }

  /** One px of each Squad 64 colour, side by side, for the small things that fly about. */
  dot(d: Dot, takes?: Takes): Quad {
    this.colours ??= this.texture(new Uint8Array(SQUAD_64.flatMap((c) => [...[1, 3, 5].map((i) => parseInt(c.replace(/^#?/, '#').slice(i, i + 2), 16)), 255])), SQUAD_64.length, 1);
    const u = (d.c + 0.5) / SQUAD_64.length;
    return { tex: this.colours, u0: u, v0: 0.5, u1: u, v1: 0.5, w: d.w, h: d.h, ox: 0, oy: 0, x: Math.round(d.x), y: Math.round(d.y), z: 0, alpha: d.a, takes };
  }

  /** What flies over the water, as the water mirrors it: `foot` is the row of the ground right under it. */
  above({ dot, foot, z }: { dot: Dot; foot: number; z: number }): Quad { const q = this.dot(dot); return { ...q, y: foot, oy: foot - q.y, z }; }

  /** A blizzard over all that is drawn so far. `thick`: 0 to 1. `clear`: how much thinner it is in the middle, where the squad is. */
  veil(view: View, m: Moment, thick: number, clear: number) {
    if (thick <= 0.01) return;
    const { gl } = this, p = (this.storm ??= this.compile(FINAL_VERT, VEIL_FRAG)), { stand } = m.air, light = Math.min(1, 0.12 + 0.95 * (0.35 * stand[0] + 0.45 * stand[1] + 0.2 * stand[2]));
    gl.useProgram(p.program), this.blend(true);
    gl.uniform4f(p.to('uView'), view.x, view.y, view.w, view.h);
    gl.uniform4f(p.to('uVeil'), thick, m.time % 3600, Math.sign(m.lean ?? 1) || 1, clear);
    gl.uniform3f(p.to('uWhite'), 0.86 * light, 0.92 * light, light);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.full);
    this.point(p.at.aPos, 2, 8, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.release(p);
  }

  // ---------- the editor's own canvas ----------

  /** Everything after this goes into a picture that `finish` puts on the canvas. */
  open(view: View, back: readonly [number, number, number]) {
    const { gl } = this, t = this.target('scene', view.w, view.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.viewport(0, t.h - view.h, view.w, view.h);
    gl.clearColor(back[0], back[1], back[2], 1), gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** `plain`: without the Squad 64 step. `onto`: a frame of one's own, instead of the canvas. */
  finish(view: View, plain: boolean, onto: WebGLFramebuffer | null = null) {
    const { gl, last: p } = this, t = this.targets.get('scene')!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, onto);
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
    this.waves.destroy();
    for (const t of this.targets.values()) gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.frame);
    for (const t of [...this.sheets, this.squad, this.rough, ...(this.colours ? [this.colours] : []), ...(this.basin ? [this.basin] : []), ...(this.lampTex ? [this.lampTex] : []), ...(this.highTex ? [this.highTex] : []), ...(this.flowTex ? [this.flowTex] : []), ...(this.coat ? [this.coat.tex] : []), ...(this.trodTex ? [this.trodTex] : [])]) gl.deleteTexture(t);
    for (const b of [this.land, this.alpha, this.loose, this.looseAlpha, this.index, this.full, this.ones, ...[...this.squares.values()].flatMap((q) => q.flat ?? [])]) gl.deleteBuffer(b);
    for (const p of [this.scene, this.shade, this.mirror, this.crown, this.last, ...(this.storm ? [this.storm] : [])]) gl.deleteProgram(p.program);
  }
}
