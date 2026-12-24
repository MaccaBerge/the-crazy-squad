// The Painterly picture from far away. Much of a big level is on screen then, and nobody can see a leaf move. So the level is
// painted once in squares, made small, and the squares are kept: panning only lays them side by side, and a change paints the
// few squares it touches again. Until a square is painted, plain colours stand in for it (small.ts).

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP } from '../world/iso';
import { MAX_HEIGHT, type Level } from '../world/levelFile';
import { rectAt, type Rect } from '../world/near';
import type { View } from '../world/painterly/stage';
import { numberOf, type Places } from './places';
import { smallOf, type Colours } from './small';

const SIDE = 512, WIDE = 2 ** 20; // px of the level: a square
const FRAME = 9; // ms a frame may spend on painting squares
const MOST = 48e6; // px of kept squares

interface Square { mark: number; pic: HTMLCanvasElement; k: number; used: number }
/** Paints this part of a level at one px for each px of the level, on a canvas whose top left corner is the part's. */
export type Paint = (part: View, l: Level, places: Places) => HTMLCanvasElement;

export class FarPicture {
  readonly canvas = document.createElement('canvas');
  private readonly squares = new Map<number, Square>();
  
  private known = ''; // what the plain colours are of
  private made = 0;
  private under?: HTMLCanvasElement;
  private frame = 0;

  constructor(private readonly paint: Paint) {}
  /** The art changed: everything is painted anew. */
  forget() { this.squares.clear(), (this.known = ''); }

  /** Draws the level where a canvas of this size shows it. `key`: the version of the level, `light`: what else it is painted by. True while there is more to paint. */
  draw(size: { width: number; height: number }, l: Level, places: Places, key: string, light: string, origin: Vec, scale: number, colours: () => Colours, gain: readonly number[]): boolean {
    const { canvas, squares } = this, { w, h } = l.grid, began = performance.now(), ctx = canvas.getContext('2d', { alpha: false })!;
    if (canvas.width !== size.width || canvas.height !== size.height) (canvas.width = size.width), (canvas.height = size.height);
    if (this.under && (this.under.width !== w || this.under.height !== h)) this.forget();
    this.frame++;
    const view: View = { x: -origin.x / scale, y: -origin.y / scale, w: size.width / scale, h: size.height / scale }, lit = numberOf(light), shown = this.shown(view, w, h);
    // Only where a square is missing do the plain colours show.
    if (!this.under || !this.known || (this.known !== key && began - this.made > 500 && shown.some(({ i, j }) => !squares.has(j * WIDE + i)))) (this.known = key), (this.under = smallOf(l, colours())), (this.made = performance.now());
    (ctx.fillStyle = '#050219'), ctx.fillRect(0, 0, canvas.width, canvas.height);
    (ctx.imageSmoothingEnabled = true), (ctx.imageSmoothingQuality = 'low');
    // One px a tile, laid down as the tiles lie.
    ctx.setTransform(TILE * scale, (TILE / 2) * scale, -TILE * scale, (TILE / 2) * scale, origin.x, origin.y), ctx.drawImage(this.under!, 0, 0);
    // And in about the light of the hour. The plants on it take some of its colour away.
    const grey = (gain[0] + gain[1] + gain[2]) / 3;
    (ctx.globalCompositeOperation = 'multiply'), (ctx.fillStyle = `rgb(${gain.map((v) => Math.min(255, Math.round((v + 2 * grey) * 85))).join()})`), ctx.fillRect(0, 0, w, h), (ctx.globalCompositeOperation = 'source-over'), ctx.setTransform(1, 0, 0, 1, 0, 0);
    let k = 1;
    while (k / 2 >= scale && k > 1 / 32) k /= 2;
    const todo: { i: number; j: number; mark: number; far: number }[] = [];
    for (const { i, j, r } of shown) {
      const mark = Math.imul(places.mark(r) ^ lit, 16777619), had = squares.get(j * WIDE + i);
      if (had) (had.used = this.frame), this.lay(ctx, had, i, j, origin, scale);
      if (!had || had.mark !== mark || had.k < k) todo.push({ i, j, mark, far: (had ? 1e9 : 0) + Math.hypot(r.left + SIDE / 2 - view.x - view.w / 2, r.top + SIDE / 2 - view.y - view.h / 2) });
    }
    // What was changed is painted first: that is where whoever builds is looking. Then from the middle of the view.
    todo.sort((a, b) => (b.far >= 1e9 ? 1 : 0) - (a.far >= 1e9 ? 1 : 0) || a.far - b.far);
    let n = 0;
    for (const { i, j, mark } of todo) {
      if (n && performance.now() - began > FRAME) break;
      n++;
      const made: Square = { mark, k, pic: this.make(l, places, i, j, k, squares.get(j * WIDE + i)?.pic), used: this.frame };
      squares.set(j * WIDE + i, made), this.lay(ctx, made, i, j, origin, scale);
    }
    this.tidy();
    return n < todo.length;
  }

