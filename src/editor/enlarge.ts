// Making a level bigger or smaller, on one side or more. New land: nothing in the level is lost, and what runs off the edge runs
// on. Cutting land away takes what stands on it, and never the squad's start. No screen, so every rule has a test (enlarge.test.ts).

import { tileAt, type IsoTile } from '../world/iso';
import { footprint, MIN_SIZE, mostFor, type Level, type Thing } from '../world/levelFile';
import { relink } from '../world/story';
import { tidyStairs } from './edit';

/** The sides as they lie on the screen: W is up to the left, N up to the right, S down to the left, E down to the right. */
export const SIDES = ['W', 'N', 'S', 'E'] as const;
export type Side = (typeof SIDES)[number];
/** What lies along the edge for longer than this is a shore or a road beside the level, not a river or a path that leaves it. */
const WIDEST = 12;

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
export function enlarge(l: Level, side: Side, rows: number, room = roomFor(l, side)): number {
  const n = Math.min(rows, room), old = l.grid;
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

/** How many rows a thing is from a side, 0 at the edge. The nearest of its tiles counts. */
function depth(l: Level, t: Thing, side: Side) {
  const { w, h } = l.grid;
  return Math.max(0, Math.min(...footprint(t).map(([x, y]) => (side === 'W' ? x : side === 'E' ? w - 1 - x : side === 'N' ? y : h - 1 - y))));
}
/** How many rows can be cut from a side: as far as the squad's start. */
export function spare(l: Level, side: Side): number {
  const start = l.things.find((t) => t.kind === 'start');
  return Math.max(0, Math.min((across(side) ? l.grid.w : l.grid.h) - MIN_SIZE, start ? depth(l, start, side) : Infinity));
}

/** Cuts up to `rows` rows from a side, with what stands on them. Returns how many went. */
export function cut(l: Level, side: Side, rows: number): number {
  const n = Math.min(rows, spare(l, side)), old = l.grid;
  if (n <= 0) return 0;
  const wide = across(side), w = old.w - (wide ? n : 0), h = old.h - (wide ? 0 : n), dx = side === 'W' ? n : 0, dy = side === 'N' ? n : 0;
  const part = <T>(all: T[], more: number) => Array.from({ length: h + more }, (_, y) => all.slice((y + dy) * (old.w + more) + dx, (y + dy) * (old.w + more) + dx + w + more)).flat();
  const cell = (x: number, y: number) => (x >= dx && y >= dy && x < dx + w && y < dy + h ? { x: x - dx, y: y - dy } : undefined);
  l.things = l.things.filter((t) => depth(l, t, side) >= n);
  for (const t of l.things) {
    (t.x -= dx), (t.y -= dy);
    relink(t, (id) => id, (c) => cell(c.x, c.y));
  }
  for (const g of l.groves ?? []) g.cells = g.cells.flatMap((c) => { const at = cell(c % old.w, Math.floor(c / old.w)); return at ? [at.y * w + at.x] : []; });
  l.grid = { w, h, tiles: part(old.tiles, 0), ...(old.soil ? { soil: part(old.soil, 1) } : {}) };
  tidyStairs(l.grid);
  return n;
}

/** Rows to add to each side, or to cut from it when below 0. */
export type By = Partial<Record<Side, number>>;
export function resize(l: Level, by: By) {
  for (const s of SIDES) cut(l, s, -(by[s] ?? 0));
  for (const s of SIDES) enlarge(l, s, by[s] ?? 0);
}

/** Counts once how far everything stands from one or two sides that meet, and then tells at once how many things a cut there takes. */
export function losses(l: Level, sides: readonly Side[]): (by: By) => number {
  const [a, b] = sides, most = (s?: Side) => (s ? (across(s) ? l.grid.w : l.grid.h) : 1), wide = most(a) + 1, high = most(b) + 1, stays = new Int32Array(wide * high);
  for (const t of l.things) stays[Math.min(high - 2, b ? depth(l, t, b) : 0) * wide + Math.min(wide - 2, depth(l, t, a))]++;
  // From there on: how many stand at least so far from both.
  for (let y = high - 1; y >= 0; y--) for (let x = wide - 1; x >= 0; x--) {
    const k = y * wide + x, right = x + 1 < wide, under = y + 1 < high;
    stays[k] += (right ? stays[k + 1] : 0) + (under ? stays[k + wide] : 0) - (right && under ? stays[k + wide + 1] : 0);
  }
  const cutOf = (by: By, s?: Side) => Math.max(0, -((s && by[s]) ?? 0));
  return (by) => l.things.length - stays[cutOf(by, b) * wide + cutOf(by, a)];
}
