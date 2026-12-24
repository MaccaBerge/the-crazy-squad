// Heights, one of the views that View draws over a level: a colour and a number for how high every tile lies, and a line where
// stairs are needed. In a big level that is thousands of tiles, so they are drawn once, in squares that are kept: moving the view
// only lays the squares side by side, and a change draws the few squares it touches again.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt, type IsoGrid } from '../world/iso';
import { tilesIn, type Rect } from '../world/near';
import type { Camera } from './camera';
import { onLevel } from './far';

export const SIDE = 512; // device px: a square
const WIDE = 2 ** 20, FRAME = 6; // the ms a frame may spend on new squares
const MOST = 64; // squares that are kept, a megabyte each
const DARK = '#241520', COLOURS = ['#2b4a8f', '#2f7fb0', '#36a894', '#7fc25a', '#d8c84a', '#eb9a3c', '#e0603f', '#c23a6b'], FONT = "'Figtree Variable'";

/** `pic`: none if there is no land in it. `known`: the version of the level it was last held against. */
interface Square { pic?: HTMLCanvasElement; mark: number; known: number; used: number }

/** The part of the level that can show in a square, with room for the numbers and lines that reach into it from beside it. */
export function partIn(i: number, j: number, scale: number, dpr: number): Rect {
  const side = SIDE / scale, more = (12 * dpr) / scale;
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
    const { scale: s, dpr, w, h } = cam, began = performance.now();
    if (g !== this.grid || version !== this.version) (this.grid = g), (this.version = version), this.stamp++;
    if (dpr !== this.dpr) this.forget(), (this.dpr = dpr);
    if (s !== this.scale) {
      if ([...this.squares.values()].some((q) => q.used === this.count)) this.old = { squares: this.squares, scale: this.scale };
      (this.squares = new Map()), (this.scale = s);
    }
    this.count++;
    const i0 = Math.floor(-origin.x / SIDE), j0 = Math.floor(-origin.y / SIDE), i1 = Math.floor((w - 1 - origin.x) / SIDE), j1 = Math.floor((h - 1 - origin.y) / SIDE), missing: [number, number][] = [];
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
      if (!q) missing.push([i, j]); else if (q.pic) ctx.drawImage(q.pic, origin.x + i * SIDE, origin.y + j * SIDE);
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
    const { squares, scale } = this.old!, side = (SIDE * this.scale) / scale;
    ctx.save(), ctx.beginPath();
    for (const [i, j] of missing) ctx.rect(origin.x + i * SIDE, origin.y + j * SIDE, SIDE, SIDE);
    ctx.clip();
    for (const [key, { pic }] of squares) if (pic) { const j = Math.round(key / WIDE), i = key - j * WIDE; ctx.drawImage(pic, origin.x + i * side, origin.y + j * side, side, side); }
    ctx.restore();
  }

  private paint(g: IsoGrid, i: number, j: number, part: Rect): HTMLCanvasElement {
    const pic = document.createElement('canvas'), ctx = ((pic.width = pic.height = SIDE), pic.getContext('2d')!), { scale: s, dpr } = this;
    const at = (x: number, y: number, h: number) => { const p = project(x * TILE, y * TILE, h * STEP); return [p.x * s - i * SIDE, p.y * s - j * SIDE] as const; };
    const tops = COLOURS.map(() => new Path2D()), edges = new Path2D();
    // Tiles side by side at one height are one long face, which is much quicker from far away.
    let from = 0, to = -1, row = -1, high = 0;
    const face = () => {
      if (to < from) return;
      const p = tops[high];
      p.moveTo(...at(from, row, high)), p.lineTo(...at(to + 1, row, high)), p.lineTo(...at(to + 1, row + 1, high)), p.lineTo(...at(from, row + 1, high)), p.closePath();
    };
    tilesIn(g, part, (x, y) => {
      const t = tileAt(g, x, y)!, east = tileAt(g, x + 1, y), south = tileAt(g, x, y + 1);
      if (y === row && x === to + 1 && t.h === high) to = x; else face(), (from = to = x), (row = y), (high = t.h);
      if (t.ramp) return;
      if (east && !east.ramp && east.h !== t.h) { const z = Math.max(east.h, t.h); edges.moveTo(...at(x + 1, y, z)), edges.lineTo(...at(x + 1, y + 1, z)); }
      if (south && !south.ramp && south.h !== t.h) { const z = Math.max(south.h, t.h); edges.moveTo(...at(x, y + 1, z)), edges.lineTo(...at(x + 1, y + 1, z)); }
    });
    face();
    tops.forEach((p, h) => ((ctx.fillStyle = `${COLOURS[h]}80`), ctx.fill(p)));
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 2 * dpr), ctx.stroke(edges);
    if (s >= 2) tilesIn(g, part, (x, y) => {
      const t = tileAt(g, x, y)!, [X, Y] = at(x + 0.5, y + 0.5, t.h + (t.ramp ? 0.5 : 0)), sign = this.digit(t.ramp ? '↕' : String(t.h));
      ctx.drawImage(sign, Math.round(X - sign.width / 2), Math.round(Y - sign.height / 2));
    });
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
    let left = this.squares.size - MOST;
    if (left <= 0) return;
    for (const [key, q] of [...this.squares].sort((a, b) => a[1].used - b[1].used)) { if (left-- <= 0 || q.used === this.count) return; this.squares.delete(key); }
  }
}