  /** The squares in this view. */
  private shown(view: View, w: number, h: number) {
    const out: { i: number; j: number; r: Rect }[] = [];
    const left = Math.max(view.x, -h * TILE - 140), right = Math.min(view.x + view.w, w * TILE + 140), top = Math.max(view.y, -(MAX_HEIGHT + 1) * STEP - 140), low = Math.min(view.y + view.h, ((w + h) * TILE) / 2 + STEP);
    for (let j = Math.floor(top / SIDE); j * SIDE < low; j++) for (let i = Math.floor(left / SIDE); i * SIDE < right; i++) {
      const r = rectAt({ x: i * SIDE, y: j * SIDE, w: SIDE, h: SIDE });
      if (onLevel(r, w, h)) out.push({ i, j, r });
    }
    return out;
  }

  private lay(ctx: CanvasRenderingContext2D, q: Square, i: number, j: number, origin: Vec, scale: number) {
    // Whole px on both sides, so there is no seam between two squares.
    const x = Math.round(origin.x + i * SIDE * scale), y = Math.round(origin.y + j * SIDE * scale), x1 = Math.round(origin.x + (i + 1) * SIDE * scale), y1 = Math.round(origin.y + (j + 1) * SIDE * scale);
    if (x1 > 0 && y1 > 0 && x < ctx.canvas.width && y < ctx.canvas.height) ctx.drawImage(q.pic, x, y, x1 - x, y1 - y);
  }

  private make(l: Level, places: Places, i: number, j: number, k: number, was?: HTMLCanvasElement): HTMLCanvasElement {
    const part = { x: i * SIDE, y: j * SIDE, w: SIDE, h: SIDE }, from = this.paint(part, l, places), to = was ?? document.createElement('canvas'), ctx = ((to.width = to.height = Math.round(SIDE * k)), to.getContext('2d')!);
    (ctx.imageSmoothingEnabled = true), (ctx.imageSmoothingQuality = 'high');
    ctx.drawImage(from, 0, 0, SIDE, SIDE, 0, 0, to.width, to.height);
    return to;
  }

  /** Lets go of the squares that were not on screen for the longest time. */
  private tidy() {
    let px = 0;
    for (const q of this.squares.values()) px += q.pic.width ** 2;
    if (px <= MOST) return;
    for (const [key, q] of [...this.squares].sort((a, b) => a[1].used - b[1].used)) {
      if (px <= MOST || q.used === this.frame) return;
      (px -= q.pic.width ** 2), this.squares.delete(key);
    }
  }
}

/** Whether any of the level, or a tree on its edge, can be in this part of the screen. */
export function onLevel(r: Rect, w: number, h: number): boolean {
  const l = r.left - 140, t = r.top - 20, rt = r.right + 140, b = r.bottom + (MAX_HEIGHT + 1) * STEP + 140;
  // The level is a diamond: each corner of the part must not lie wholly on the outer side of one of its edges.
  return 2 * b + rt > 0 && 2 * b - l > 0 && 2 * t + l < 2 * w * TILE && 2 * t - rt < 2 * h * TILE && project(0, 0).y < b;
}
