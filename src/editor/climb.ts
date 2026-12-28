// A path that climbs: the builder draws a line from low land to high land, bends and all, and the land rises evenly along it.
// The line is laid on a grid that is as wide as the path and one gentle slope, so every bend is level, every stretch between
// two bends has room for a step, and no two stretches touch. The land beside it falls away like a hillside, and nothing in
// front of the path stands higher than it. No screen (climb.test.ts).

import { isHole, sideOf, tileAt, type IsoTile, type Rise } from '../world/iso';
import { footprint, type Level, type Thing } from '../world/levelFile';
import { isAir } from '../world/painterly/air';
import { isFlora, isSolidFlora, MATERIALS } from '../world/painterly/pack';
import { isSound } from '../world/levelSound';
import type { Vec } from '../movement';
import { landAt, type Part } from './document';
import { lying, tidyStairs, type Cell } from './edit';
import { goes } from './landscape';
import { flowing } from './terrain';
import { slider, toggle } from './widgets';

/** `wide`: tiles across. `side`: how many tiles the hillside takes for each step down, 0 for a cliff. `path`: a trail is laid on it. */
export interface ClimbLook { wide: number; side: number; path: boolean }
export const DEFAULT_CLIMB: Readonly<ClimbLook> = { wide: 3, side: 2, path: true };
export const CLIMB_RANGES = { wide: [2, 6], side: [0, 4] } as const;

export const climbPanel = (o: ClimbLook) => `<section>${slider('climb-wide', 'Width', o.wide, CLIMB_RANGES.wide, 'tiles', 1)}${slider('climb-side', 'Hillside', o.side, CLIMB_RANGES.side, 'tiles', 1)}<p>${o.side ? 'How far the land beside it runs out for each step down.' : 'Straight down, as a cliff.'}</p></section><section>${toggle('climb-path', 'Lay a trail on it', o.path)}</section>`;
/** A click or a drag there. */
export function climbAct(o: ClimbLook, what: string, v: string) { if (what === 'climb-wide') o.wide = +v; if (what === 'climb-side') o.side = +v; if (what === 'climb-path') o.path = !o.path; }

type Laid = Pick<IsoTile, 'h' | 'ramp' | 'slope'>;
export interface ClimbWay {
  tiles: Map<number, Laid>; // every tile of it
  middle: Vec[]; // the line down its middle, in tiles
  up: number; // the steps it climbs, and
  need: number; // those it has to
}

/** Gives the things that stand between these tiles. In a gigantic level it takes long to ask every thing. */
export type Near = (cells: readonly Cell[]) => readonly Thing[];
/** What the path may go through. */
const loose = (t: Thing) => isAir(t.kind) || isSound(t.kind) || goes(t);

/** The tiles something stands on that stays: one that needs level ground, or part of something bigger, which can't be moved up or down in pieces. */
export interface Standing { small: Set<number>; big: Set<number> }
/** Looks for that round the tiles the line has just gone over, so a long line costs a move no more than a short one. */
export function lookRound({ grid: g }: Level, over: readonly Cell[], { wide }: ClimbLook, near: Near, into: Standing): Standing {
  if (!over.length) return into;
  const { x0, y0, x1, y1 } = landAt(over), by = 2 * wide + 4;
  for (const t of near([{ x: x0 - by, y: y0 - by }, { x: x1 + by, y: y1 + by }])) if (!loose(t)) { const on = footprint(t); for (const [x, y] of on) (on.length > 1 ? into.big : into.small).add(y * g.w + x); }
  return into;
}

