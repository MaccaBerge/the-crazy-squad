// The areas that are marked for the eraser: a box, a shape or a patch, each of them more to erase or a part to keep, one on top
// of the other. For all of them together it is worked out once which tiles are wholly in, and only what is on their edges is
// looked at closely. So moving a corner costs little in a gigantic level too. No screen (areas.test.ts).

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { footprint, isWide, type Level, type Thing } from '../world/levelFile';
import { spotOf } from '../world/offGrid';
import { canErase, type Placeable } from './edit';
import { builtOn, diceOf, floating, GOALS, isThere, kindOf, takes, wants, type Eraser, type Taken } from './eraser';

export interface Area {
  how: 'box' | 'shape' | 'patch';
  /** A part to keep, not one to erase. */
  keep: boolean;
  at: readonly Vec[]; // its corners, in world px
  things?: ReadonlySet<Thing>; // a patch: these
}

// ---------- shapes ----------
/** What is inside these corners. Where the line crosses itself, what it goes round twice is outside. */
export function within(at: readonly Vec[]): (p: Vec) => boolean {
  // By rows of a tile, so a spot is only held against the few sides that pass there, however many there are.
  const rows = new Map<number, [Vec, Vec][]>();
  if (at.length > 2) at.forEach((a, i) => {
    const b = at[(i + 1) % at.length];
    for (let r = Math.floor(Math.min(a.y, b.y) / TILE); r <= Math.floor(Math.max(a.y, b.y) / TILE); r++) { const row = rows.get(r); if (row) row.push([a, b]); else rows.set(r, [[a, b]]); }
  });
  return (p) => { let on = false; for (const [a, b] of rows.get(Math.floor(p.y / TILE)) ?? []) if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) on = !on; return on; };
}
/** A line drawn by hand with only the corners it needs to stay within `by` px of where it was. */
export function fewer(at: readonly Vec[], by: number): Vec[] {
  const [a, b] = [at[0], at[at.length - 1]], long = Math.hypot(b?.x - a?.x, b?.y - a?.y);
  let most = by, n = 0;
  for (let i = 1; i < at.length - 1; i++) { const p = at[i], far = long ? Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / long : Math.hypot(p.x - a.x, p.y - a.y); if (far > most) (most = far), (n = i); }
  return n ? [...fewer(at.slice(0, n + 1), by).slice(0, -1), ...fewer(at.slice(n), by)] : at.length > 2 ? [a, b] : at.slice();
}
/** The way from corner to corner, in steps short enough to lie on the land. */
export function sidesOf(at: readonly Vec[], closed: boolean): Vec[] {
  return at.flatMap((a, i) => {
    const b = at[i + 1] ?? (closed ? at[0] : undefined), n = b ? Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (TILE / 2))) : 1;
    return Array.from({ length: n }, (_, k) => (b ? { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n } : a));
  });
}
export const sizeOf = (at: readonly Vec[]) => Math.abs(at.reduce((n, a, i) => { const b = at[(i + 1) % at.length]; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
export const middlesOf = (at: readonly Vec[]) => at.map((a, i) => { const b = at[(i + 1) % at.length]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; });
export const centreOf = (at: readonly Vec[]) => ({ x: at.reduce((n, p) => n + p.x, 0) / at.length, y: at.reduce((n, p) => n + p.y, 0) / at.length });
const line = (n: number) => Math.round(n / TILE) * TILE;
/** A box from one tile to another, both in it. */
export function boxOf(a: Vec, b: Vec): Vec[] {
  const tile = (n: number, far: boolean) => (Math.floor(n / TILE) + +far) * TILE, x0 = tile(a.x, b.x < a.x), x1 = tile(b.x, b.x >= a.x), y0 = tile(a.y, b.y < a.y), y1 = tile(b.y, b.y >= a.y);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}
/** A box whose corner `n` goes to `p`: the one across from it stays. */
export function boxPulled(at: readonly Vec[], n: number, p: Vec): Vec[] {
  const o = at[(n + 2) % 4], q = { x: line(p.x), y: line(p.y) }, out = at.slice(), beside = { x: o.x, y: q.y }, across = { x: q.x, y: o.y };
  (out[n] = q), (out[(n + 1) % 4] = n % 2 ? across : beside), (out[(n + 3) % 4] = n % 2 ? beside : across);
  return out;
}

// ---------- which tiles they are on ----------
const NO = 0, ALL = 1; // of a tile. Any other number: an edge goes through it, and it is another number when the edge is another
const mix = (n: number, v: number) => { n = Math.imul(n ^ v, 16777619); return n ^ (n >>> 15); };
const edgy = (n: number) => (n === NO || n === ALL ? n + 2 : n);
const numbers = new WeakMap<object, number>();
let counted = 0;
const numberOf = (o: object) => { let n = numbers.get(o); if (!n) numbers.set(o, (n = ++counted)); return n; };
/** The tiles under the things of a patch, for when the ground goes too. */
const under = new WeakMap<object, Set<number>>();
const groundOf = (things: ReadonlySet<Thing>, w: number) => { let on = under.get(things); if (!on) under.set(things, (on = new Set([...things].flatMap((t) => footprint(t).map(([x, y]) => y * w + x))))); return on; };

export class Marked {
  readonly tiles: Int32Array;
  readonly any: boolean;
  private readonly tests: ((p: Vec) => boolean)[];

  constructor(l: Pick<Level, 'grid'>, readonly areas: readonly Area[], readonly outside = false) {
    const { w, h } = l.grid;
    (this.wide = w), (this.tiles = new Int32Array(w * h)), (this.any = areas.length > 0), (this.tests = areas.map((a) => (a.things ? () => false : within(a.at))));
    for (const a of areas) if (a.things) this.patch(a, a.things); else this.shape(a, h);
  }
  readonly wide: number; // the level

  private patch(a: Area, things: ReadonlySet<Thing>) {
    const own = numberOf(things) * 2 + +a.keep;
    for (const k of groundOf(things, this.wide)) if (k >= 0 && k < this.tiles.length) this.tiles[k] = edgy(mix(this.tiles[k], own));
    for (const t of things) { const s = spotOf(t), k = Math.floor(s.y / TILE) * this.wide + Math.floor(s.x / TILE); this.tiles[k] = edgy(mix(this.tiles[k], own)); }
  }
  private shape({ at, keep }: Area, h: number) {
    const { wide: w, tiles } = this, to = keep ? NO : ALL, rows = new Map<number, [Vec, Vec][]>();
    if (at.length < 3) return;
    at.forEach((a, i) => { const b = at[(i + 1) % at.length]; for (let r = Math.max(0, Math.floor(Math.min(a.y, b.y) / TILE)); r <= Math.min(h - 1, Math.floor(Math.max(a.y, b.y) / TILE)); r++) { const row = rows.get(r); if (row) row.push([a, b]); else rows.set(r, [[a, b]]); } });
    const edge = new Int32Array(w);
    for (const [r, sides] of rows) {
      const top = r * TILE, mid = top + TILE / 2, cuts: number[] = [];
      let first = w, last = -1;
      for (const [a, b] of sides) {
        const x = (y: number) => a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x), flat = a.y === b.y, u = flat ? a.x : x(Math.max(top, Math.min(a.y, b.y))), v = flat ? b.x : x(Math.min(top + TILE, Math.max(a.y, b.y)));
        const x0 = Math.max(0, Math.floor(Math.min(u, v) / TILE)), x1 = Math.min(w - 1, Math.floor(Math.max(u, v) / TILE)), own = mix(mix(mix(mix(+keep, Math.round(a.x * 8)), Math.round(a.y * 8)), Math.round(b.x * 8)), Math.round(b.y * 8));
        for (let k = x0; k <= x1; k++) edge[k] = mix(edge[k], own) || 1;
        if (x1 >= x0) (first = Math.min(first, x0)), (last = Math.max(last, x1));
        if (a.y > mid !== b.y > mid) cuts.push(x(mid));
      }
      cuts.sort((a, b) => a - b);
      const at = r * w;
      for (let i = 0; i + 1 < cuts.length; i += 2) for (let k = Math.max(0, Math.ceil(cuts[i] / TILE - 0.5)); k < w && (k + 0.5) * TILE < cuts[i + 1]; k++) if (!edge[k]) tiles[at + k] = to;
      // An edge changes nothing where it only gives what there is, or takes what there isn't.
      for (let k = first; k <= last; k++) { if (edge[k] && tiles[at + k] !== to) tiles[at + k] = edgy(mix(tiles[at + k], edge[k])); edge[k] = 0; }
    }
  }

  /** The last area that has it says. */
  private closely(p: Vec, own: (things: ReadonlySet<Thing>) => boolean) { for (let i = this.areas.length - 1; i >= 0; i--) { const a = this.areas[i]; if (a.things ? own(a.things) : this.tests[i](p)) return !a.keep; } return false; }
  /** Whether a thing is in it. `k`: the tile it stands on. */
  has(t: Thing, k: number): boolean { const v = this.tiles[k]; return this.any && (v === NO || v === ALL ? v === ALL : this.closely(spotOf(t), (things) => things.has(t))) !== this.outside; }
  /** Whether a tile is, by its middle. */
  tile(k: number): boolean { const v = this.tiles[k]; return this.any && (v === NO || v === ALL ? v === ALL : this.closely({ x: ((k % this.wide) + 0.5) * TILE, y: (Math.floor(k / this.wide) + 0.5) * TILE }, (things) => groundOf(things, this.wide).has(k))) !== this.outside; }
}

// ---------- what goes ----------
/** Everything in a level as numbers, so that counting a hundred thousand things takes a moment. Made once for each version of it. */
export class Census {
  readonly things: Thing[] = [];
  readonly at: Int32Array; // the tile each stands on
  readonly sort: Uint16Array; // a number for its kind
  readonly dice: Uint8Array;
  readonly px: Float32Array; // where it stands: x and y of each, in world px
  readonly kinds: Placeable[] = [];
  readonly wide: number[] = []; // those on several tiles
  readonly built: number[] = []; // tiles with stairs or a bridge
  /** How many there are of each kind. */
  readonly count = new Map<Placeable, number>();
  readonly stays: Thing[] = []; // what is never erased

  constructor(readonly level: Level) {
    const { grid: g, things } = level, own = new Map<string, number>(), numbers = new Map<Placeable, number>(), many: number[] = [];
    (this.at = new Int32Array(things.length)), (this.sort = new Uint16Array(things.length)), (this.dice = new Uint8Array(things.length)), (this.px = new Float32Array(2 * things.length));
    for (const t of things) {
      let n = own.get(t.kind);
      if (!canErase(t)) { this.stays.push(t); continue; }
      if (n === undefined) { const k = kindOf(t); n = numbers.get(k); if (n === undefined) numbers.set(k, (n = this.kinds.push(k) - 1)), (many[n] = 0); own.set(t.kind, n); }
      const i = this.things.push(t) - 1, s = spotOf(t);
      (this.at[i] = Math.floor(s.y / TILE) * g.w + Math.floor(s.x / TILE)), (this.sort[i] = n), (this.dice[i] = diceOf(t)), (this.px[2 * i] = s.x), (this.px[2 * i + 1] = s.y), many[n]++;
      if (t.kind === 'cabin' || isWide(t.kind)) this.wide.push(i);
    }
    this.kinds.forEach((k, n) => this.count.set(k, many[n]));
    for (let k = 0; k < g.tiles.length; k++) if (g.tiles[k].ramp || g.tiles[k].ground === 'bridge') { this.built.push(k); const b = this.builtOn(k); this.count.set(b, (this.count.get(b) ?? 0) + 1); }
  }
  builtOn(k: number): Placeable { const { grid: { w } } = this.level; return builtOn(this.level, k % w, Math.floor(k / w))!; }
}
/** How many there are of each kind in all of a level, for when nothing is marked. */
export function tally({ grid, things }: Level): Map<Placeable, number> {
  const by = new Map<Thing['kind'], number>(), out = new Map<Placeable, number>(), add = (k: Placeable, n: number) => { if (n) out.set(k, (out.get(k) ?? 0) + n); };
  let stairs = 0, bridges = 0;
  for (const t of things) by.set(t.kind, (by.get(t.kind) ?? 0) + 1);
  for (const [kind, n] of by) if (canErase({ kind, x: 0, y: 0 })) add(kindOf({ kind }), n);
  for (const t of grid.tiles) if (t.ramp) stairs++; else if (t.ground === 'bridge') bridges++;
  return add('stairs', stairs), add('bridge', bridges), out;
}
/** What is in the areas, and how much of it goes. */
export interface Sums { count: Map<Placeable, number>; going: Map<Placeable, number>; things: number; ground: boolean }

/** Counts what goes with these areas. `out`: gets all of it too. */
export function sweep(c: Census, e: Eraser, m: Marked, out?: Taken): Sums {
  const { grid: g } = c.level, { w } = g, { things, at, sort, dice, kinds } = c, count = new Int32Array(kinds.length), going = new Int32Array(kinds.length), sums: Sums = { count: new Map(), going: new Map(), things: 0, ground: false };
  // For each kind: how many in a hundred go. Above that: with the ground they are on.
  const share = kinds.map((k) => (e.ground && !floating(k) && !GOALS.has(k) ? 200 : !wants(e, k) ? 0 : GOALS.has(k) ? 100 : e.part));
  const safe = new Set<number>();
  if (e.ground) { for (const t of c.stays) safe.add(t.y * w + t.x); kinds.forEach((k, n) => { if (GOALS.has(k) && !share[n]) things.forEach((t, i) => { if (sort[i] === n) safe.add(t.y * w + t.x); }); }); }
  const gone = (k: number) => !safe.has(k) && m.tile(k);
  // A tile that is wholly in or out needs no closer look, and those are nearly all.
  const { tiles, outside, any } = m, wide = new Set(c.wide), full = any && !outside ? ALL : any ? NO : -2, none = any && !outside ? NO : any ? ALL : -2;
  for (let i = 0; i < things.length; i++) {
    const v = tiles[at[i]], n = sort[i], own = wide.size > 0 && wide.has(i);
    if (v === none && !(own && e.ground)) continue;
    const inside = v === full || m.has(things[i], at[i]);
    if (inside) count[n]++;
    const goes = share[n] === 200 ? (own ? footprint(things[i]).some(([x, y]) => x >= 0 && y >= 0 && x < w && y < g.h && gone(y * w + x)) : (v === full || m.tile(at[i])) && !(safe.size && safe.has(at[i]))) : inside && dice[i] < share[n];
    if (goes) going[n]++, out?.things.push(things[i]);
  }
  kinds.forEach((k, n) => { if (count[n] || going[n]) sums.count.set(k, Math.max(count[n], going[n])), sums.going.set(k, going[n]), (sums.things += going[n]); });
  for (const k of c.built) if (m.tile(k)) {
    const b = c.builtOn(k), goes = !e.ground && wants(e, b);
    sums.count.set(b, (sums.count.get(b) ?? 0) + 1);
    if (goes || (e.ground && !safe.has(k))) sums.going.set(b, (sums.going.get(b) ?? 0) + 1), sums.things++;
    if (goes) out?.built.push({ x: k % w, y: Math.floor(k / w) });
  }
  if (e.ground) for (let k = 0; k < tiles.length && (out || !sums.ground); k++) {
    if (tiles[k] === none || !gone(k)) continue;
    const c0 = { x: k % w, y: Math.floor(k / w) };
    if (isThere(c.level, c0)) (sums.ground = true), out?.ground.push(c0);
  }
  return sums;
}
/** Whether one thing goes: what `sweep` says of it, for when only a few are looked at. */
export function isGoing(e: Eraser, m: Marked, w: number, t: Thing, stays: (k: number) => boolean): boolean {
  if (!takes(e, t)) return false;
  if (e.ground && !floating(kindOf(t)) && !GOALS.has(kindOf(t))) return footprint(t).some(([x, y]) => x >= 0 && y >= 0 && x < w && y * w + x < m.tiles.length && !stays(y * w + x) && m.tile(y * w + x));
  const s = spotOf(t);
  return m.has(t, Math.floor(s.y / TILE) * w + Math.floor(s.x / TILE));
}
/** The tiles that keep their ground: what stands there stays. */
export const safeTiles = (c: Census, e: Eraser): ReadonlySet<number> => new Set(!e.ground ? [] : [...c.stays, ...c.things.filter((t) => GOALS.has(t.kind as Placeable) && !takes(e, t))].map((t) => t.y * c.level.grid.w + t.x));
