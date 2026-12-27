// A new size for the level while it is only a plan: how far the frame may go, what comes along, what goes, and the new land.
// Making the level bigger or smaller itself is in enlarge.ts. No screen, so the rules have a test (sizePlan.test.ts).

import type { Slices } from '../slices';
import { TILE } from '../world/constants';
import { isHole } from '../world/iso';
import { footprint, makeTile, MIN_SIZE, mostFor, type Level, type Thing } from '../world/levelFile';
import { DEFAULT_GROVE } from '../world/painterly/groves';
import { MATERIALS } from '../world/painterly/pack';
import type { Cell } from './edit';
import { cut, enlarge, SIDES, type Side } from './enlarge';
import { groupOf, kindOf } from './eraser';
import { landscapeSteps, lookFor, settleIn } from './landscape';
import { plantSteps } from './nature';

/** Rows that come on each side, or go when below 0. */
export type Plan = Record<Side, number>;
export const NOTHING: Plan = { W: 0, N: 0, S: 0, E: 0 };
export const isPlan = (by: Plan) => SIDES.some((s) => by[s]);
type Tiles = Pick<Level['grid'], 'w' | 'h'>;
export const sized = (g: Tiles, by: Plan) => ({ w: g.w + by.W + by.E, h: g.h + by.N + by.S });
/** Both sides of each direction, and how long the level is there. */
const ways = (g: Tiles) => [['W', 'E', g.w], ['N', 'S', g.h]] as const;

/** The frame while a side, a corner or all of it is pulled by whole tiles. `both`: the other side does the same. `same`: as much both ways. */
export function pulled(l: Pick<Level, 'grid' | 'look'>, was: Plan, sides: readonly Side[] | 'all', dx: number, dy: number, step = 1, both = false, same = false): Plan {
  const by = { ...was }, most = mostFor(l.look), all = sides === 'all';
  if (all) (by.W -= dx), (by.E += dx), (by.N -= dy), (by.S += dy);
  else {
    const out = sides.map((s) => ({ W: -dx, E: dx, N: -dy, S: dy })[s]), mean = same && out.length > 1 ? Math.round((out[0] + out[1]) / 2 / step) * step : undefined;
    for (const [a, b, long] of ways(l.grid)) for (const [s, other] of [[a, b], [b, a]] as const) {
      const i = sides.indexOf(s), now = long + was[a] + was[b];
      if (i < 0) continue;
      let n = mean ?? out[i];
      // Both sides stop together.
      if (both) n = Math.max(Math.ceil((MIN_SIZE - now) / 2), MIN_SIZE - long - Math.min(was[a], was[b]), Math.min(Math.floor((most - now) / 2), n)), (by[other] += n);
      // From far away a round size is easier to hit.
      else if (step > 1 && n) { const to = Math.round((now + n) / 16) * 16; if (Math.abs(to - now - n) <= 1) n = to - now; }
      by[s] += n;
    }
  }
  for (const [a, b, long] of ways(l.grid)) {
    const now = long + by[a] + by[b], mine = all || !sides.includes(a) ? b : a;
    by[mine] += Math.max(MIN_SIZE, Math.min(most, now)) - now;
    // Some of the old land always stays.
    for (const [s, other] of [[a, b], [b, a]] as const) { const over = -by[s] - (long - MIN_SIZE); if (over > 0) (by[s] += over), all && (by[other] -= over); }
  }
  for (const s of SIDES) by[s] ||= 0; // no -0
  return by;
}
/** The frame for a size that was typed or chosen. `x`, `y`: how much of it goes on the W and N side. Only what differs changes, unless it is shared out `anew`. */
export function resized(l: Pick<Level, 'grid' | 'look'>, was: Plan, w: number, h: number, x: number, y: number, anew = false): Plan {
  const by = { ...was }, most = mostFor(l.look);
  for (const [[a, b, long], to, share] of [[ways(l.grid)[0], w, x], [ways(l.grid)[1], h, y]] as const) {
    const now = long + by[a] + by[b], want = Math.max(MIN_SIZE, Math.min(most, Math.round(to) || now)), more = want - (anew ? long : now), first = Math.trunc(more * share), less = long - MIN_SIZE;
    if (anew) by[a] = by[b] = 0;
    (by[a] += first), (by[b] += more - first);
    for (const [s, other] of [[a, b], [b, a]] as const) if (-by[s] > less) (by[other] += by[s] + less), (by[s] = -less);
  }
  for (const s of SIDES) by[s] ||= 0;
  return by;
}
/** The frame round some land, in tiles, as small as a level can be. */
export function planRound({ w, h }: Tiles, r: { x0: number; y0: number; x1: number; y1: number }): Plan {
  const along = (a: number, b: number, long: number) => { const from = Math.min(long - MIN_SIZE, Math.max(0, a)); return [-from, Math.min(long, Math.max(from + MIN_SIZE, b)) - long]; };
  const [W, E] = along(r.x0, r.x1, w), [N, S] = along(r.y0, r.y1, h);
  return { W: W || 0, E: E || 0, N: N || 0, S: S || 0 };
}

