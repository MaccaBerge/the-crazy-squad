// Where everything in a Painterly level is, so that what is near a part of it is found without looking at the rest. It is
// brought up to date after every change, many times a second while someone paints. So what a stroke says it changed is all that
// is looked at again, and a number for what a part of the level looks like is worked out when it is asked for. No screen.

import { isLight } from '../world/lighting';
import { isHole, STEP } from '../world/iso';
import { MAX_HEIGHT, type Level, type Thing, type ThingKind } from '../world/levelFile';
import type { Rect } from '../world/near';
import type { Part } from './document';
import { isAir } from '../world/painterly/air';
import { LiveLand } from '../world/painterly/land';
import { shines } from '../world/painterly/glow';
import { FLORA, isFlora } from '../world/painterly/pack';
import { about, REACH } from './nearby';

const CELL = 128, HIGH = MAX_HEIGHT * STEP; // px of the level a side; how far up the screen high land lifts what stands on it
const mix = (n: number, v: number) => { n = Math.imul(n ^ v, 16777619); return n ^ (n >>> 15); };
const LIT = 1, WORKS = 2, AIRY = 4, SIGN = 8, PLAIN = 16, MOST = 200; // MOST: more than this in another place, and all of it is laid out anew
const numbers = new Map<string, number>();
export const numberOf = (s: string) => { let n = numbers.get(s); if (n === undefined) numbers.set(s, (n = numbers.size + 1)); return n; };

function sortOf(kind: ThingKind): number {
  if (isAir(kind)) return AIRY;
  if (!isFlora(kind)) return (isLight(kind) ? LIT : 0) + (kind === 'start' || kind === 'exit' || kind === 'mat' ? SIGN : 0);
  const a = FLORA.get(kind);
  return PLAIN + (a && shines(a) ? LIT : 0) + (a?.card?.effects ? WORKS : 0);
}

const sorts = new Map<ThingKind, number>();
const sortNow = (kind: ThingKind) => { let s = sorts.get(kind); if (s === undefined) sorts.set(kind, (s = sortOf(kind))); return s; };

/** Where each thing stood when it was made. It never changes: what moved since, came after or was taken away is kept beside it. */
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
  readonly w: number;
  readonly h: number;

  constructor(l: Level) {
    const { w, h } = l.grid, all = (this.things = l.things.slice()), on = new Int32Array(all.length);
    (this.w = w), (this.h = h), (this.left = 16 * h), (this.across = Math.ceil((16 * (w + h)) / CELL) + 1), (this.down = Math.ceil((8 * (w + h)) / CELL) + 1), (this.at = new Int32Array(all.length * 2));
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
}
/** One that is not where the index has it. `n`: its number there, or a later one. */
interface Loose { n: number; t: Thing }

export class Places {
  /** Things that light up, smoke or such, light in the air, and what has its name over it. */
  readonly lamps: Thing[];
  readonly effects: Thing[];
  readonly airs: Thing[];
  readonly signs: Thing[];
  readonly others: Thing[]; // everything that is not a plant or the like
  readonly land: LiveLand;
  private readonly index: Index;
  private readonly away: Uint8Array; // 1: is not where the index has it, 2: is gone
  private readonly loose: readonly Loose[];
  private readonly things: readonly Thing[]; // the list of the level as it was
  private readonly marks: Int32Array; // of each cell, 0 until it is asked for
  private looseIn?: Map<number, Thing[]>;
  /** What went since the one before, when nothing else changed at all. */
  readonly gone?: readonly Thing[];

