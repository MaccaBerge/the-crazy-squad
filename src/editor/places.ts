// Where everything in a Painterly level is, so that what is near a part of it is found without looking at the rest. It is
// brought up to date after every change, so it does very little for each tile and each thing. No screen.

import { isLight } from '../world/lighting';
import { isHole, STEP } from '../world/iso';
import { MAX_HEIGHT, type Level, type Thing, type ThingKind } from '../world/levelFile';
import type { Rect } from '../world/near';
import { isAir } from '../world/painterly/air';
import { shines } from '../world/painterly/glow';
import { FLORA, isFlora } from '../world/painterly/pack';

const CELL = 128, HIGH = MAX_HEIGHT * STEP; // px of the level a side; how far up the screen high land lifts what stands on it
const mix = (n: number, v: number) => { n = Math.imul(n ^ v, 16777619); return n ^ (n >>> 15); };
const LIT = 1, WORKS = 2, AIRY = 4, SIGN = 8, PLAIN = 16, MOST = 200;
const numbers = new Map<string, number>();
export const numberOf = (s: string) => { let n = numbers.get(s); if (n === undefined) numbers.set(s, (n = numbers.size + 1)); return n; };

function sortOf(kind: ThingKind): number {
  if (isAir(kind)) return AIRY;
  if (!isFlora(kind)) return (isLight(kind) ? LIT : 0) + (kind === 'start' || kind === 'exit' || kind === 'mat' ? SIGN : 0);
  const a = FLORA.get(kind);
  return PLAIN + (a && shines(a) ? LIT : 0) + (a?.card?.effects ? WORKS : 0);
}

/** Where each thing stood when it was made. A few that moved since, or came after, are kept beside it. */
class Index {
  readonly across: number;
  readonly down: number;
  readonly from: Int32Array; // where each cell begins in `order`
  readonly order: Int32Array;
  readonly wide: number[] = []; // those that reach further than the rest
  readonly at: Int32Array; // x and y of each
  readonly kinds: ThingKind[] = [];
  readonly things: Thing[];
  readonly left: number;

  constructor(l: Level) {
    const { w, h } = l.grid, all = (this.things = l.things.slice()), on = new Int32Array(all.length);
    (this.left = 16 * h), (this.across = Math.ceil((16 * (w + h)) / CELL) + 1), (this.down = Math.ceil((8 * (w + h)) / CELL) + 1), (this.at = new Int32Array(all.length * 2));
    const size = this.across * this.down, count = (this.from = new Int32Array(size + 1));
    for (let i = 0; i < all.length; i++) {
      const t = all[i], { x, y } = t;
      (this.at[2 * i] = x), (this.at[2 * i + 1] = y), this.kinds.push(t.kind);
      if (t.turn || t.kind === 'cabin') this.wide.push(i), (on[i] = -1); else count[(on[i] = this.cell(x, y)) + 1]++;
    }
    for (let k = 0; k < size; k++) count[k + 1] += count[k];
    this.order = new Int32Array(all.length - this.wide.length);
    const next = count.slice();
    for (let i = 0; i < all.length; i++) if (on[i] >= 0) this.order[next[on[i]]++] = i;
  }
  cell(x: number, y: number) { return ((8 * (x + y + 1)) >> 7) * this.across + ((16 * (x - y) + this.left) >> 7); }

  /** The things that are not where they were, or undefined when there are too many of them. */
  moved(l: Level): Set<number> | undefined {
    const { things, at, kinds } = this, all = l.things, out = new Set<number>(this.wide);
    if (all.length < things.length || all.length > things.length + MOST || this.left !== 16 * l.grid.h) return;
    for (let i = 0; i < things.length; i++) {
      const t = all[i];
      if (t !== things[i] || t.x !== at[2 * i] || t.y !== at[2 * i + 1] || t.turn || t.kind !== kinds[i]) if (out.add(i).size > this.wide.length + MOST) return;
    }
    for (let i = things.length; i < all.length; i++) out.add(i);
    return out;
  }
}

export class Places {
  /** Things that light up, smoke or such, light in the air, and what has its name over it. */
  readonly lamps: Thing[] = [];
  readonly effects: Thing[] = [];
  readonly airs: Thing[] = [];
  readonly signs: Thing[] = [];
  readonly others: Thing[] = []; // everything that is not a plant or the like
  private readonly index: Index;
  private readonly loose: Set<number>;
  private readonly things: Thing[];
  private marks?: Int32Array;