/** Where a path goes that was drawn over these tiles, from the first to the last. */
export function wayAlong({ grid: g }: Level, drawn: readonly Cell[], { wide }: ClimbLook, { small }: Standing): ClimbWay | undefined {
  if (!drawn.length) return;
  const every = wide + 2, before = (wide - 1) >> 1, first = drawn[0], last = drawn[drawn.length - 1];
  // ---------- on to the grid, one bend after the other, with no loops ----------
  const range = (from: number, size: number) => [Math.ceil((before - from) / every), Math.floor((size - wide + before - from) / every)], [x0, x1] = range(first.x, g.w), [y0, y1] = range(first.y, g.h);
  if (x0 > 0 || y0 > 0 || x1 < 0 || y1 < 0) return; // too near the edge of the level
  const on = (v: number, from: number, [a, b]: number[]) => Math.max(a, Math.min(b, Math.round((v - from) / every))), known = new Map<string, number>();
  let nodes: Cell[] = [];
  const go = (x: number, y: number) => {
    const key = `${x},${y}`, was = known.get(key);
    if (was !== undefined) { for (const n of nodes.splice(was + 1)) known.delete(`${n.x},${n.y}`); return; }
    known.set(key, nodes.length), nodes.push({ x, y });
  };
  go(0, 0);
  for (const c of drawn) {
    const to = { x: on(c.x, first.x, [x0, x1]), y: on(c.y, first.y, [y0, y1]) };
    for (let at = nodes[nodes.length - 1]; at.x !== to.x || at.y !== to.y; at = nodes[nodes.length - 1]) { const dx = to.x - at.x, dy = to.y - at.y; if (Math.abs(dx) >= Math.abs(dy)) go(at.x + Math.sign(dx), at.y); else go(at.x, at.y + Math.sign(dy)); }
  }
  // ---------- upwards, whichever way it was drawn ----------
  const down = tileAt(g, last.x, last.y)!.h < tileAt(g, first.x, first.y)!.h, [low, high] = down ? [last, first] : [first, last], from = tileAt(g, low.x, low.y)!.h, need = tileAt(g, high.x, high.y)!.h - from;
  if (down) nodes = nodes.reverse();
  // Each stretch: from bend to bend, with a slot for every two tiles between them. What was placed needs level ground, so there is no step under it.
  const runs: { x: number; y: number; ramp: Rise; long: number; slots: boolean[] }[] = [];
  for (let n = 0; n + 1 < nodes.length;) {
    const { x, y } = nodes[n], dx = nodes[n + 1].x - x, dy = nodes[n + 1].y - y;
    let m = n + 1;
    while (m + 1 < nodes.length && nodes[m + 1].x - nodes[m].x === dx && nodes[m + 1].y - nodes[m].y === dy) m++;
    const long = (m - n) * every - wide;
    const at = { x: first.x + x * every - before, y: first.y + y * every - before }, start = dx + dy > 0 ? wide : -1;
    const clear = (i: number) => { for (let a = 0; a < wide; a++) if (small.has((at.y + (dy ? start + dy * i : a)) * g.w + at.x + (dx ? start + dx * i : a))) return false; return true; };
    runs.push({ ...at, ramp: dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N', long, slots: Array.from({ length: long >> 1 }, (_, i) => clear(2 * i) && clear(2 * i + 1)) }), (n = m);
  }
  // One step in a slot, spread evenly. Two, where that is not enough and it climbs up the screen: a steep slope can't be seen from behind.
  const steep = (r: { ramp: Rise }) => r.ramp === 'N' || r.ramp === 'W', room = (r: { slots: boolean[] }) => r.slots.filter(Boolean).length, slots = runs.reduce((n, r) => n + room(r), 0), more = runs.reduce((n, r) => n + (steep(r) ? room(r) : 0), 0), up = Math.min(need, slots + more);
  const spread = (all: number, of: number) => { let i = 0; return () => (of ? Math.round((++i * all) / of) - Math.round(((i - 1) * all) / of) : 0); }, one = spread(Math.min(up, slots), slots), two = spread(Math.max(0, up - slots), more);
  // ---------- its tiles ----------
  const tiles = new Map<number, Laid>(), lay = (x: number, y: number, t: Laid) => tiles.set(y * g.w + x, t);
  const flat = (x: number, y: number, h: number) => { for (let b = 0; b < wide; b++) for (let a = 0; a < wide; a++) lay(x + a, y + b, { h }); };
  let h = from;
  for (const { x, y, ramp, slots, long } of runs) {
    const d = sideOf(ramp), start = d.x + d.y > 0 ? wide : -1, across = (i: number, t: Laid) => { for (let a = 0; a < wide; a++) lay(x + (d.x ? start + d.x * i : a), y + (d.y ? start + d.y * i : a), t); };
    flat(x, y, h);
    for (const [i, clear] of slots.entries()) {
      const n = !clear ? 0 : one() + (steep({ ramp }) ? two() : 0);
      if (n === 2) across(2 * i, { h, ramp, slope: 'steep' }), across(2 * i + 1, { h: h + 1, ramp, slope: 'steep' });
      else if (n) across(2 * i, { h, ramp, slope: 'low' }), across(2 * i + 1, { h, ramp, slope: 'high' });
      else across(2 * i, { h }), across(2 * i + 1, { h });
      h += n;
    }
    if (long % 2) across(long - 1, { h });
  }
  const end = nodes[nodes.length - 1], ex = first.x + end.x * every, ey = first.y + end.y * every;
  flat(ex - before, ey - before, h);
  // From where the hand let go on to it: less than half a stretch.
  const n = down ? nodes[0] : end, nx = first.x + n.x * every, ny = first.y + n.y * every, level = down ? from : h;
  for (let y = Math.min(ny, last.y); y <= Math.max(ny, last.y); y++) for (let x = Math.min(nx, last.x); x <= Math.max(nx, last.x); x++) if (!tiles.has(y * g.w + x)) lay(x, y, { h: level });
  const middle = nodes.map((n) => ({ x: first.x + n.x * every - before + wide / 2, y: first.y + n.y * every - before + wide / 2 })), hand = { x: last.x + 0.5, y: last.y + 0.5 };
  if (Math.hypot(hand.x - nx - 0.5, hand.y - ny - 0.5) > wide / 2) down ? middle.unshift(hand) : middle.push(hand);
  return { tiles, middle, up, need };
}

/** Why a path can't go there, or nothing. */
export function cantClimb({ grid: g }: Level, way: ClimbWay | undefined, { big }: Standing): string | undefined {
  if (!way) return 'Too near the edge of the level';
  for (const k of way.tiles.keys()) { const t = g.tiles[k]; if (t.water || t.ground === 'bridge') return 'Water is in the way'; if (isHole(t) || t.gate) return 'Something is in the way'; if (t.keep) return 'Protected ground is in the way'; if (big.has(k)) return 'Something is in the way'; }
  if (way.up < way.need) return `Room for ${way.up} of ${way.need} steps. Draw it longer, with more bends`;
}

/** Makes it. Gives back where the land changed. */
export function layClimb(l: Level, way: ClimbWay, { wide, side, path }: ClimbLook, near: Near): Part {
  const { grid: g } = l, { w } = g;
  let x0 = w, y0 = g.h, x1 = 0, y1 = 0, top = 0;
  for (const [k, t] of way.tiles) { const x = k % w, y = (k - x) / w; (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x + 1)), (y1 = Math.max(y1, y + 1)), (top = Math.max(top, t.h)); }
  // ---------- the hillside ----------
  const far = side * top + 2 * Math.max(1, side) + 1;
  (x0 = Math.max(0, x0 - far)), (y0 = Math.max(0, y0 - far)), (x1 = Math.min(w, x1 + far)), (y1 = Math.min(g.h, y1 + far));
  const beside = near([{ x: x0, y: y0 }, { x: x1 - 1, y: y1 - 1 }]), bw = x1 - x0, bh = y1 - y0, fall = Math.max(1, side), rise = Math.max(2, side), least = new Int16Array(bw * bh).fill(-999), most = new Int16Array(bw * bh).fill(999);
  for (const [k, t] of way.tiles) { const x = k % w, i = ((k - x) / w - y0) * bw + x - x0; (least[i] = t.h * fall), (most[i] = t.h * rise); }
  // Every number spreads to the tiles beside it, one less or one more for each tile: away from the path all ways, and only towards the viewer for what may not hide it.
  const lower = (i: number, by: number) => { if (least[by] - 1 > least[i]) least[i] = least[by] - 1; }, higher = (i: number, by: number) => { if (most[by] + 1 < most[i]) most[i] = most[by] + 1; };
  for (let y = 0, i = 0; y < bh; y++) for (let x = 0; x < bw; x++, i++) {
    if (x) lower(i, i - 1), higher(i, i - 1);
    if (y) { lower(i, i - bw), higher(i, i - bw); if (x) lower(i, i - bw - 1), higher(i, i - bw - 1); if (x < bw - 1) lower(i, i - bw + 1); }
  }
  for (let y = bh - 1, i = bw * bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--, i--) {
    if (x < bw - 1) lower(i, i + 1);
    if (y < bh - 1) { lower(i, i + bw); if (x) lower(i, i + bw - 1); if (x < bw - 1) lower(i, i + bw + 1); }
  }
  const stays = new Set<number>(), changed: Cell[] = [];
  for (const t of beside) if (!loose(t)) { const on = footprint(t); if (on.length > 1) for (const [x, y] of on) stays.add(y * w + x); }
  const free = (t: IsoTile | undefined) => !t || !t.ramp, fixed = (t: IsoTile) => !!t.water || !!t.ramp || !!t.keep || !!t.gate || t.ground === 'bridge' || isHole(t);
  const hill: [IsoTile, number][] = [], bends = flowing(5, 31, 7); // so its edges run in and out, and are no straight terraces
  for (let y = y0, i = 0; y < y1; y++) for (let x = x0; x < x1; x++, i++) {
    const k = y * w + x, t = g.tiles[k], h = Math.min(Math.floor(most[i] / rise), side ? Math.max(t.h, Math.ceil(least[i] / fall - 1.4 * bends(x, y))) : t.h);
    if (h === t.h || way.tiles.has(k) || fixed(t) || stays.has(k) || !free(tileAt(g, x + 1, y)) || !free(tileAt(g, x - 1, y)) || !free(tileAt(g, x, y + 1)) || !free(tileAt(g, x, y - 1))) continue;
    hill.push([t, h]), changed.push({ x, y });
  }
  for (const [t, h] of hill) t.h = h;
  // ---------- the path ----------
  for (const [k, t] of way.tiles) { g.tiles[k] = { ground: 'grass', ...lying(g.tiles[k]), ...t }; changed.push({ x: k % w, y: Math.floor(k / w) }); }
  const gone = new Set(beside.filter((t) => { const on = goes(t) && way.tiles.get(t.y * w + t.x); return on && (on.ramp || (isFlora(t.kind) && isSolidFlora(t.kind))); }));
  if (gone.size) l.things = l.things.filter((t) => !gone.has(t));
  if (path && g.soil) for (const p of smooth(way.middle)) {
    const r = Math.max(0.75, wide / 2 - 0.6);
    for (let y = Math.max(0, Math.ceil(p.y - r)); y <= Math.min(g.h, p.y + r); y++) for (let x = Math.max(0, Math.ceil(p.x - r)); x <= Math.min(w, p.x + r); x++)
      if (Math.hypot(x - p.x, y - p.y) <= r && [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].every(([a, b]) => !tileAt(g, a, b)?.keep)) g.soil[y * (w + 1) + x] = TRAIL;
  }
  tidyStairs(g, changed);
  return landAt(changed);
}
const TRAIL = MATERIALS.indexOf('trail');

/** The line with its corners cut, twice, and a point for every quarter of a tile. */
function smooth(line: readonly Vec[]): Vec[] {
  const between = (a: Vec, b: Vec, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  for (let n = 0; n < 2; n++) line = line.length < 3 ? line : [line[0], ...line.slice(1).flatMap((b, i) => [between(line[i], b, 0.25), between(line[i], b, 0.75)]), line[line.length - 1]];
  return line.flatMap((a, i) => { const b = line[i + 1] ?? a, n = Math.max(1, Math.ceil(4 * Math.hypot(b.x - a.x, b.y - a.y))); return Array.from({ length: n }, (_, j) => between(a, b, j / n)); });
}