  /** `was`: the same level before its last change. `part`: where that change was, when it is known to be no more than that. */
  constructor(private readonly level: Level, was?: Places, part?: Part) {
    this.land = new LiveLand(level.grid, was?.land, part?.less ? { x0: 1, y0: 1, x1: 0, y1: 0 } : part);
    const { grid: g } = level, on = was && was.index.w === g.w && was.index.h === g.h && was.away.length === was.index.things.length ? was : undefined, now = on && (part ? on.less(level.things) : on.other(level.things));
    if (on && now) {
      (this.index = on.index), (this.away = now.away), (this.loose = now.loose), (this.things = now.things);
      // Only what the change can have touched is looked at again.
      this.marks = part && on.level === level ? on.marks.slice() : new Int32Array(on.marks.length);
      if (part && on.level === level) { if (!part.less) this.stale(part); for (const t of now.gone) this.marks[this.index.cell(t.x, t.y)] = 0; }
      if (part?.less && on.level === level && now.gone.length) this.gone = now.gone;
    } else {
      const index = (this.index = new Index(level)), away = (this.away = new Uint8Array(index.things.length));
      (this.loose = index.wide.map((n) => ({ n, t: index.things[n] }))), (this.things = index.things), (this.marks = new Int32Array(index.across * index.down));
      for (const n of index.wide) away[n] = 1;
    }
    if (on && now?.same) { (this.lamps = on.lamps), (this.effects = on.effects), (this.airs = on.airs), (this.signs = on.signs), (this.others = on.others); return; }
    sorts.clear(); // an asset may have been given a light or an effect since
    const lamps: Thing[] = [], effects: Thing[] = [], airs: Thing[] = [], signs: Thing[] = [], others: Thing[] = [];
    for (const t of this.things) {
      const s = sortNow(t.kind);
      if (!(s & PLAIN)) others.push(t);
      if (!(s & 15)) continue;
      if (s & LIT) lamps.push(t);
      if (s & WORKS) effects.push(t);
      if (s & AIRY) airs.push(t);
      if (s & SIGN) signs.push(t);
    }
    (this.lamps = lamps), (this.effects = effects), (this.airs = airs), (this.signs = signs), (this.others = others);
  }

  /** What there is now, when nothing but taking things away can have happened. Undefined: it was more than that. */
  private less(all: readonly Thing[]) {
    const { index, loose, things: old } = this, gone: Thing[] = [];
    if (all.length === old.length) return all.length && all[all.length - 1] !== old[old.length - 1] ? undefined : { away: this.away, loose, things: old, gone, same: true };
    if (all.length > old.length) return;
    let i = 0, same = true;
    for (const t of old) if (t === all[i]) i++; else gone.push(t);
    if (i < all.length) return;
    const out = new Set(gone), away = this.away.slice();
    for (const t of gone) {
      if (sortNow(t.kind) !== PLAIN) same = false;
      const k = index.cell(t.x, t.y);
      for (let n = index.from[k]; n < index.from[k + 1]; n++) if (index.things[index.order[n]] === t) away[index.order[n]] = 2;
    }
    return { away, loose: loose.some((o) => out.has(o.t)) ? loose.filter((o) => !out.has(o.t) || ((away[o.n] = 2), false)) : loose, things: all.slice(), gone, same };
  }

  /** The same when anything can have happened. Undefined: so much that it is laid out anew. */
  private other(all: readonly Thing[]) {
    const { index } = this, { things, at, kinds, wide } = index, away = new Uint8Array(things.length), loose: Loose[] = [], most = wide.length + MOST, few = things.length >> 1;
    let i = 0, less = 0;
    for (let n = 0; n < things.length; n++) {
      const t = things[n];
      if (t !== all[i]) { if (++less > few) return; away[n] = 2; continue; }
      i++;
      if (t.x !== at[2 * n] || t.y !== at[2 * n + 1] || t.turn || t.kind !== kinds[n] || t.kind === 'cabin') { away[n] = 1; if (loose.push({ n, t }) > most) return; }
    }
    if (all.length - i > MOST) return;
    for (let n = things.length; i < all.length; i++, n++) loose.push({ n, t: all[i] });
    return { away, loose, things: all.slice(), gone: [] as Thing[], same: false };
  }

  /** What is drawn from these tiles has to be looked at again. */
  private stale({ x0, y0, x1, y1 }: Part) {
    const { across, down, left } = this.index, i0 = Math.max(0, (16 * (x0 - y1) + left) >> 7), i1 = Math.min(across - 1, (16 * (x1 - y0) + left) >> 7), j0 = Math.max(0, (8 * (x0 + y0 + 1)) >> 7), j1 = Math.min(down - 1, (8 * (x1 + y1 + 1)) >> 7);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.marks[j * across + i] = 0;
  }

