// Stairs and bridges, so that the squad gets everywhere in a landscape that was made by itself. Places that hang together are
// joined with the best links there are, a few more make ways round, and what can't be joined is levelled with the land beside it.

import type { Slices } from '../slices';
import { edgeHeight, isHole, passable, tileAt, type IsoGrid, type IsoTile } from '../world/iso';
import { makeTile } from '../world/levelFile';
import { dice, FOUR } from './terrain';

const LONGEST = 11; // tiles of a bridge
const PART = 6000;

export interface Join { grid: IsoGrid; /** 1 where the land may change. */ free: Uint8Array; /** 1 where nothing may be built: something stands there. */ busy: Uint8Array; start: number; seed: number }

const dry = (t: IsoTile | undefined): t is IsoTile => !!t && !t.water && !t.gate && !isHole(t) && t.ground !== 'bridge';
const flat = (t: IsoTile | undefined): t is IsoTile => dry(t) && !t.ramp;

/** The places that hang together, by number from 1, and how many tiles each has. 0: nobody stands there. */
export function* places(g: IsoGrid): Slices<{ of: Int32Array; size: number[] }> {
  const { w, tiles } = g, of = new Int32Array(tiles.length), size = [0];
  let done = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (of[i] || tiles[i].water || tiles[i].gate || isHole(tiles[i])) continue;
    const n = size.length, all = [i];
    of[i] = n;
    for (const k of all) {
      if (++done % PART === 0) yield;
      const x = k % w, y = (k - x) / w;
      for (const [dx, dy] of FOUR) { const to = (y + dy) * w + x + dx; if (tileAt(g, x + dx, y + dy) && !of[to] && passable(g, x, y, x + dx, y + dy)) (of[to] = n), all.push(to); }
    }
    size.push(all.length);
  }
  return { of, size };
}

/** A way over: the tiles that are built, and the two ends it joins. */
interface Link { built: number[]; ramp?: 'N' | 'W'; a: number; b: number; cost: number }

/** Every place where stairs or a bridge fit now. */
function* chances(j: Join): Slices<Link[]> {
  const { grid: g, free, busy, seed } = j, { w, tiles } = g, out: Link[] = [], is = (x: number, y: number) => tileAt(g, x, y);
  const may = (x: number, y: number) => { const k = y * w + x; return !!is(x, y) && free[k] === 1 && !busy[k]; };
  for (let k = 0; k < tiles.length; k++) {
    if (k % PART === PART - 1) yield;
    const x = k % w, y = (k - x) / w, t = tiles[k];
    if (!flat(t)) continue;
    for (const ramp of ['N', 'W'] as const) {
      const [ux, uy] = ramp === 'N' ? [0, -1] : [-1, 0], [sx, sy] = ramp === 'N' ? [1, 0] : [0, 1];
      /** Stairs fit on this tile: land one step higher behind it and level land before it, and room to walk past its foot. */
      const fits = (a: number, b: number) => { const t2 = is(a, b), up = is(a + ux, b + uy), down = is(a - ux, b - uy); return may(a, b) && flat(t2) && t2.h === t.h && flat(up) && up.h === t.h + 1 && flat(down) && down.h === t.h && !busy[(b - uy) * w + a - ux]; };
      if (!fits(x, y)) continue;
      const beside = (n: number) => is(x + n * sx, y + n * sy), foot = (n: number) => is(x + n * sx - ux, y + n * sy - uy);
      if (beside(-1)?.ramp || beside(1)?.ramp) continue;
      // Whoever walks along the cliff has to get past.
      if (![-1, 0, 1].every((n) => !beside(n) || !flat(beside(n)) || beside(n)!.h !== t.h || (flat(foot(n)) && foot(n)!.h === t.h))) continue;
      const wide = fits(x + sx, y + sy) && !beside(2)?.ramp && (!flat(beside(2)) || beside(2)!.h !== t.h || (flat(foot(2)) && foot(2)!.h === t.h));
      const edge = x < 2 || y < 2 || x > w - 4 || y > g.h - 4 ? 6 : 0;
      out.push({ built: wide ? [k, k + sy * w + sx] : [k], ramp, a: (y - uy) * w + x - ux, b: (y + uy) * w + x + ux, cost: 2 + 6 * dice(x, y, seed, 40) + (wide ? 0 : 4) + edge });
    }
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!is(x + dx, y + dy)?.water || busy[k]) continue;
      let n = 1;
      while (n <= LONGEST && is(x + dx * n, y + dy * n)?.water && is(x + dx * n, y + dy * n)!.h === t.h && may(x + dx * n, y + dy * n)) n++;
      const end = is(x + dx * n, y + dy * n), to = (y + dy * n) * w + x + dx * n;
      if (n > LONGEST || !flat(end) || end.h !== t.h || busy[to]) continue;
      // Clear of falls, of other bridges, and of the water's own corners.
      let clear = true;
      for (let i = 1; i < n && clear; i++) for (const s of [-1, 1]) { const by = is(x + dx * i + dy * s, y + dy * i + dx * s); if (by && (!by.water || by.h !== t.h)) clear = false; }
      out.push({ built: Array.from({ length: n - 1 }, (_, i) => (y + dy * (i + 1)) * w + x + dx * (i + 1)), a: k, b: to, cost: 6 + 2 * n + 8 * dice(x, y, seed, 41) + (clear ? 0 : 25) + (x < 2 || y < 2 || x > w - 3 || y > g.h - 3 ? 8 : 0) });
    }
  }
  return out;
}
function build(g: IsoGrid, { built, ramp }: Link) { for (const k of built) { const { h, keep } = g.tiles[k]; g.tiles[k] = { ...makeTile(h, ramp ?? '=')!, ...(keep ? { keep } : {}) }; } }
/** Nothing was built since that is in its way. */
function stillFits(g: IsoGrid, { built, ramp, a, b }: Link): boolean {
  const { w } = g;
  if (!flat(g.tiles[a]) || !flat(g.tiles[b])) return false;
  return built.every((k) => { const t = g.tiles[k], x = k % w, y = (k - x) / w, by = FOUR.map(([dx, dy]) => tileAt(g, x + dx, y + dy)); return ramp ? flat(t) && by.every((n) => !n?.ramp) : !!t.water && by.every((n) => n?.ground !== 'bridge'); });
}

