// What View draws over a level is thousands of tiles from far away, too many to draw in every picture. It is drawn once, in
// squares that are kept: moving the view only lays the squares side by side, and a change draws the few squares it touches again.

import type { Vec } from '../movement';
import type { Rect } from '../world/near';
import type { Camera } from './camera';
import { onLevel } from './far';

const WIDE = 2 ** 20, FRAME = 6; // the ms a frame may spend on new squares
const MOST = 64 * 512 ** 2; // px of kept squares, 64 MB

/** `pic`: none if there is nothing in it. `known`: the version of the level it was last held against. */
interface Square { pic?: HTMLCanvasElement; mark: number; known: number; used: number }

/** Where a square is: (left, top) of the picture is in its corner. All in device px. */
export interface Corner { left: number; top: number; scale: number; dpr: number }
/** What is drawn in the squares. */
export interface Overlay {
  /** Another one starts from nothing. */
  readonly name: string;
  /** Drawn from pictures the graphics card has, which it lays down faster than the processor. */
  readonly pictures?: boolean;
  /** How far lines and numbers reach into a square from beside it, in px of the page. */
  more(scale: number): number;
  /** A number that changes when what is drawn in this part does, 0 if that is nothing. */
  mark(part: Rect, scale: number): number;
  paint(ctx: CanvasRenderingContext2D, part: Rect, at: Corner): void;
}

/** How wide a square is, in device px. From far away they are smaller, so that none holds more land than can be drawn in a frame. */
export const sideAt = (scale: number) => { let side = 512; while (side > 32 && side / scale > 1024) side /= 2; return side; };
/** The part of the level that can show in a square, with room for what reaches into it from beside it. */
export function partIn(i: number, j: number, scale: number, dpr: number, more: number): Rect {
  const side = sideAt(scale) / scale, by = (more * dpr) / scale;
  return { left: i * side - by, top: j * side - by, right: (i + 1) * side + by, bottom: (j + 1) * side + by };
}
export const mix = (n: number, v: number) => { n = Math.imul(n ^ v, 16777619); return n ^ (n >>> 15); };

export class Kept {
  private squares = new Map<number, Square>();
  private old?: { squares: Map<number, Square>; scale: number }; // of the zoom before, shown until there are new ones
  private readonly desk = document.createElement('canvas'); // where a square is drawn, by the processor
  private name = '';
  private of: readonly unknown[] = [];
  private stamp = 0; // counts the versions of the land there have been
  private scale = 0;
  private dpr = 0;
  private count = 0;

  /** Lets go of everything, for when the view is switched off. */
  forget() { this.squares.clear(), (this.old = undefined); }

  /** Draws it over the level. `of`: what it goes by, looked at again when any of that is another. `moving`: the view is moving. True while there is more to draw. */
  draw(ctx: CanvasRenderingContext2D, what: Overlay, of: readonly unknown[], g: { w: number; h: number }, origin: Vec, cam: Camera, moving: boolean): boolean {
    const { scale: s, dpr, w, h } = cam, began = performance.now(), side = sideAt(s);
    if (of.length !== this.of.length || of.some((v, i) => v !== this.of[i])) (this.of = of), this.stamp++;
    if (dpr !== this.dpr || what.name !== this.name) this.forget(), (this.dpr = dpr), (this.name = what.name);
    if (s !== this.scale) {
      if ([...this.squares.values()].some((q) => q.used === this.count)) this.old = { squares: this.squares, scale: this.scale };
      (this.squares = new Map()), (this.scale = s);
    }
    this.count++;
    const i0 = Math.floor(-origin.x / side), j0 = Math.floor(-origin.y / side), i1 = Math.floor((w - 1 - origin.x) / side), j1 = Math.floor((h - 1 - origin.y) / side), missing: [number, number][] = [];
    let n = 0, more = false;
    /** The square, made or made again if there is time for it. */
    const get = (i: number, j: number) => {
      const key = j * WIDE + i, had = this.squares.get(key), part = partIn(i, j, s, dpr, what.more(s));
      if (had) had.used = this.count;
      if (had?.known === this.stamp) return had;
      if (n++ && performance.now() - began > FRAME) return (more = true), had;
      const mark = onLevel(part, g.w, g.h) ? what.mark(part, s) : 0;
      if (had?.mark === mark) return (had.known = this.stamp), had;
      const q: Square = { pic: mark ? this.paint(what, i, j, part) : undefined, mark, known: this.stamp, used: this.count };
      this.squares.set(key, q);
      return q;
    };
    // The one that was looked at the longest time ago goes first, or those at the bottom would wait for as long as something is dragged.
    const all: { i: number; j: number; known: number }[] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) all.push({ i, j, known: this.squares.get(j * WIDE + i)?.known ?? -1 });
    if (all.some((q) => q.known !== all[0].known)) all.sort((a, b) => a.known - b.known);
    for (const { i, j } of all) {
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

  private paint(what: Overlay, i: number, j: number, part: Rect): HTMLCanvasElement {
    // Thousands of small shapes hold up the graphics card for longer than anything here can see. The processor draws them, in time
    // that is counted, and the graphics card only gets the picture.
    const { desk, scale, dpr } = this, side = sideAt(scale), at = { left: i * side, top: j * side, scale, dpr }, pic = document.createElement('canvas');
    pic.width = pic.height = side;
    if (what.pictures) return what.paint(pic.getContext('2d')!, part, at), pic;
    if (desk.width !== side) desk.width = desk.height = side;
    const ctx = desk.getContext('2d', { willReadFrequently: true })!;
    ctx.clearRect(0, 0, side, side);
    what.paint(ctx, part, at);
    ctx.getImageData(0, 0, 1, 1); // so it is drawn now
    pic.getContext('2d')!.drawImage(desk, 0, 0);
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