export interface Move { t: Thing; to: Cell }
const comes = (t: Thing) => t.kind === 'start' || t.kind === 'exit';
/** Where everything stands, looked up once for each version of the level, so that a frame that is pulled can be asked about all the time. */
export class Standing {
  private readonly box: Int16Array; // the first and the last tile of each
  private readonly sort: Uint8Array;
  private readonly names: string[] = [];
  private readonly taken: Uint8Array;
  private readonly travel: Thing[] = [];
  private had?: { key: string; moves: Move[]; stuck?: Thing; lost: number; of: [name: string, n: number][] };

  constructor(private readonly l: Level) {
    const { w, h } = l.grid, sorts = new Map<string, number>();
    (this.box = new Int16Array(4 * l.things.length)), (this.sort = new Uint8Array(l.things.length)), (this.taken = new Uint8Array(w * h));
    l.things.forEach((t, i) => {
      let x0 = w, y0 = h, x1 = -1, y1 = -1, n = sorts.get(t.kind);
      for (const [x, y] of footprint(t)) { (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)); if (x >= 0 && y >= 0 && x < w && y < h) this.taken[y * w + x] = 1; }
      if (n === undefined) { const name = groupOf(kindOf(t)) || 'Other'; n = this.names.indexOf(name); if (n < 0) n = this.names.push(name) - 1; sorts.set(t.kind, n); }
      this.sort[i] = n, this.box.set([x0, y0, x1, y1], 4 * i);
      if (comes(t)) this.travel.push(t);
    });
  }
  /** What a frame does. The start and the exits come along to the nearest dry and free tile; `stuck`: one for which there is none. The rest that is not wholly inside goes. */
  within(by: Plan) {
    const key = SIDES.map((s) => Math.min(0, by[s])).join();
    if (this.had?.key === key) return this.had;
    const { w, h } = this.l.grid, x0 = Math.max(0, -by.W), y0 = Math.max(0, -by.N), x1 = Math.min(w, w + by.E), y1 = Math.min(h, h + by.S), out = { key, moves: [] as Move[], stuck: undefined as Thing | undefined, lost: 0, of: [] as [string, number][] };
    this.had = out;
    if (x0 <= 0 && y0 <= 0 && x1 >= w && y1 >= h) return out;
    const count = new Int32Array(this.names.length), { box, sort } = this, used = new Set<number>();
    for (let i = 0, k = 0; i < sort.length; i++, k += 4) if (box[k] < x0 || box[k + 1] < y0 || box[k + 2] >= x1 || box[k + 3] >= y1) count[sort[i]]++;
    for (const t of this.travel) {
      if (t.x >= x0 && t.y >= y0 && t.x < x1 && t.y < y1) continue;
      const to = this.nearest(t, x0 + 1, y0 + 1, x1 - 1, y1 - 1, used);
      count[sort[this.l.things.indexOf(t)]]--;
      if (to) out.moves.push({ t, to }), used.add(to.y * w + to.x); else out.stuck ??= t;
    }
    out.of = this.names.map((name, n): [string, number] => [name, count[n]]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    out.lost = out.of.reduce((n, [, k]) => n + k, 0);
    return out;
  }
  /** Looks outward, ring by ring, and only at the part of a ring that is in the frame. */
  private nearest(t: Cell, x0: number, y0: number, x1: number, y1: number, used: ReadonlySet<number>): Cell | undefined {
    const { grid: { w, tiles } } = this.l;
    let best: Cell | undefined, near = Infinity;
    const look = (x: number, y: number) => {
      const k = y * w + x, a = tiles[k], d = (x - t.x) ** 2 + (y - t.y) ** 2;
      if (d < near && !this.taken[k] && !used.has(k) && !a.water && !a.ramp && a.ground !== 'bridge' && !isHole(a)) (near = d), (best = { x, y });
    };
    const last = Math.max(t.x - x0, x1 - 1 - t.x, t.y - y0, y1 - 1 - t.y);
    for (let r = Math.max(1, x0 - t.x, t.x - x1 + 1, y0 - t.y, t.y - y1 + 1); r <= last && r * r < near; r++) {
      const a = Math.max(x0, t.x - r), b = Math.min(x1 - 1, t.x + r), c = Math.max(y0, t.y - r + 1), d = Math.min(y1 - 1, t.y + r - 1);
      for (const y of [t.y - r, t.y + r]) if (y >= y0 && y < y1) for (let x = a; x <= b; x++) look(x, y);
      for (const x of [t.x - r, t.x + r]) if (x >= x0 && x < x1) for (let y = c; y <= d; y++) look(x, y);
    }
    return best;
  }
}

