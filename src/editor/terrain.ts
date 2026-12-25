// Makes a landscape by itself: hills in steps, rivers with falls, lakes. Numbers only, a value for every tile, so it is quick on
// the largest levels. landscape.ts turns them into a level, and links.ts joins every place to the rest. No screen.

import type { Slices } from '../slices';
import { Queue } from '../world/way';

/** What the land is made of, 0 to 100 each. */
export interface Relief { hills: number; water: number; river: boolean; lakes: number; seed: number }
export interface Ask {
  w: number;
  h: number;
  /** 1 where the land may change. */
  free: Uint8Array;
  /** The height of the tiles that may not. */
  height: Uint8Array;
  /** 1 where those are water. */
  water: Uint8Array;
  /** Places that have to be dry and level: a number for each, 0 for none. */
  pads: Uint16Array;
  relief: Relief;
}
export interface Land { height: Uint8Array; water: Uint8Array; /** Tiles to the nearest water, up to 255. */ shore: Uint8Array }

/** A number from 0 up to 1, always the same for a place, a seed and a purpose. */
export function dice(x: number, y: number, seed: number, what = 0): number {
  let h = Math.imul(x + 7, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(seed + 5, 1597334677) ^ Math.imul(what + 1, 2654435761 | 0);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number) => t * t * (3 - 2 * t), clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const FINE = [[1, 0.7], [2.3, 0.3]] as const;
/** The same, flowing from place to place over `wide` tiles, with some finer shapes in it. About 0.15 to 0.85. For a great many places: every corner is thrown for once. */
export function flowing(wide: number, seed: number, what: number): (x: number, y: number) => number {
  const known: number[][][] = [[], []], last = [NaN, NaN, 0, 0, 0, 0, NaN, NaN, 0, 0, 0, 0]; // the square that was asked for last, for each of the two
  return (x, y) => {
    let sum = 0;
    for (let i = 0; i < 2; i++) {
      const [k, much] = FINE[i], u = (x * k) / wide, v = (y * k) / wide, a = Math.floor(u), b = Math.floor(v), s = ease(u - a), t = ease(v - b), n = i * 6;
      if (last[n] !== a || last[n + 1] !== b) {
        const at = (a: number, b: number) => { return ((known[i][b] ??= [])[a] ??= dice(a, b, seed, what + k * 50)); };
        (last[n] = a), (last[n + 1] = b), (last[n + 2] = at(a, b)), (last[n + 3] = at(a + 1, b)), (last[n + 4] = at(a, b + 1)), (last[n + 5] = at(a + 1, b + 1));
      }
      const top = last[n + 2] + (last[n + 3] - last[n + 2]) * s, low = last[n + 4] + (last[n + 5] - last[n + 4]) * s;
      sum += much * (top + (low - top) * t);
    }
    return sum;
  };
}
/** The same for one place. */
export const flow = (x: number, y: number, wide: number, seed: number, what: number) => flowing(wide, seed, what)(x, y);

const PART = 6000; // tiles between two moments when the work can wait
export const FOUR = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const EIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;

/** Tiles from the nearest of these, up to `most`, and which of them it is. */
export function* spread(w: number, h: number, from: readonly number[], most = 255): Slices<{ far: Uint8Array; whose: Int32Array }> {
  const far = new Uint8Array(w * h).fill(255), whose = new Int32Array(w * h).fill(-1), line = [...from];
  for (const k of from) (far[k] = 0), (whose[k] = k);
  for (let n = 0; n < line.length; n++) {
    if (n % PART === PART - 1) yield;
    const k = line[n], x = k % w, y = (k - x) / w;
    if (far[k] >= most) continue;
    for (const [dx, dy] of EIGHT) { const a = x + dx, b = y + dy, to = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && whose[to] < 0) (far[to] = far[k] + 1), (whose[to] = whose[k]), line.push(to); }
  }
  return { far, whose };
}

/** The same for one place more: only what is nearer to it than to the others is looked at again. */
function closer(w: number, h: number, far: Uint8Array, from: readonly number[], most: number) {
  const line = [...from];
  for (const k of from) far[k] = 0;
  for (const k of line) {
    const x = k % w, y = (k - x) / w;
    if (far[k] < most) for (const [dx, dy] of EIGHT) { const a = x + dx, b = y + dy, to = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && far[to] > far[k] + 1) (far[to] = far[k] + 1), line.push(to); }
  }
}

