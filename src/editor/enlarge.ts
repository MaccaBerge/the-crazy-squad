// Making a level bigger: new land along one side or all the way round. Nothing in the level is lost, and what runs off the
// edge runs on. No screen, so every rule has a test (enlarge.test.ts).

import { tileAt, type IsoTile } from '../world/iso';
import { mostFor, type Level } from '../world/levelFile';
import { relink } from '../world/story';
import { tidyStairs } from './edit';

/** The sides as they lie on the screen: W is up to the left, N up to the right, S down to the left, E down to the right. */
export const SIDES = ['W', 'N', 'S', 'E'] as const;
export type Side = (typeof SIDES)[number];
/** What lies along the edge for longer than this is a shore or a road beside the level, not a river or a path that leaves it. */
const WIDEST = 8;

const across = (side: Side) => side === 'W' || side === 'E';
/** How many rows can still go on a side. */
export const roomFor = (l: Level, side: Side) => Math.max(0, mostFor(l.look) - (across(side) ? l.grid.w : l.grid.h));

/** For every place along an edge: whether it belongs to a stretch short enough to run on. */
function runsOn(n: number, is: (i: number) => boolean): boolean[] {
  const out = Array<boolean>(n).fill(false);
  for (let i = 0; i < n; i++) {
    let end = i;
    while (end < n && is(end)) end++;
    if (end > i && end - i <= WIDEST) out.fill(true, i, end);
    i = end;
  }
  return out;
}

/** Puts up to `rows` rows of land on a side. Returns how many there was room for. */
export function enlarge(l: Level, side: Side, rows: number): number {
  const n = Math.min(rows, roomFor(l, side)), old = l.grid;
  if (n <= 0) return 0;
  const wide = across(side), w = old.w + (wide ? n : 0), h = old.h + (wide ? 0 : n), dx = side === 'W' ? n : 0, dy = side === 'N' ? n : 0;
  const clamp = (v: number, most: number) => Math.max(0, Math.min(most, v));
  const long = wide ? old.h : old.w, edge = (i: number) => (wide ? { x: side === 'W' ? 0 : old.w - 1, y: i } : { x: i, y: side === 'N' ? 0 : old.h - 1 });
  const at = (i: number) => { const c = edge(i); return tileAt(old, c.x, c.y)!; };
  const river = runsOn(long, (i) => !!at(i).water || at(i).ground === 'bridge'), way = runsOn(long, (i) => !!at(i).path);
  /** A bridge along the edge has land at an end there. One without leads out of the level. */
  const leaves = (i: number) => at(i).ground === 'bridge' && [1, -1].every((d) => { let k = i; while (k >= 0 && k < long && at(k).ground === 'bridge') k += d; return k < 0 || k >= long || !!at(k).water; });
  /** What the tile at the edge goes on as. */
  const beyond = Array.from({ length: long }, (_, i): IsoTile => {
    const t = at(i);
    if (river[i] && !leaves(i)) return { h: t.h, ground: 'water', water: true };
    const path = !!t.path && way[i];
    return { h: t.h + (t.ramp === side ? 1 : 0), ground: 'grass', ...(path ? { path } : {}), ...(t.floor && (path || t.floor !== 'earth') ? { floor: t.floor } : {}), ...(t.snow ? { snow: t.snow } : {}) };
  });
  const tiles = Array.from({ length: w * h }, (_, k): IsoTile => {
    const x = k % w - dx, y = Math.floor(k / w) - dy;
    return tileAt(old, x, y) ?? { ...beyond[wide ? y : x] };
  });
  if (old.soil) {
    // The ground lies on corners, one more than there are tiles.
    const { soil } = old, corner = (x: number, y: number) => soil[y * (old.w + 1) + x], last = (i: number) => (wide ? corner(side === 'W' ? 0 : old.w, i) : corner(i, side === 'N' ? 0 : old.h));
    const trodden = (i: number) => last(i) === 2 || last(i) === 3, on = runsOn(long + 1, trodden);
    l.grid = { w, h, tiles, soil: Array.from({ length: (w + 1) * (h + 1) }, (_, k) => {
      const x = k % (w + 1) - dx, y = Math.floor(k / (w + 1)) - dy, i = wide ? y : x;
      return x === clamp(x, old.w) && y === clamp(y, old.h) ? corner(x, y) : trodden(i) && !on[i] ? 0 : last(i);
    }) };
  } else l.grid = { w, h, tiles };
  for (const t of l.things) {
    (t.x += dx), (t.y += dy);
    relink(t, (id) => id, (c) => ({ x: c.x + dx, y: c.y + dy }));
  }
  for (const g of l.groves ?? []) g.cells = g.cells.map((c) => (Math.floor(c / old.w) + dy) * w + c % old.w + dx);
  tidyStairs(l.grid);
  return n;
}
