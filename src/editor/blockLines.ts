// The line round what nobody walks through, as the editor draws it over a level: the shape that was drawn for something from
// the art library, a ring for a trunk or a stone, and the walls of a cabin.

import { CABIN, type Level, type Thing } from '../world/levelFile';
import { shapeOf, TRUNK, type Body } from '../world/blocks';
import { TILE } from '../world/constants';
import { project, surfaceZ } from '../world/iso';
import { Near, type Rect } from '../world/near';
import { cornerOf } from '../world/offGrid';
import { feetOf } from '../world/way';
import type { Vec } from '../movement';

const RING = Array.from({ length: 24 }, (_, i) => [TRUNK * Math.cos(i * Math.PI / 12), TRUNK * Math.sin(i * Math.PI / 12)] as const);
const WALLS = shapeOf([0, 0, CABIN, CABIN]);

/** Adds the line round it to a path. `at`: where a place on the ground is on the canvas. */
export function trace(to: Path2D, b: Body, at: (x: number, y: number) => readonly [number, number]) {
  (b.shape?.edge ?? RING).forEach(([x, y], i) => { const p = at(b.x + x, b.y + y); if (i) to.lineTo(...p); else to.moveTo(...p); });
  to.closePath();
}
type Line = Body & { z: number };
/** All of them in a level, to be found by the part of the picture they are in. */
export function linesOf(l: Level, things: readonly Thing[]): Near<Line> {
  const out = new Near<Line>();
  for (const t of things) {
    const c = t.kind === 'cabin' ? cornerOf(t) : undefined, all: readonly Body[] = c ? [{ x: c.x * TILE, y: c.y * TILE, shape: WALLS }] : feetOf(t);
    for (const b of all) {
      const z = surfaceZ(l.grid, b.x, b.y), spots = (b.shape?.edge ?? RING).map(([x, y]) => project(b.x + x, b.y + y, z)), x = spots.map((p) => p.x), y = spots.map((p) => p.y);
      out.add({ ...b, z }, { left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y) });
    }
  }
  return out;
}
/** One path round all that is in this part of the picture. */
export function linesIn(all: Near<Line>, part: Rect, at: (x: number, y: number, z: number) => readonly [number, number]): Path2D {
  const out = new Path2D();
  for (const b of all.in(part)) trace(out, b, (x, y) => at(x, y, b.z));
  return out;
}
export type Lines = Near<Line>;
/** The part of the picture that is on the screen. */
export const partOf = (origin: Vec, s: number, w: number, h: number): Rect => ({ left: -origin.x / s, top: -origin.y / s, right: (w - origin.x) / s, bottom: (h - origin.y) / s });