  /** `was`: the same level before its last change. */
  constructor(private readonly level: Level, was?: Places) {
    const loose = was?.index.moved(level);
    if (was && loose) (this.index = was.index), (this.loose = loose); else (this.index = new Index(level)), (this.loose = new Set(this.index.wide));
    const all = (this.things = level.things.slice()), sorts = new Map<ThingKind, number>();
    for (let i = 0; i < all.length; i++) {
      const { kind } = all[i];
      let s = sorts.get(kind);
      if (s === undefined) sorts.set(kind, (s = sortOf(kind)));
      if (!(s & PLAIN)) this.others.push(all[i]);
      if (!(s & 15)) continue;
      if (s & LIT) this.lamps.push(all[i]);
      if (s & WORKS) this.effects.push(all[i]);
      if (s & AIRY) this.airs.push(all[i]);
      if (s & SIGN) this.signs.push(all[i]);
    }
  }

  /** Everything that may be drawn in this part of the screen, in the order of the level. */
  near(r: Rect): Thing[] {
    const { from, order, across, down, left } = this.index, { loose, things } = this, out: number[] = [];
    const i1 = Math.min(across - 1, (r.right + 160 + left) >> 7), j1 = Math.min(down - 1, (r.bottom + 280 + HIGH) >> 7);
    for (let j = Math.max(0, (r.top - 150) >> 7); j <= j1; j++) for (let i = Math.max(0, (r.left - 160 + left) >> 7); i <= i1; i++) {
      const k = j * across + i;
      for (let n = from[k]; n < from[k + 1]; n++) if (!loose.has(order[n])) out.push(order[n]);
    }
    for (const i of loose) { const t = things[i], x = 16 * (t.x - t.y), y = 8 * (t.x + t.y); if (x > r.left - 330 && x < r.right + 330 && y > r.top - 330 && y < r.bottom + 330 + HIGH) out.push(i); }
    return out.sort((a, b) => a - b).map((i) => things[i]);
  }

  /** Another number when what is drawn there is other than before. */
  mark(r: Rect): number {
    const { across, down, left } = this.index, marks = (this.marks ??= this.hash());
    let n = 7;
    const i1 = Math.min(across - 1, (r.right + 270 + left) >> 7), j1 = Math.min(down - 1, (r.bottom + 280 + HIGH) >> 7);
    for (let j = Math.max(0, (r.top - 270) >> 7); j <= j1; j++) for (let i = Math.max(0, (r.left - 270 + left) >> 7); i <= i1; i++) n = mix(n, marks[j * across + i]);
    return n;
  }
  /** A number for what is in each cell. */
  private hash(): Int32Array {
    const { index, level: { grid: { w, h, tiles, soil } }, things } = this, { across, left } = index, marks = new Int32Array(across * index.down).fill(1), row = w + 1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const t = tiles[i], c = y * row + x, k = ((8 * (x + y + 1)) >> 7) * across + ((16 * (x - y) + left) >> 7);
      marks[k] = mix(marks[k], (soil ? soil[c] + 6 * (soil[c + 1] + 6 * (soil[c + row] + 6 * soil[c + row + 1])) : 0) * 256 + t.h + (t.water ? 8 : 0) + (t.ramp === 'N' ? 16 : t.ramp ? 32 : 0) + (t.ground === 'bridge' ? 64 : isHole(t) ? 128 : 0));
    }
    const names = new Map<ThingKind, number>();
    for (const t of things) {
      const k = index.cell(t.x, t.y);
      let name = names.get(t.kind);
      if (name === undefined) names.set(t.kind, (name = numberOf(t.kind) * 4 + (isFlora(t.kind) ? 2 : 0)));
      let n = mix(marks[k], t.y * 65536 + t.x);
      n = mix(n, name + (t.flip ? 1 : 0)), n = mix(n, ((t.dx ?? 0) * 64 + (t.dy ?? 0)) * 1024 + (t.turn ?? 0));
      if (!(name & 2)) n = mix(n, numberOf(JSON.stringify([t.lamp, t.air, t.secret])));
      marks[k] = n;
    }
    return marks;
  }
}