/** The easiest way between two tiles. `cost`: of each tile, below 0 for never. Empty when there is none. */
export function* route(w: number, h: number, from: number, to: (k: number) => boolean, cost: (k: number, from: number) => number): Slices<number[]> {
  const sum = new Float64Array(w * h).fill(Infinity), before = new Int32Array(w * h).fill(-1), queue = new Queue();
  (sum[from] = 0), queue.push(0, from);
  let n = 0;
  for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
    if (++n % PART === 0) yield;
    if (queue.cost > sum[k]) continue;
    if (to(k)) { const way = [k]; for (let i = before[k]; i >= 0; i = before[i]) way.push(i); return way.reverse(); }
    const x = k % w, y = (k - x) / w;
    for (const [dx, dy] of FOUR) {
      const a = x + dx, b = y + dy, next = b * w + a;
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const c = cost(next, k);
      if (c >= 0 && sum[k] + c < sum[next]) (sum[next] = sum[k] + c), (before[next] = k), queue.push(sum[next], next);
    }
  }
  return [];
}

const WIDE = 3; // tiles a step of a hill is wide at least, so stairs fit and the squad can fight there
const BACK = 20; // tiles a hill takes at least to go down one step on its far side, where nobody sees the wall
const LEAST = 16; // tiles: smaller hills and hollows are smoothed away

/** Square areas grown or shrunk by `r` tiles. What lies outside counts as `edge`. */
function widened(w: number, h: number, on: Uint8Array, r: number, grow: boolean): Uint8Array {
  const want = grow ? 1 : 0, half = new Uint8Array(w * h), out = new Uint8Array(w * h);
  // Along the rows, then along the columns: a run that knows how long ago it met one.
  for (let y = 0; y < h; y++) for (const back of [false, true]) { let last = 1e9; for (let i = 0; i < w; i++) { const k = y * w + (back ? w - 1 - i : i); last = on[k] === want ? 0 : last + 1; if (last <= r) half[k] = 1; } }
  for (let x = 0; x < w; x++) for (const back of [false, true]) { let last = 1e9; for (let i = 0; i < h; i++) { const k = (back ? h - 1 - i : i) * w + x; last = half[k] ? 0 : last + 1; if (last <= r) out[k] = 1; } }
  if (!grow) for (let k = 0; k < out.length; k++) out[k] ^= 1;
  return out;
}
/** Turns over patches of fewer than `least` tiles. */
function* weed(w: number, h: number, on: Uint8Array, least: number): Slices<void> {
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < on.length; i++) {
    if (i % PART === 0) yield;
    if (seen[i]) continue;
    const patch = [i], is = on[i];
    let edge = false;
    seen[i] = 1;
    for (const k of patch) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const a = x + dx, b = y + dy, to = b * w + a; if (a < 0 || b < 0 || a >= w || b >= h) edge = true; else if (!seen[to] && on[to] === is) (seen[to] = 1), patch.push(to); } }
    if (patch.length < (edge ? least / 2 : least)) for (const k of patch) on[k] = is ^ 1;
  }
}

/** One river: the tiles down its middle, each with the height of the water there. */
interface River { way: number[]; level: number[]; half: number }

