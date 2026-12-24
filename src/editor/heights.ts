// Heights, one of the views that View draws over a level: a colour and a number for how high every tile lies, and a line where
// stairs are needed. In a big level that is thousands of tiles, so they are drawn once, in squares that are kept: moving the view
// only lays the squares side by side, and a change draws the few squares it touches again.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { STEP, type IsoGrid } from '../world/iso';
import { tilesIn, type Rect } from '../world/near';
import type { Camera } from './camera';
import { onLevel } from './far';

const WIDE = 2 ** 20, FRAME = 6; // the ms a frame may spend on new squares
const MOST = 64 * 512 ** 2; // px of kept squares, 64 MB
const DARK = '#241520', COLOURS = ['#2b4a8f', '#2f7fb0', '#36a894', '#7fc25a', '#d8c84a', '#eb9a3c', '#e0603f', '#c23a6b'], FONT = "'Figtree Variable'";

/** `pic`: none if there is no land in it. `known`: the version of the level it was last held against. */
interface Square { pic?: HTMLCanvasElement; mark: number; known: number; used: number }

/** How wide a square is, in device px. From far away they are smaller, so that none holds more land than can be drawn in a frame. */
export const sideAt = (scale: number) => { let side = 512; while (side > 32 && side / scale > 1024) side /= 2; return side; };
/** The part of the level that can show in a square, with room for the numbers and lines that reach into it from beside it. */
export function partIn(i: number, j: number, scale: number, dpr: number): Rect {
  const side = sideAt(scale) / scale, more = ((scale < 2 ? 2 : 12) * dpr) / scale; // numbers show from 2 on
  return { left: i * side - more, top: j * side - more, right: (i + 1) * side + more, bottom: (j + 1) * side + more };
}
/** A number that changes when the land in this part does. */
export function markOf(g: IsoGrid, part: Rect): number {
  let n = 5381;
  // The tiles past the edge count too: whether there is a line goes by the next one.
  tilesIn(g, { ...part, right: part.right + TILE, bottom: part.bottom + TILE }, (x, y) => { const t = g.tiles[y * g.w + x]; (n = Math.imul(n ^ (t.h + (t.ramp ? 8 : 0) + 16), 16777619)), (n ^= n >>> 15); });
  return n;
}

export class Heights {
  private squares = new Map<number, Square>();
  private old?: { squares: Map<number, Square>; scale: number }; // of the zoom before, shown until there are new ones
  private readonly desk = document.createElement('canvas'); // where a square is drawn, by the processor
  private digits = new Map<string, HTMLCanvasElement>();
  private grid?: IsoGrid;
  private version = -1;
  private stamp = 0; // counts the versions of the land there have been
  private scale = 0;
  private dpr = 0;
  private count = 0;

  /** `again`: the letters came late, so the numbers are drawn anew. */
  constructor(again: () => void) { void document.fonts?.load(`600 11px ${FONT}`, '0').then(() => { this.forget(), again(); }); }

  /** Lets go of everything, for when the view is switched off. */
  forget() { this.squares.clear(), this.digits.clear(), (this.old = undefined); }