export const LANDS = ['on', 'forest', 'meadow', 'water', 'bare'] as const;
export type Land = (typeof LANDS)[number];
const DEEP = MATERIALS.indexOf('wet-ground'), TRODDEN = [2, 3]; // of the ground on the corners
/** Everything that can change in it is its own, so the level itself stays as it is. A tile is only ever put another in its place. */
function* apart(l: Level): Slices<Level> {
  const things: Thing[] = [];
  for (const t of l.things) {
    things.push(t.opens || t.dog || t.group || t.scene ? structuredClone(t) : { ...t });
    if (things.length % 20000 === 0) yield;
  }
  return { ...l, grid: { ...l.grid, tiles: l.grid.tiles.slice(), ...(l.grid.soil ? { soil: l.grid.soil.slice() } : {}) }, things, ...(l.groves ? { groves: l.groves.map((g) => ({ ...g })) } : {}) };
}
/** The level with new land on it, before anything is cut. Rivers, paths and hills run on by themselves; the rest is what was asked for. */
export function* grown(level: Level, by: Plan, land: Land, seed: number): Slices<Level> {
  const l = yield* apart(level), { w: ow, h: oh } = level.grid, dx = Math.max(0, by.W), dy = Math.max(0, by.N);
  for (const s of SIDES) if (by[s] > 0) { yield; enlarge(l, s, by[s], by[s]); } // a frame that slides is too long for a moment
  if (land === 'bare' || l.look !== 'painterly') return l;
  yield;
  const { grid: g } = l, { w, h, tiles, soil } = g, fresh: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < dx || y < dy || x >= dx + ow || y >= dy + oh) fresh.push(y * w + x);
  if (land === 'on') yield* plantSteps(l, { ...DEFAULT_GROVE, preset: 'Forest edge', density: 170, solids: true, seed }, fresh.filter((k) => { const t = tiles[k]; return !t.water && !t.ramp && !t.path && t.ground !== 'bridge' && !TRODDEN.includes(soil?.[k + Math.floor(k / w)] ?? 0); }));
  else if (land === 'water') for (const k of fresh) { tiles[k] = makeTile(0, '~')!; if (soil) for (const c of [0, 1, w + 1, w + 2]) soil[k + Math.floor(k / w) + c] = DEEP; }
  else settleIn(l, yield* landscapeSteps(l, lookFor(land === 'forest' ? 'Deep forest' : 'Open meadow', seed, false, false), new Set(fresh)));
  return l;
}
/** Puts the plan in the level. `made`: the level with its new land, which becomes this one. */
export function settle(l: Level, by: Plan, moves: readonly Move[], made?: Level) {
  const dx = Math.max(0, by.W), dy = Math.max(0, by.N), at = moves.map(({ t, to }) => ({ kind: t.kind, x: t.x + dx, y: t.y + dy, to }));
  if (made) settleIn(l, made);
  for (const [n, t] of at.map((m) => l.things.find((o) => o.kind === m.kind && o.x === m.x && o.y === m.y)!).entries()) (t.x = at[n].to.x + dx), (t.y = at[n].to.y + dy), delete t.dx, delete t.dy;
  for (const s of SIDES) if (by[s] < 0) cut(l, s, -by[s]);
}
/** Seconds it takes the squad to walk so many tiles. */
export const walkOf = (tiles: number) => Math.round((tiles * TILE) / 62);
