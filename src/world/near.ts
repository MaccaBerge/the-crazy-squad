// Finding what is near a part of the level without looking at the rest of it, however big the level is. No Phaser.

import { TILE } from './constants';
import { MAX_HEIGHT, STEP, type IsoGrid } from './iso';

export interface Rect { left: number; top: number; right: number; bottom: number }
const CELL = 256, WIDE = 2 ** 20; // px a side of a cell

/** Things by where they are, each with a box that does not change. */
export class Near<T> {
  private readonly cells = new Map<number, { t: T; box: Rect }[]>();
  private readonly boxes = new Map<T, Rect>();
  get size() { return this.boxes.size; }

  add(t: T, box: Rect) {
    this.boxes.set(t, box);
    this.each(box, (k) => { const on = this.cells.get(k); if (on) on.push({ t, box }); else this.cells.set(k, [{ t, box }]); });
  }
  delete(t: T) {
    const box = this.boxes.get(t);
    if (!box) return;
    this.boxes.delete(t);
    this.each(box, (k) => { const left = this.cells.get(k)!.filter((o) => o.t !== t); if (left.length) this.cells.set(k, left); else this.cells.delete(k); });
  }
  private each({ left, top, right, bottom }: Rect, visit: (cell: number) => void) {
    for (let j = Math.floor(top / CELL); j <= Math.floor(bottom / CELL); j++) for (let i = Math.floor(left / CELL); i <= Math.floor(right / CELL); i++) visit(j * WIDE + i);
  }
  /** Everything whose box touches this one, each once, in no order. */
  in(r: Rect): T[] {
    const out: T[] = [], many = Math.floor(r.left / CELL) !== Math.floor(r.right / CELL) || Math.floor(r.top / CELL) !== Math.floor(r.bottom / CELL), i0 = Math.floor(r.left / CELL), j0 = Math.floor(r.top / CELL);
    for (let j = j0; j <= Math.floor(r.bottom / CELL); j++) for (let i = i0; i <= Math.floor(r.right / CELL); i++)
      for (const { t, box } of this.cells.get(j * WIDE + i) ?? [])
        // One that lies in several cells counts in the first of them that is looked at.
        if (box.left <= r.right && box.right >= r.left && box.top <= r.bottom && box.bottom >= r.top && (!many || (Math.max(i0, Math.floor(box.left / CELL)) === i && Math.max(j0, Math.floor(box.top / CELL)) === j))) out.push(t);
    return out;
  }
}

/** Every tile that can be seen in this part of the screen, row by row. `high`: the highest land there is, in levels. */
export function tilesIn(g: Pick<IsoGrid, 'w' | 'h'>, r: Rect, visit: (x: number, y: number) => void, high = MAX_HEIGHT + 1) {
  const least = Math.floor((2 * r.top) / TILE) - 2, most = Math.ceil((2 * (r.bottom + high * STEP)) / TILE), left = Math.floor(r.left / TILE) - 1, right = Math.ceil(r.right / TILE) + 1; // x + y, and x - y
  for (let y = Math.max(0, Math.floor((least - right) / 2)); y < Math.min(g.h, Math.ceil((most - left) / 2) + 1); y++)
    for (let x = Math.max(0, least - y, left + y); x <= Math.min(g.w - 1, most - y, right + y); x++) visit(x, y);
}
export const rectAt = (v: { x: number; y: number; w: number; h: number }, more = 0): Rect => ({ left: v.x - more, top: v.y - more, right: v.x + v.w + more, bottom: v.y + v.h + more });