  /** Draws them over the level. `version`: of the level, `moving`: the view is moving. True while there is more to draw. */
  draw(ctx: CanvasRenderingContext2D, g: IsoGrid, version: number, origin: Vec, cam: Camera, moving: boolean): boolean {
    const { scale: s, dpr, w, h } = cam, began = performance.now(), side = sideAt(s);
    if (g !== this.grid || version !== this.version) (this.grid = g), (this.version = version), this.stamp++;
    if (dpr !== this.dpr) this.forget(), (this.dpr = dpr);
    if (s !== this.scale) {
      if ([...this.squares.values()].some((q) => q.used === this.count)) this.old = { squares: this.squares, scale: this.scale };
      (this.squares = new Map()), (this.scale = s);
    }
    this.count++;
    const i0 = Math.floor(-origin.x / side), j0 = Math.floor(-origin.y / side), i1 = Math.floor((w - 1 - origin.x) / side), j1 = Math.floor((h - 1 - origin.y) / side), missing: [number, number][] = [];
    let n = 0, more = false;
    /** The square, made or made again if there is time for it. */
    const get = (i: number, j: number) => {
      const key = j * WIDE + i, had = this.squares.get(key), part = partIn(i, j, s, dpr);
      if (had) had.used = this.count;
      if (had?.known === this.stamp) return had;
      if (n++ && performance.now() - began > FRAME) return (more = true), had;
      const mark = onLevel(part, g.w, g.h) ? markOf(g, part) : 0;
      if (had?.mark === mark) return (had.known = this.stamp), had;
      const q: Square = { pic: mark ? this.paint(g, i, j, part) : undefined, mark, known: this.stamp, used: this.count };
      this.squares.set(key, q);
      return q;
    };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = get(i, j);
      if (!q) missing.push([i, j]); else if (q.pic) ctx.drawImage(q.pic, origin.x + i * side, origin.y + j * side);
    }
    if (missing.length && this.old) this.stretch(ctx, missing, origin);
    if (!missing.length) this.old = undefined;
    // What lies just outside, so that it is there when the view gets to it.
    if (!more && !moving) for (let j = j0 - 1; j <= j1 + 1 && !more; j++) for (let i = i0 - 1; i <= i1 + 1 && !more; i++) if (j < j0 || j > j1 || i < i0 || i > i1) get(i, j);
    this.tidy();
    return more;
  }

  /** The zoom before, made larger or smaller, where nothing sharp is drawn yet. */
  private stretch(ctx: CanvasRenderingContext2D, missing: readonly [number, number][], origin: Vec) {
    const { squares, scale } = this.old!, side = sideAt(this.scale), wide = (sideAt(scale) * this.scale) / scale;
    ctx.save(), ctx.beginPath();
    for (const [i, j] of missing) ctx.rect(origin.x + i * side, origin.y + j * side, side, side);
    ctx.clip();
    for (const [key, { pic }] of squares) if (pic) { const j = Math.round(key / WIDE), i = key - j * WIDE; ctx.drawImage(pic, origin.x + i * wide, origin.y + j * wide, wide, wide); }
    ctx.restore();
  }

  private paint(g: IsoGrid, i: number, j: number, part: Rect): HTMLCanvasElement {
    // Thousands of small shapes hold up the graphics card for longer than anything here can see. The processor draws them, in time
    // that is counted, and the graphics card only gets the picture.
    const { desk, scale: s, dpr } = this, side = sideAt(s);
    if (desk.width !== side) desk.width = desk.height = side;
    const ctx = desk.getContext('2d', { willReadFrequently: true })!;
    ctx.clearRect(0, 0, side, side);
    // As `project` has it, for a corner of a tile. `a`: how far a tile goes to the side.
    const a = TILE * s, X = (x: number, y: number) => (x - y) * a - i * side, Y = (x: number, y: number, h: number) => ((x + y) * a) / 2 - h * STEP * s - j * side;
    const tops = COLOURS.map(() => new Path2D()), edges = new Path2D();
    // Tiles side by side at one height are one long face, and so are the lines along them: much quicker from far away.
    let from = 0, to = -1, row = -1, high = 0, below = 0, start = 0; // `below`: how high the line under this row lies, plus one, from `start`
    const beside = new Map<number, [number, number, number]>(); // the lines down between two columns: how high, from and to which row
    const face = () => {
      if (to < from) return;
      const p = tops[high], x = X(from, row), y = Y(from, row, high), n = (to + 1 - from) * a;
      p.moveTo(x, y), p.lineTo(x + n, y + n / 2), p.lineTo(x + n - a, y + (n + a) / 2), p.lineTo(x - a, y + a / 2), p.closePath();
    };
    const under = (x: number, z: number) => { if (below) edges.moveTo(X(start, row + 1), Y(start, row + 1, below - 1)), edges.lineTo(X(x, row + 1), Y(x, row + 1, below - 1)); (below = z), (start = x); };
    const down = (x: number, [z, y0, y1]: [number, number, number]) => { edges.moveTo(X(x + 1, y0), Y(x + 1, y0, z)), edges.lineTo(X(x + 1, y1), Y(x + 1, y1, z)); };
    tilesIn(g, part, (x, y) => {
      const k = y * g.w + x, t = g.tiles[k], east = x + 1 < g.w ? g.tiles[k + 1] : undefined, south = g.tiles[k + g.w];
      if (y !== row || x !== to + 1) face(), under(to + 1, 0), (from = to = x), (row = y), (high = t.h);
      else if (t.h === high) to = x;
      else face(), (from = to = x), (high = t.h);
      const z = !t.ramp && south && !south.ramp && south.h !== t.h ? Math.max(south.h, t.h) + 1 : 0;
      if (z !== below) under(x, z);
      if (t.ramp || !east || east.ramp || east.h === t.h) return;
      const top = Math.max(east.h, t.h), had = beside.get(x);
      if (had && had[0] === top && had[2] === y) return void had[2]++;
      if (had) down(x, had);
      beside.set(x, [top, y, y + 1]);
    });
    face(), under(to + 1, 0), beside.forEach((line, x) => down(x, line));
    tops.forEach((p, h) => ((ctx.fillStyle = `${COLOURS[h]}80`), ctx.fill(p)));
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 2 * dpr), ctx.stroke(edges);
    if (s >= 2) tilesIn(g, part, (x, y) => {
      const t = g.tiles[y * g.w + x], sign = this.digit(t.ramp ? '↕' : String(t.h));
      ctx.drawImage(sign, Math.round(X(x, y) - sign.width / 2), Math.round(Y(x + 0.5, y + 0.5, t.h + (t.ramp ? 0.5 : 0)) - sign.height / 2));
    });
    ctx.getImageData(0, 0, 1, 1); // so it is drawn now
    const pic = document.createElement('canvas');
    (pic.width = pic.height = side), pic.getContext('2d')!.drawImage(desk, 0, 0);
    return pic;
  }

  /** A number with its dark rim, written once: writing thousands of them is slow. */
  private digit(text: string): HTMLCanvasElement {
    let pic = this.digits.get(text);
    if (!pic) {
      const { dpr } = this, side = 2 * Math.ceil(10 * dpr), ctx = ((pic = document.createElement('canvas')), (pic.width = pic.height = side), pic.getContext('2d')!);
      (ctx.font = `600 ${11 * dpr}px ${FONT}, system-ui`), (ctx.textAlign = 'center'), (ctx.lineWidth = 3 * dpr), (ctx.strokeStyle = DARK), (ctx.fillStyle = '#fff');
      ctx.strokeText(text, side / 2, side / 2 + 4 * dpr), ctx.fillText(text, side / 2, side / 2 + 4 * dpr);
      this.digits.set(text, pic);
    }
    return pic;
  }

  /** Lets go of the squares that were not on screen for the longest time. */
  private tidy() {
    const size = sideAt(this.scale) ** 2;
    let left = this.squares.size - Math.floor(MOST / size);
    if (left <= 0) return;
    for (const [key, q] of [...this.squares].sort((a, b) => a[1].used - b[1].used)) { if (left-- <= 0 || q.used === this.count) return; this.squares.delete(key); }
  }
}