/** Joins every place to the one with the start. Changes `grid`. */
export function* joinUp(j: Join): Slices<void> {
  const { grid: g, free, seed } = j, { w } = g, spots: number[] = [];
  const apart = (k: number, room: number) => spots.every((s) => Math.max(Math.abs(s % w - k % w), Math.abs(Math.floor(s / w) - Math.floor(k / w))) >= room);
  for (let round = 0; round < 24; round++) {
    const { of, size } = yield* places(g), up = size.map((_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const home = of[j.start];
    if (size.length <= 2) break;
    const all = (yield* chances(j)).sort((a, b) => a.cost - b.cost);
    let more = false;
    for (const c of all) { const a = top(of[c.a]), b = top(of[c.b]); if (a === b || !a || !b || !stillFits(g, c)) continue; build(g, c), spots.push(c.built[0]), (up[a] = b), (more = true); }
    if (more) continue;
    // Nothing leads to these: they become part of the land beside them. What may not change stays as it is.
    let lost = 0;
    const lists = new Map<number, number[]>();
    for (let k = 0; k < of.length; k++) if (of[k] && top(of[k]) !== top(home)) { const on = lists.get(of[k]); if (on) on.push(k); else lists.set(of[k], [k]); }
    for (const on of [...lists.values()].sort((a, b) => a.length - b.length)) {
      if (!on.some((k) => free[k])) continue;
      const votes = new Map<number, number>();
      let shore: number | undefined;
      for (const k of on) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const n = tileAt(g, x + dx, y + dy), to = (y + dy) * w + x + dx; if (!n || of[to] === of[k]) continue; if (n.water) shore = n.h; else if (!n.ramp && n.ground !== 'bridge' && !isHole(n) && n.h !== g.tiles[k].h) votes.set(n.h, (votes.get(n.h) ?? 0) + 1); } }
      const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best === undefined && (shore === undefined || on.length > 40 || on.some((k) => j.busy[k] || !free[k]))) continue; // an island may be one
      for (const k of on) { if (!free[k]) continue; const { keep } = g.tiles[k]; g.tiles[k] = { ...makeTile(best ?? shore!, best === undefined ? '~' : '.')!, ...(keep ? { keep } : {}) }; }
      lost++;
      if (lost > 2 + on.length / 8) break; // the others may hang together with these now
    }
    tidyLinks(g, free);
    if (!lost) break;
  }
  // Some more, so there are ways round: never close to each other.
  const spare = (yield* chances(j)).filter((c) => c.cost < 24).sort((a, b) => dice(a.a, a.b, seed, 42) - dice(b.a, b.b, seed, 42));
  let left = Math.round(free.reduce((n, f) => n + f, 0) / 420);
  for (const c of spare) if (left && apart(c.built[0], c.ramp ? 9 : 14) && stillFits(g, c)) build(g, c), spots.push(c.built[0]), left--;
}

/** Stairs and bridges that lead nowhere any more go. */
export function tidyLinks(g: IsoGrid, free: Uint8Array) {
  const { w, tiles } = g;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i], x = i % w, y = Math.floor(i / w), keep = t.keep ? { keep: true } : {};
    if (!free[i]) continue;
    if (t.ramp) { const [dx, dy] = t.ramp === 'N' ? [0, -1] : [-1, 0], up = tileAt(g, x + dx, y + dy), down = tileAt(g, x - dx, y - dy); if (!up || !down || up.ramp || edgeHeight(up, 'S') !== t.h + 1 || edgeHeight(down, 'N') !== t.h) tiles[i] = { ...makeTile(t.h, '.')!, ...keep }; }
    else if (t.ground === 'bridge') {
      const leads = (dx: number, dy: number) => [1, -1].every((s) => { let a = x, b = y; while (tileAt(g, a, b)?.ground === 'bridge') (a += s * dx), (b += s * dy); const e = tileAt(g, a, b); return dry(e) && e.h === t.h; });
      if (!leads(1, 0) && !leads(0, 1)) tiles[i] = { ...makeTile(t.h, '~')!, ...keep };
    }
  }
}
