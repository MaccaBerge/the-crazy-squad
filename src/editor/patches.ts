// Which things belong together: all of one sort, such as trees, that stand close to each other. One patch is worked out when it is
// asked for, from the thing that is pointed at, and kept. So a thing is always in the same one. No screen (patches.test.ts).

import { goOn, type Slices } from '../slices';
import { TILE } from '../world/constants';
import type { Thing } from '../world/levelFile';
import type { Census } from './areas';
import { groupOf, LOOSEST, type Eraser } from './eraser';

/** Those of one sort by where they are: the first in each cell, and after each the next. */
interface Cells { from: Int32Array; next: Int32Array; across: number; down: number; /** px: of a cell, and how close two have to be. */ side: number; far: number }

export class Patches {
  readonly found: ReadonlySet<Thing>[] = [];
  private readonly sorts: number[]; // of each kind, a number for all that count as the same
  private readonly names: string[] = [];
  private readonly cells = new Map<number, Cells>();
  private work?: { t: Thing; steps: Slices<ReadonlySet<Thing>> };

  constructor(private readonly c: Census, private readonly e: Pick<Eraser, 'loose' | 'alike'>) {
    this.sorts = c.kinds.map((k) => { const name = e.alike ? groupOf(k) : k, had = this.names.indexOf(name); return had < 0 ? this.names.push(name) - 1 : had; });
  }

  /** The patch this one is in. Undefined while it is still being worked out: a gigantic one takes a few frames. */
  of(t: Thing, ms = 6): ReadonlySet<Thing> | undefined {
    const had = this.found.find((p) => p.has(t));
    if (had) return had;
    if (this.work?.t !== t) this.work = { t, steps: this.grow(t) };
    const done = goOn(this.work.steps, ms);
    if (!done) return;
    this.work = undefined, this.found.push(done.value);
    return done.value;
  }

  private laid(sort: number): Cells {
    const had = this.cells.get(sort);
    if (had) return had;
    // Small plants stand everywhere, so they only belong together when they are really close.
    const { c, e: { loose } } = this, small = c.kinds.some((k, n) => this.sorts[n] === sort && groupOf(k) === 'Small plants'), far = ((small ? 0.3 : 1) * loose + 0.5) * TILE, side = Math.ceil(far), { w, h } = c.level.grid, across = Math.floor((w * TILE) / side) + 1, down = Math.floor((h * TILE) / side) + 1, from = new Int32Array(across * down).fill(-1), next = new Int32Array(c.things.length);
    for (let i = 0; i < next.length; i++) if (this.sorts[c.sort[i]] === sort) { const k = Math.floor(c.px[2 * i + 1] / side) * across + Math.floor(c.px[2 * i] / side); (next[i] = from[k]), (from[k] = i); }
    const all = { from, next, across, down, side, far };
    return this.cells.set(sort, all), all;
  }

  private *grow(t: Thing): Slices<ReadonlySet<Thing>> {
    const { c, e: { loose } } = this, first = c.things.indexOf(t);
    if (first < 0) return new Set([t]);
    const sort = this.sorts[c.sort[first]], out = new Set<Thing>();
    if (loose > LOOSEST) { for (let i = 0; i < c.things.length; i++) if (this.sorts[c.sort[i]] === sort) out.add(c.things[i]); return out; }
    const { from, next: kept, across, down, side, far } = this.laid(sort), most = far * far, left = from.slice(), next = kept.slice(), line = [first], { px } = c;
    for (let n = 0; n < line.length; n++) {
      const a = line[n], x = px[2 * a], y = px[2 * a + 1], i = Math.floor(x / side), j = Math.floor(y / side);
      out.add(c.things[a]);
      for (let v = Math.max(0, j - 1); v <= Math.min(down - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(across - 1, i + 1); u++) {
        const k = v * across + u;
        for (let b = left[k], before = -1; b >= 0; ) {
          const after = next[b], near = (px[2 * b] - x) ** 2 + (px[2 * b + 1] - y) ** 2 <= most;
          if (near) { if (before < 0) left[k] = after; else next[before] = after; if (b !== first) line.push(b); } else before = b;
          b = after;
        }
      }
      if (n % 500 === 499) yield;
    }
    return out;
  }
}