  /** Everything that may be drawn in this part of the screen, in the order of the level. */
  near(r: Rect): Thing[] {
    const { from, order, across, down, left, things } = this.index, { loose, away } = this, out: Loose[] = [];
    const i1 = Math.min(across - 1, (r.right + 160 + left) >> 7), j1 = Math.min(down - 1, (r.bottom + 280 + HIGH) >> 7);
    for (let j = Math.max(0, (r.top - 150) >> 7); j <= j1; j++) for (let i = Math.max(0, (r.left - 160 + left) >> 7); i <= i1; i++) {
      const k = j * across + i;
      for (let n = from[k]; n < from[k + 1]; n++) if (!away[order[n]]) out.push({ n: order[n], t: things[order[n]] });
    }
    for (const o of loose) { const { t } = o, x = 16 * (t.x - t.y), y = 8 * (t.x + t.y); if (x > r.left - 330 && x < r.right + 330 && y > r.top - 330 && y < r.bottom + 330 + HIGH) out.push(o); }
    return out.sort((a, b) => a.n - b.n).map((o) => o.t);
  }
  /** Everything that can be on or right beside these tiles: `about` in nearby.ts, without going through the level. */
  about(x0: number, y0: number, x1 = x0, y1 = y0): Thing[] {
    const a = x0 - REACH, b = y0 - REACH, c = x1 + REACH, d = y1 + REACH;
    return about(this.near({ left: 16 * (a - d), right: 16 * (c - b), top: 8 * (a + b), bottom: 8 * (c + d) }), x0, y0, x1, y1);
  }

  /** Another number when what is drawn there is other than before. */
  mark(r: Rect): number {
    const { across, down, left } = this.index, { marks } = this;
    let n = 7;
    const i1 = Math.min(across - 1, (r.right + 270 + left) >> 7), j1 = Math.min(down - 1, (r.bottom + 280 + HIGH) >> 7);
    for (let j = Math.max(0, (r.top - 270) >> 7); j <= j1; j++) for (let i = Math.max(0, (r.left - 270 + left) >> 7); i <= i1; i++) { const k = j * across + i; n = mix(n, (marks[k] ||= this.look(i, j))); }
    return n;
  }
  /** A number for what is in one cell. In what order the things in it came makes no difference. */
  private look(i: number, j: number): number {
    const { index, level: { grid: { w, h, tiles, soil } }, away } = this, { from, order, across, things } = index, row = w + 1, k = j * across + i;
    let n = 1;
    // Its tiles: x + y + 1 goes by the row of the cell, and x - y + h by its column.
    for (let u = 16 * j - 1; u < 16 * j + 15; u++) for (let v = 8 * i - h; v < 8 * i + 8 - h; v++) {
      if ((u + v) & 1) continue;
      const x = (u + v) / 2, y = (u - v) / 2;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const t = tiles[y * w + x], c = y * row + x;
      n = mix(n, (soil ? soil[c] + 6 * (soil[c + 1] + 6 * (soil[c + row] + 6 * soil[c + row + 1])) : 0) * 256 + t.h + (t.water ? 8 : 0) + (t.ramp === 'N' ? 16 : t.ramp ? 32 : 0) + (t.ground === 'bridge' ? 64 : isHole(t) ? 128 : 0));
    }
    let all = 0;
    for (let q = from[k]; q < from[k + 1]; q++) if (!away[order[q]]) all = (all + lookOf(things[order[q]])) | 0;
    if (!this.looseIn) { const by = (this.looseIn = new Map<number, Thing[]>()); for (const { t } of this.loose) { const c = index.cell(t.x, t.y), on = by.get(c); if (on) on.push(t); else by.set(c, [t]); } }
    for (const t of this.looseIn.get(k) ?? []) all = (all + lookOf(t)) | 0;
    return mix(n, all) || 1;
  }
}

const names = new Map<ThingKind, number>();
/** A number for how a thing looks and where it is. */
export function lookOf(t: Thing): number {
  let name = names.get(t.kind);
  if (name === undefined) names.set(t.kind, (name = numberOf(t.kind) * 4 + (isFlora(t.kind) ? 2 : 0)));
  let n = mix(5381, t.y * 65536 + t.x);
  n = mix(n, name + (t.flip ? 1 : 0)), n = mix(n, ((t.dx ?? 0) * 64 + (t.dy ?? 0)) * 1024 + (t.turn ?? 0));
  if (!(name & 2)) n = mix(n, numberOf(JSON.stringify([t.lamp, t.air, t.secret])));
  return n;
}