/** The land, for these wishes. The same ones always give the same land. */
export function* shapeLand(ask: Ask): Slices<Land> {
  const { w, h, free, pads, relief } = ask, { seed } = relief, size = w * h, at = (x: number, y: number) => y * w + x;
  const all = free.every((f) => f === 1), scale = clamp(Math.min(w, h) / 2.6, 9, 24);

  // ---------- how high it wants to be ----------
  const steps = (relief.hills / 100) * 4.6, want = new Float32Array(size);
  const fixed: number[] = [];
  for (let k = 0; k < size; k++) if (!free[k]) fixed.push(k);
  const near = fixed.length ? yield* spread(w, h, fixed) : undefined;
  let deepest = 0;
  if (near) for (let k = 0; k < size; k++) if (free[k]) deepest = Math.max(deepest, near.far[k]);
  const blend = Math.max(2, Math.min(9, deepest * 0.7));
  const rim = near ? fixed.filter((k) => { const x = k % w, y = (k - x) / w; return !ask.water[k] && FOUR.some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && free[at(x + dx, y + dy)]); }).map((k) => ask.height[k]).sort((a, b) => a - b) : [];
  const base = rim.length * 4 > w + h ? rim[rim.length >> 1] : 0; // an area lies as high as the land round it; a whole level begins at the bottom
  const high = flowing(scale, seed, 1);
  for (let y = 0; y < h; y++) {
    if (y % 32 === 31) yield;
    for (let x = 0; x < w; x++) {
      const k = at(x, y);
      if (!free[k]) { want[k] = ask.height[k]; continue; }
      // High land lies up the screen, where it hides nothing and its stairs face the viewer.
      const tilt = (0.5 - (x + y) / (w + h)) * 0.42, v = base - 0.3 + steps * clamp((high(x, y) - 0.34) / 0.42 + tilt, 0, 1);
      want[k] = near ? ask.height[near.whose[k]] + (v - ask.height[near.whose[k]]) * ease(Math.min(1, near.far[k] / blend)) : v;
    }
  }
  // The far side of a hill goes down slowly, so hidden edges never lie close behind each other. The near side is as steep as it was.
  for (let y = h - 1; y >= 0; y--) {
    if (y % 32 === 31) yield;
    for (let x = w - 1; x >= 0; x--) {
      const k = at(x, y);
      if (!free[k] || (near && near.far[k] <= blend)) continue;
      for (const n of [x + 1 < w ? k + 1 : -1, y + 1 < h ? k + w : -1]) if (n >= 0 && free[n]) want[k] = Math.max(want[k], want[n] - 1 / BACK);
    }
  }
  // What has to stand level gets the height that is usual there.
  const padSum = new Map<number, number[]>();
  for (let k = 0; k < size; k++) if (pads[k] && free[k]) { const all = padSum.get(pads[k]); if (all) all.push(k); else padSum.set(pads[k], [k]); }
  const padHeight = new Map<number, number>();
  for (const [id, on] of padSum) padHeight.set(id, clamp(Math.round(on.reduce((n, k) => n + want[k], 0) / on.length), 0, 7));
  const byPad = padSum.size ? (yield* spread(w, h, [...padSum.values()].flat(), 6)).far : undefined;
  for (const [id, on] of padSum) for (const k of on) want[k] = padHeight.get(id)!;

  // ---------- water ----------
  const water = new Uint8Array(size), level = new Float32Array(size), river: River[] = [], half = 1 + relief.water / 50; // 3 to 7 tiles wide
  for (let k = 0; k < size; k++) if (ask.water[k] && !free[k]) (water[k] = 1), (level[k] = ask.height[k]);
  const wilds = new Map<number, ReturnType<typeof flowing>>(), wild = (k: number, what: number) => { let f = wilds.get(what); if (!f) wilds.set(what, (f = flowing(7, seed, what))); return f(k % w, Math.floor(k / w)); };
  /** Closed to water: what stays, and room round what stands there. */
  const shut = (k: number, room: number) => !free[k] || (!!near && near.far[k] <= Math.min(room, blend)) || (!!byPad && byPad[k] <= room);
  const taken: number[] = [];
  function* run(from: number, to: (k: number) => boolean, half: number, begin: number, end?: number): Slices<boolean> {
    const beside = taken.length ? (yield* spread(w, h, taken, 12)).far : undefined, ends = new Set([from]);
    const costs = new Float64Array(size), costOf = (k: number) => (to(k) ? 1 : !free[k] || (byPad && byPad[k] <= half + 1) ? -1 : 1 + 9 * wild(k, 4) ** 2 + 0.8 * Math.max(0, want[k]) + (beside && beside[k] < 12 ? 40 : 0) + (near && near.far[k] <= half + 1 && !ends.has(k) ? 6 : 0));
    const way = yield* route(w, h, from, to, (k) => (costs[k] ||= costOf(k))); // asked for from every side
    if (way.length < 6) return false;
    // It never climbs. A fall faces the viewer: down the screen, to the south or the east, on a straight stretch.
    const levels: number[] = [], straight = (i: number) => { const d = way[i + 1] - way[i]; if (d !== w && d !== 1) return false; for (let n = -3; n < 4; n++) if (way[i + n + 1] - way[i + n] !== d) return false; return true; };
    let now = begin, last = 0;
    way.forEach((k, i) => {
      const goal = end === undefined ? Math.max(0, Math.round(want[k] - 0.2)) : end;
      if (goal < now && i - last > 6 && i > 3 && i < way.length - 5 && straight(i)) now--, (last = i);
      levels.push(now);
    });
    if (end !== undefined && now !== end) return false; // it can't get down to there
    river.push({ way, level: levels, half }), taken.push(...way);
    return true;
  }
  if (relief.water && relief.river) {
    if (all || !near || base === 0 && rim.length * 4 <= w + h) {
      // Through the whole level, from the far side to the near one.
      const south = dice(1, 2, seed, 9) < 0.55, long = south ? w : h, count = Math.max(1, Math.round(long / 110));
      for (let n = 0; n < count; n++) {
        const lane = long / count, spot = (what: number) => Math.round(clamp(lane * (n + 0.22 + 0.56 * dice(n, what, seed, 10)), half + 2, long - half - 3)), a = spot(1), b = spot(2), from = south ? a : at(0, a);
        if (shut(from, 1)) continue;
        const goal = (k: number) => (south ? k >= size - w && Math.abs(k % w - b) < 3 : k % w === w - 1 && Math.abs(Math.floor(k / w) - b) < 3) && free[k] === 1;
        yield* run(from, goal, half, clamp(Math.round(want[from]), 0, 7));
      }
    } else {
      // A river that meets the area runs on through it.
      const mouths: { k: number; wide: number; level: number }[] = [], seen = new Set<number>();
      for (const k of fixed) {
        if (!ask.water[k] || seen.has(k) || near.far[k]) continue;
        const touches = (n: number) => { const x = n % w, y = (n - x) / w; return FOUR.flatMap(([dx, dy]) => (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && free[at(x + dx, y + dy)] ? [at(x + dx, y + dy)] : [])); };
        if (!touches(k).length) continue;
        const group = [k];
        seen.add(k);
        for (const n of group) { const x = n % w, y = (n - x) / w; for (const [dx, dy] of EIGHT) { const to = at(x + dx, y + dy); if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && !seen.has(to) && !free[to] && ask.water[to] && touches(to).length) seen.add(to), group.push(to); } }
        const middle = group[group.length >> 1];
        mouths.push({ k: touches(middle)[0], wide: group.length, level: ask.height[middle] });
      }
      mouths.sort((a, b) => b.level - a.level || a.k - b.k);
      for (let n = 0; n + 1 < mouths.length; n += 2) { const [a, b] = [mouths[n], mouths[n + 1]], half = clamp((Math.min(a.wide, b.wide) - 1) / 2, 1, 4); yield* run(a.k, (k) => k === b.k, half, a.level, b.level); }
    }
  }
  yield;
  const flood = (k: number, r: number, of: number, only: (k: number) => boolean = () => true) => { const x = k % w, y = (k - x) / w, n = Math.ceil(r); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = x + i, b = y + j, to = at(a, b); if (a >= 0 && b >= 0 && a < w && b < h && i * i + j * j <= r * r + 0.5 && free[to] && !water[to] && !(byPad && byPad[to] <= 1) && only(to)) (water[to] = 1), (level[to] = of); } };
  for (const r of river) {
    // Each part takes the level of the middle nearest to it, so a fall is one straight edge.
    const cells: number[] = [], where = new Map<number, number>();
    r.way.forEach((k, i) => { if (!where.has(k)) where.set(k, i); });
    r.way.forEach((k, i) => { const r2 = r.half + 0.8 * (flow(i, r.way.length, 9, seed, 14) - 0.5), x = k % w, y = (k - x) / w, n = Math.ceil(r2); for (let j = -n; j <= n; j++) for (let q = -n; q <= n; q++) { const a = x + q, b = y + j, to = at(a, b); if (a >= 0 && b >= 0 && a < w && b < h && q * q + j * j <= r2 * r2 + 0.5 && free[to] && !water[to] && !(byPad && byPad[to] <= 1)) (water[to] = 1), cells.push(to); } });
    const { whose } = yield* spread(w, h, r.way, Math.ceil(r.half) + 3);
    for (const k of cells) level[k] = r.level[where.get(whose[k])!] ?? 0;
  }
  // Lakes lie where the land is low.
  const area = free.reduce((n, f) => n + f, 0), lakes = relief.water ? Math.round((relief.lakes * (0.4 + relief.water / 80) * area) / 2600 + (relief.lakes ? 0.5 : 0)) : 0;
  const beside = (yield* spread(w, h, taken, 24)).far;
  for (let n = 0; n < lakes; n++) {
    yield;
    const most = clamp(Math.sqrt(area) * 0.12, 2, 7) * (0.75 + relief.water / 160), r = most * (0.65 + 0.5 * dice(n, 3, seed, 11));
    let best = -1, least = Infinity;
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(dice(n, i, seed, 12) * w), y = Math.floor(dice(n, i, seed, 13) * h), k = at(x, y);
      if (shut(k, r * 1.3 + 1) || x < r || y < r || x >= w - r || y >= h - r || beside[k] < r * 1.4 + half + 4) continue;
      if (want[k] < least) (least = want[k]), (best = k);
    }
    if (best < 0) continue;
    const of = clamp(Math.round(want[best]), 0, 7), cx = best % w, cy = (best - cx) / w, reach = r * 1.3;
    flood(best, reach, of, (k) => { const x = k % w, y = (k - x) / w, d = Math.hypot((x - cx) * (1 + 0.25 * (dice(n, 5, seed) - 0.5)), y - cy); return d <= r * (0.62 + 0.85 * flow(x, y, 5, seed, 15)); });
    const lake = [best];
    for (let k = Math.max(0, at(0, cy - Math.ceil(reach))); k < Math.min(size, at(0, cy + Math.ceil(reach) + 1)); k++) if (water[k] && Math.abs(k % w - cx) <= reach) lake.push(k);
    closer(w, h, beside, lake, 24);
  }

  // ---------- valleys: the land comes down to the water ----------
  const wet: number[] = [];
  for (let k = 0; k < size; k++) if (water[k]) wet.push(k);
  const { far: shore, whose } = wet.length ? yield* spread(w, h, wet) : { far: new Uint8Array(size).fill(255), whose: new Int32Array(size) };
  const banks = flowing(6, seed, 16);
  if (wet.length) for (let k = 0; k < size; k++) {
    if (!free[k] || pads[k] || shore[k] > 40) continue;
    const of = level[whose[k]], d = shore[k] - 2 - 1.6 * banks(k % w, Math.floor(k / w));
    want[k] = d <= 0 ? of : Math.max(Math.min(want[k], of + 0.45 + d / 3.4), shore[k] < 6 ? of : 0);
  }

  // ---------- into steps ----------
  const height = new Uint8Array(size), stays = (k: number) => !free[k];
  let below = new Uint8Array(size).fill(1), top = 0;
  for (let k = 0; k < size; k++) top = Math.max(top, want[k]);
  for (let n = 1; n <= Math.min(7, Math.round(top)); n++) {
    yield;
    let on: Uint8Array = new Uint8Array(size);
    for (let k = 0; k < size; k++) on[k] = want[k] >= n - 0.5 ? 1 : 0;
    on = widened(w, h, widened(w, h, on, 1, false), 1, true); // no thin ridges
    on = widened(w, h, widened(w, h, on, 1, true), 1, false); // no narrow gaps
    const inside = widened(w, h, below, WIDE, false);
    for (let k = 0; k < size; k++) if (!inside[k] && !(near && near.far[k] <= WIDE)) on[k] = 0;
    yield* weed(w, h, on, LEAST);
    for (let k = 0; k < size; k++) { if (stays(k)) on[k] = ask.height[k] >= n ? 1 : 0; else if (!below[k]) on[k] = 0; if (on[k]) height[k] = n; }
    below = on as Uint8Array<ArrayBuffer>;
  }
  for (let k = 0; k < size; k++) {
    if (stays(k)) height[k] = ask.height[k];
    else if (pads[k]) height[k] = padHeight.get(pads[k])!;
    else if (shore[k] <= 2) height[k] = level[whose[k]];
  }
  return { height, water, shore };
}
