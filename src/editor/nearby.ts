// What stands near a place, without looking closely at the rest. A big level has a hundred thousand things: working out for
// each of them which tiles it is on takes longer than a picture may, while a look at where it is costs next to nothing.

import { CABIN, footprint, isWide, type Thing } from '../world/levelFile';
import { FAR } from '../library/shapes';

const BY = 2; // tiles: closer than this something can be in the way without being on the same tile
/** Nothing meets anything further away than this: shapes from the library go to FAR on either side, turned any way, and there are two of them. */
export const REACH = 2 * Math.max(CABIN, Math.ceil(FAR * Math.SQRT2)) + BY;

/** Everything that can be on or right beside these tiles, in the order it is in. */
export function about(things: readonly Thing[], x0: number, y0: number, x1 = x0, y1 = y0): Thing[] {
  const out: Thing[] = [], left = x0 - REACH, top = y0 - REACH, right = x1 + REACH, low = y1 + REACH;
  for (const t of things) if (t.x >= left && t.x <= right && t.y >= top && t.y <= low) out.push(t);
  return out;
}
export function aboutAll(things: readonly Thing[], cells: Iterable<{ x: number; y: number }>): Thing[] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { x, y } of cells) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  return about(things, x0, y0, x1, y1);
}

/** All but these. For a few it finds where they are and copies the rest in one go, which takes a tenth of the time in a big level. */
export function without(things: Thing[], gone: ReadonlySet<Thing>): Thing[] {
  if (gone.size > 40) return things.filter((t) => !gone.has(t));
  const at = [...gone].map((t) => things.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b), out = things.slice();
  for (let n = 0; n < at.length; n++) out.copyWithin(at[n] - n, at[n] + 1, at[n + 1] ?? things.length);
  return (out.length -= at.length), out;
}

/** What is wide is on its own tile too, though nothing of it may stand there. */
export const tilesOf = (t: Thing): [number, number][] => (isWide(t.kind) ? [[t.x, t.y], ...footprint(t)] : footprint(t));
const keyOf = (x: number, y: number) => (y + 4096) * 65536 + x + 4096;

/** Things by the tiles they are on, for when a great many are tried out. */
export class Nearby {
  private readonly on = new Map<number, Map<Thing, number>>(); // and when each came
  private count = 0;
  constructor(things: Iterable<Thing> = []) { for (const t of things) this.add(t); }

  add(t: Thing) {
    const n = this.count++;
    for (const [x, y] of tilesOf(t)) { const k = keyOf(x, y), here = this.on.get(k); if (here) here.set(t, n); else this.on.set(k, new Map([[t, n]])); }
  }
  delete(t: Thing) { for (const [x, y] of tilesOf(t)) this.on.get(keyOf(x, y))?.delete(t); }
  /** What is on this tile. */
  at(x: number, y: number): Thing[] { return [...(this.on.get(keyOf(x, y))?.keys() ?? [])]; }
  /** What can be in the way of this one, in the order it came. */
  near(t: Thing): Thing[] {
    const out = new Map<Thing, number>();
    let x0 = t.x, y0 = t.y, x1 = t.x, y1 = t.y;
    for (const [x, y] of tilesOf(t)) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    for (let y = y0 - BY; y <= y1 + BY; y++) for (let x = x0 - BY; x <= x1 + BY; x++) this.on.get(keyOf(x, y))?.forEach((n, o) => out.set(o, n));
    return [...out].sort((a, b) => a[1] - b[1]).map(([o]) => o);
  }
}
