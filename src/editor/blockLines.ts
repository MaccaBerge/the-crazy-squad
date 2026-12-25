// The line round what nobody walks through, as the editor draws it over a level: the shape that was drawn for something from
// the art library, a ring for a trunk or a stone, and the walls of a cabin.

import { CABIN, MAX_HEIGHT, type Level, type Thing } from '../world/levelFile';
import { shapeOf, TRUNK, type Body, type Shape } from '../world/blocks';
import { TILE } from '../world/constants';
import { project, STEP, surfaceZ } from '../world/iso';
import type { Rect } from '../world/near';
import { cornerOf } from '../world/offGrid';
import { feetOf } from '../world/way';
import type { Vec } from '../movement';
import { mix } from './kept';

const RING = Array.from({ length: 24 }, (_, i) => [TRUNK * Math.cos(i * Math.PI / 12), TRUNK * Math.sin(i * Math.PI / 12)] as const);
const WALLS = shapeOf([0, 0, CABIN, CABIN]);

/** Adds the line round it to a path. `at`: where a place on the ground is on the canvas. */
export function trace(to: Path2D, b: Body, at: (x: number, y: number) => readonly [number, number]) {
  (b.shape?.edge ?? RING).forEach(([x, y], i) => { const p = at(b.x + x, b.y + y); if (i) to.lineTo(...p); else to.moveTo(...p); });
  to.closePath();
}
/** `mark`: a number for where it is and how it looks. */
type Line = Body & { z: number; box: Rect; mark: number };
const CELL = 256, WIDE = 2 ** 20, FAR = 330; // px a side of a cell; how far from the tile it is on anything reaches
const numbers = new WeakMap<Shape, number>(); // a shape is never changed, only replaced
let shapes = 0;
const numberOf = (s?: Shape) => { if (!s) return 0; let n = numbers.get(s); if (!n) numbers.set(s, (n = ++shapes)); return n; };

/** All of them in a level, to be found by the part of the picture they are in. A line is only worked out when someone looks near it. */
export class Lines {
  private readonly on = new Map<number, Thing[]>();
  private readonly made = new Map<number, Line[]>();

  constructor(private readonly level: Level, things: readonly Thing[]) {
    for (const t of things) {
      const k = Math.floor(((t.x + t.y) * TILE) / 2 / CELL) * WIDE + Math.floor(((t.x - t.y) * TILE) / CELL), here = this.on.get(k);
      if (here) here.push(t); else this.on.set(k, [t]);
    }
  }
  private cell(k: number): Line[] {
    let out = this.made.get(k);
    if (out) return out;
    this.made.set(k, (out = []));
    for (const t of this.on.get(k) ?? []) {
      const c = t.kind === 'cabin' ? cornerOf(t) : undefined, all: readonly Body[] = c ? [{ x: c.x * TILE, y: c.y * TILE, shape: WALLS }] : feetOf(t);
      for (const b of all) {
        const z = surfaceZ(this.level.grid, b.x, b.y), spots = (b.shape?.edge ?? RING).map(([x, y]) => project(b.x + x, b.y + y, z)), x = spots.map((p) => p.x), y = spots.map((p) => p.y);
        out.push({ ...b, z, box: { left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y) }, mark: mix(mix(mix(numberOf(b.shape) + 1, Math.round(b.x * 8)), Math.round(b.y * 8)), Math.round(z * 8)) });
      }
    }
    return out;
  }
  in(r: Rect): Line[] {
    const out: Line[] = [];
    for (let j = Math.floor((r.top - FAR) / CELL); j <= Math.floor((r.bottom + FAR + MAX_HEIGHT * STEP) / CELL); j++) for (let i = Math.floor((r.left - FAR) / CELL); i <= Math.floor((r.right + FAR) / CELL); i++)
      if (this.on.has(j * WIDE + i)) for (const b of this.cell(j * WIDE + i)) if (b.box.left <= r.right && b.box.right >= r.left && b.box.top <= r.bottom && b.box.bottom >= r.top) out.push(b);
    return out;
  }
  /** Another number when something else is drawn in this part. */
  mark(r: Rect) { return this.in(r).reduce((n, b) => mix(n, b.mark), 7); }
}
/** One path round all that is in this part of the picture. */
export function linesIn(all: Lines, part: Rect, at: (x: number, y: number, z: number) => readonly [number, number]): Path2D {
  const out = new Path2D();
  for (const b of all.in(part)) trace(out, b, (x, y) => at(x, y, b.z));
  return out;
}
/** The part of the picture that is on the screen. */
export const partOf = (origin: Vec, s: number, w: number, h: number): Rect => ({ left: -origin.x / s, top: -origin.y / s, right: (w - origin.x) / s, bottom: (h - origin.y) / s });
