// Where the squad can walk in a level, and what stands in its way: the editor's check and its view of the way. It walks
// tile by tile by the game's own rules, through doors, and through gates the squad can open. No Phaser.

import { edgeHeight, isHole, passable, reachable, tileAt, type IsoGrid, type Rise } from './iso';
import { footprint, isPlant, placeId, walls, type Level, type Thing } from './levelFile';
import { isLight } from './lighting';
import { isSolid, roomAt, wholeWorld, type RoomSpot } from './rooms';
import { gateRow, isDoor, openReached, startStory, storyRun } from './story';
import { eachTile, FEET, gap, onWay, type Body } from './blocks';
import { TILE } from './constants';
import type { Vec } from '../movement';
import { flora, isFlora, isSolidFlora } from './painterly/pack';
import { placed } from './painterly/place';
import { givesWay } from './painterly/actions';
import { cabinRing, doorTile } from './cabin';
import { cornerOf, spotOf } from './offGrid';
import { isTree } from './valleyNature';
import { limitedTiles } from './limits';
import { finish, type Slices } from '../slices';

/** What can be in the way. */
export type Why = 'water' | 'hole' | 'ice' | 'cliff' | 'stairs' | 'gate' | 'tree' | 'lamp' | 'chest' | 'cabin' | 'furniture' | 'floor' | 'door' | 'limit' | 'bridge' | 'stuck' | 'cut' | 'plant' | 'crowd' | 'art'; // the last six: checks.ts
/** A tile of the level, or of the inside of this building. */
export interface Spot { x: number; y: number; home?: Thing }
/** Tiles next to each other that stop the squad for the same reason. */
export interface Stop { why: Why; spots: Spot[] }
/** Something that is wrong with the level, in words for whoever builds it, and where. */
export interface Finding { text: string; stops: Stop[] }
/** Where the squad can get, tile by tile: `ends` is somewhere it could walk but never gets to. */
export type Reach = 'here' | 'ends' | 'closed';

export interface Way {
  findings: Finding[];
  /** From the start to the exit that is easiest to reach, straight through what is in the way. Empty without either. */
  route: Spot[];
  /** Everything that stops the squad somewhere, each place once. */
  stops: Stop[];
  /** In the level, or inside a building. */
  reach: (x: number, y: number, home?: Thing) => Reach;
  /** Whether the squad would get here if no trunk or rock stood in the way. */
  behindTrees: (x: number, y: number) => boolean;
  /** What stands on a tile and is as solid as a tree trunk. */
  solid: readonly Thing[];
  /** The ice paths that the squad gets to freeze, outdoors. */
  frozen: readonly Thing[];
}

/** What nobody walks through, though its tile is open ground. Hidden paths and cracked walls are ways. */
export const standsInTheWay = (t: Thing) => t.kind === 'chest' || isLight(t.kind) || (isPlant(t.kind) && isTree(t.kind)) || isSolidFlora(t.kind) || (t.kind === 'cabin' && cabinRing(cornerOf(t)).length > 0);
/** Where the trunk is, in world px. */
export const footOf = (t: Thing) => { if (isFlora(t.kind)) { const { x, y } = placed(flora(t.kind), t); return { x, y }; } return spotOf(t); };
/** Everything about it that nobody walks through: a log has several circles, and a cabin off the grid a ring of them. */
export const feetOf = (t: Thing): readonly Body[] => (t.kind === 'cabin' ? cabinRing(cornerOf(t)) : isFlora(t.kind) ? placed(flora(t.kind), t).blockers : [footOf(t)]);
/** What is in the way of a squad that walks from the middle of one tile to the middle of the next. */
interface Solid {
  on: Map<number, Thing>; // tiles where nobody can stand in the middle. A log, a big oak or a tree between two tiles closes more than one
  cut: Map<number, Thing>; // tiles with something in the way to the tile south of them
  east: Map<number, Thing>; // and to the tile east of them, for what is from the art library: wide things meet it from the middle of a tile already
  feet: Map<number, { t: Thing; p: Body }[]>; // the trunks on each tile, and the shapes that feet there can meet
  near: Uint8Array; // 1 where a step can meet any of them, so everywhere else it is known at once that nothing is in the way
}
const nothingSolid = (w: number, h: number): Solid => ({ on: new Map(), cut: new Map(), east: new Map(), feet: new Map(), near: new Uint8Array(w * h) });
/** Closer to a trunk than the squad can get, with feet of 12 × 6 px. `long`: how far down from here they walk. */
const hits = (p: Vec, x: number, y: number, long = 0) => Math.hypot(Math.max(0, Math.abs(p.x - x) - 6), Math.max(0, y - 3 - p.y, p.y - y - 3 - long)) < 5;
/** The same for a shape from the art library, on the way from one point to another. */
const inWay = (p: Body, x: number, y: number, wide = 0, long = 0) => onWay(p, { x, y }, { x: x + wide, y: y + long }, FEET);
function solidTiles(things: Thing[], w: number, h: number): Solid {
  const out = nothingSolid(w, h);
  for (const t of things) for (const p of feetOf(t)) {
    if (p.shape) {
      const [l, u, r, d] = p.shape.box, tile = (n: number, by: number) => Math.floor((n + by) / TILE), far = TILE * 1.5 + FEET;
      eachTile(p, FEET, (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const k = y * w + x, here = out.feet.get(k); if (here) here.push({ t, p }); else out.feet.set(k, [{ t, p }]); });
      for (let b = Math.max(0, tile(p.y + u, -far)); b <= Math.min(h - 1, tile(p.y + d, far)); b++) for (let a = Math.max(0, tile(p.x + l, -far)); a <= Math.min(w - 1, tile(p.x + r, far)); a++) {
        const n = b * w + a, x = (a + 0.5) * TILE, y = (b + 0.5) * TILE, off = gap(p, x, y);
        if (off > 1.5 * TILE + FEET) continue; // no step from here meets it
        out.near[n] = 1;
        if (off < FEET && !out.on.has(n)) out.on.set(n, t);
        if (!out.cut.has(n) && off < FEET + TILE && inWay(p, x, y, 0, TILE)) out.cut.set(n, t);
        if (!out.east.has(n) && off < FEET + TILE && inWay(p, x, y, TILE)) out.east.set(n, t);
      }
      continue;
    }
    const x = Math.floor(p.x / TILE), y = Math.floor(p.y / TILE), k = y * w + x;
    if (x >= 0 && y >= 0 && x < w && y < h) { const here = out.feet.get(k); if (here) here.push({ t, p }); else out.feet.set(k, [{ t, p }]); }
    for (const [dx, dy] of AROUND) {
      const a = x + dx, b = y + dy, n = b * w + a, mx = (a + 0.5) * TILE, my = (b + 0.5) * TILE;
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      if (hits(p, mx, my)) { if (!out.on.has(n)) out.on.set(n, t); }
      if (hits(p, mx, my, TILE) && !out.cut.has(n)) out.cut.set(n, t);
    }
    for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) out.near[b * w + a] = 1;
  }
  return out;
}
const AROUND = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y]));
/**
 * Is there room for the squad to squeeze between two trunks that stand corner to corner? As much as when both stand in the
 * middle of their tiles: feet of 12 × 6 px, and 5 px kept from each trunk (fitsFeet).
 */
export function squeeze(a: Thing, b: Thing): boolean { return between(footOf(a), footOf(b)); }
function between(p: Vec, q: Vec): boolean {
  return Math.hypot(Math.max(0, Math.abs(p.x - q.x) - 12), Math.max(0, Math.abs(p.y - q.y) - 6)) > 10.7;
}
/** What stands in the way of a step to the next tile, straight or past a corner. */
function meets({ on, cut, east, feet, near: close }: Solid, w: number, x: number, y: number, dx: number, dy: number): Thing | undefined {
  if (!close[y * w + x]) return;
  const to = on.get((y + dy) * w + x + dx);
  if (to || (!dx && !dy)) return to;
  const out = on.has(y * w + x); // it starts in the middle of something in the way, which is counted already
  if (!dx) return out ? undefined : cut.get((dy > 0 ? y : y - 1) * w + x);
  if (!dy) return out ? undefined : east.get(y * w + (dx > 0 ? x : x - 1));
  // Trees leave room to squeeze past at a corner. Those on one side of the step have to be far enough from those on the other.
  const cx = (x + (dx + 1) / 2) * TILE, cy = (y + (dy + 1) / 2) * TILE, near = [...(out ? [] : [[0, 0]]), [dx, 0], [0, dy], [dx, dy]].flatMap(([a, b]) => feet.get((y + b) * w + x + a) ?? []);
  if (near.some((n) => n.p.shape)) return pastShapes(near, { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }, dx, dy, out);
  const side = ({ p }: { p: Vec }) => (p.x - cx) * dy - (p.y - cy) * dx, left = near.filter((n) => side(n) <= 0), right = near.filter((n) => side(n) >= 0);
  return left.find((a) => right.some((b) => !between(a.p, b.p)))?.t;
}
/** The same where a shape is near: some way past the corner has to be free, straight or a little to either side. */
function pastShapes(near: readonly { t: Thing; p: Body }[], from: Vec, dx: number, dy: number, out: boolean): Thing | undefined {
  const to = { x: from.x + dx * TILE, y: from.y + dy * TILE }, all = [...new Map(near.map((n) => [n.p, n])).values()].filter(({ p }) => !out || !(p.shape ? inWay(p, from.x, from.y) : hits(p, from.x, from.y)));
  const stops = (p: Body, a: Vec, b: Vec) => (p.shape ? onWay(p, a, b, FEET + 0.3) : [0, 0.25, 0.5, 0.75, 1].some((k) => hits(p, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)));
  let first: Thing | undefined;
  for (const k of [0, 2, -2, 4, -4, 6, -6]) {
    const past = { x: from.x + dx * TILE / 2 - dy * k, y: from.y + dy * TILE / 2 + dx * k }, stop = all.find(({ p }) => stops(p, from, past) || stops(p, past, to));
    if (!stop) return;
    first ??= stop.t;
  }
  return first;
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Stands on every tile where the squad can't go. */
const LIMIT = {} as Thing;
function* closeOff(s: Solid, l: Level, w: number, start: Thing): Slices<void> {
  let done = 0;
  if (l.limits) for (const n of limitedTiles(l.limits, l.grid.w, l.grid.h, start)) {
    const x = n % l.grid.w, y = Math.floor(n / l.grid.w), k = y * w + x;
    if (++done % PART === 0) yield; // beside an area to stay inside is nearly the whole level
    if (!s.on.has(k)) s.on.set(k, LIMIT);
    for (const [dx, dy] of AROUND) if (x + dx >= 0 && x + dx < w && s.near[k + dy * w + dx] === 0) s.near[k + dy * w + dx] = 1;
  }
}
const whyOf = (t: Thing): Why => (t === LIMIT ? 'limit' : isLight(t.kind) ? 'lamp' : t.kind === 'chest' ? 'chest' : t.kind === 'cabin' ? 'cabin' : 'tree');
/** How hard it would be for the builder to clear. The way goes where the least is wrong, and is as short as it can be after that. */
const EFFORT: Record<Why, number> = { gate: 6, door: 6, ice: 7, tree: 7, lamp: 7, chest: 7, limit: 7, furniture: 8, stairs: 9, floor: 10, water: 10, hole: 10, cliff: 10, cabin: 40, bridge: 0, stuck: 0, cut: 0, plant: 0, crowd: 0, art: 0 };
const FAR = 100_000; // longer than any way there is

/** Tiles, by their number. */
export class Tiles {
  private readonly is: Uint8Array;
  readonly all: number[] = [];
  constructor(size: number) { this.is = new Uint8Array(size); }
  add(k: number) { if (!this.is[k]) (this.is[k] = 1), this.all.push(k); }
  has(k: number) { return this.is[k] === 1; }
}
const PART = 4000; // tiles between two moments when the work can wait

/** Everywhere the squad gets to. Opens the gates it can on `grid`. `solid`: tiles that something stands on. */
function* walk(things: Thing[], rooms: readonly RoomSpot[], grid: IsoGrid, start: Thing, solid: Solid): Slices<Tiles> {
  const used = new Set<Thing>(), { w, h } = grid;
  const pass = function* (): Slices<Tiles> {
    const seen = new Tiles(w * h), { all } = seen;
    seen.add(start.y * w + start.x);
    for (let n = 0; n < all.length; n++) {
      if (n % PART === PART - 1) yield;
      const k = all[n], x = k % w, y = Math.floor(k / w);
      for (const [dx, dy] of STEPS) { const a = x + dx, b = y + dy, to = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && !seen.has(to) && reachable(grid, x, y, a, b) && !meets(solid, w, x, y, dx, dy)) seen.add(to); }
      const on = rooms.length ? through(rooms, x, y) : undefined;
      if (on) seen.add(on.y * w + on.x);
    }
    return seen;
  };
  let seen = yield* pass();
  while (openReached(things, grid, (x, y) => seen.has(y * w + x), used)) seen = yield* pass();
  return seen;
}
/** The other side of a door, from the tile before it or from the doormat. */
function through(rooms: readonly RoomSpot[], x: number, y: number) {
  for (const { door, mat } of rooms) if (door.x === x && door.y === y) return mat; else if (mat.x === x && mat.y === y) return door;
}

/** A heap: the smallest cost comes out first. */
export class Queue {
  private readonly costs: number[] = [];
  private readonly tiles: number[] = [];
  /** The cost of the one that came out last. */
  cost = 0;
  private swap(i: number, j: number) { const { costs: a, tiles: b } = this, c = a[i], t = b[i]; (a[i] = a[j]), (a[j] = c), (b[i] = b[j]), (b[j] = t); }
  push(cost: number, k: number) {
    const { costs: a } = this;
    let i = a.push(cost) - 1;
    this.tiles.push(k);
    for (let up; i && a[(up = (i - 1) >> 1)] > a[i]; i = up) this.swap(i, up);
  }
  pop(): number | undefined {
    const { costs: a, tiles: b } = this, top = b[0], last = a.length - 1;
    if (last < 0) return;
    this.cost = a[0];
    this.swap(0, last), a.pop(), b.pop();
    for (let i = 0; ;) {
      let least = i;
      const l = 2 * i + 1, r = l + 1;
      if (l < last && a[l] < a[least]) least = l;
      if (r < last && a[r] < a[least]) least = r;
      if (least === i) return top;
      this.swap(i, least), (i = least);
    }
  }
}

export const surveyWay = (from: Level): Way => finish(surveySteps(from));
export function* surveySteps(from: Level): Slices<Way> {
  const { level: l, rooms } = wholeWorld(from, placeId), { w } = l.grid;
  const start = l.things.find((t) => t.kind === 'start'), exits = l.things.filter((t) => t.kind === 'exit');
  const key = (t: { x: number; y: number }) => t.y * w + t.x;
  const solid = solidTiles(l.things.filter((t) => standsInTheWay(t) && !(isFlora(t.kind) && givesWay(t.kind))), w, l.grid.h); // what the squad can break or push is no wall
  if (start) yield* closeOff(solid, from, w, start);
  const shut = () => { const grid = walls(l); startStory(storyRun(l.things, placeId).story, grid); return grid; }; // gates shut

  // Where a room's tiles are in the builder's own level.
  const homes = rooms.map(({ x, door, mat }) => {
    const home = from.things.find((t) => { const d = t.kind === 'cabin' && doorTile(cornerOf(t)); return d && d.x === door.x && d.y === door.y; })!, own = home.inside!.things.find((t) => t.kind === 'mat')!;
    return { home, dx: mat.x - own.x, dy: mat.y - own.y, x };
  });
  const spot = (k: number): Spot | undefined => {
    const x = k % w, y = Math.floor(k / w);
    if (x < from.grid.w && y < from.grid.h) return { x, y };
    const r = homes[roomAt(rooms, x, y)];
    return r && { x: x - r.dx, y: y - r.dy, home: r.home };
  };

  yield;
  const grid = shut(), size = w * l.grid.h, seen = start ? yield* walk(l.things, rooms, grid, start, solid) : new Tiles(0);
  const reach = (x: number, y: number, home?: Thing): Reach => {
    const r = home && homes.find((h) => h.home === home), i = x + (r?.dx ?? 0), j = y + (r?.dy ?? 0), t = tileAt(grid, i, j);
    if (!t || (home && !r)) return 'closed';
    return seen.has(j * w + i) ? 'here' : (t.water && !t.ice) || t.gate || isHole(t) || solid.on.has(j * w + i) ? 'closed' : 'ends';
  };
  const way: Way = { findings: [], route: [], stops: [], reach, behindTrees: () => false, solid: from.things.filter(standsInTheWay), frozen: from.things.filter((t) => t.kind === 'crossing' && !tileAt(grid, t.x, t.y)?.water) };
  if (!start) return (way.findings = [{ text: 'The squad has no start point.', stops: [] }]), way;

  // ---------- the easiest way to everywhere, through whatever is in it ----------
  const standing = new Map(l.things.filter((t) => t.kind === 'cabin' || isSolid(t.kind) || isDoor(t.kind)).flatMap((t) => footprint(t).map(([x, y]) => [y * w + x, t] as const)));
  /** What stops a step to the next tile, and how much of it. Undefined: nobody could ever go there. */
  const stops = (x: number, y: number, dx: number, dy: number): [Why, number] | undefined => {
    const a = tileAt(grid, x, y)!, b = tileAt(grid, x + dx, y + dy), k = (y + dy) * w + x + dx, on = standing.get(k);
    if (!b || (b.off && roomAt(rooms, x + dx, y + dy) < 0)) return;
    if (b.off) return ['floor', 1];
    if (b.gate) return [on?.kind === 'cabin' ? 'cabin' : on && isSolid(on.kind) ? 'furniture' : 'gate', 1];
    if (b.water && !b.ice) return [on ? 'ice' : 'water', 1];
    if (isHole(b)) return ['hole', 1];
    const s = meets(solid, w, x, y, dx, dy);
    if (s) return [whyOf(s), 1];
    const side: Rise = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N', back: Rise = dx > 0 ? 'W' : dx < 0 ? 'E' : dy > 0 ? 'N' : 'S';
    const from = (a.water && !a.ice) || a.gate || isHole(a) ? a.h : edgeHeight(a, side), to = edgeHeight(b, back); // out of what is already in the way
    if (from === to && from !== undefined) return ['water', 0]; // nothing more
    return a.ramp || b.ramp ? ['stairs', 1] : ['cliff', Math.abs(a.h - b.h)];
  };
  const cleared = new Map<number, Stop>(); // shown already, so what else lies behind it needs no second gap in the same row of trees
  const cost = new Float64Array(size), before = new Int32Array(size), reasons = new Array<Why | undefined>(size);
  const explore = function* (): Slices<void> {
    const queue = new Queue(), done = new Uint8Array(size), first = key(start), { h } = l.grid;
    cost.fill(Infinity), before.fill(-1), reasons.fill(undefined);
    (cost[first] = 0), queue.push(0, first);
    let n = 0;
    for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
      if (++n % PART === 0) yield;
      if (done[k]) continue;
      done[k] = 1;
      const c = queue.cost, x = k % w, y = Math.floor(k / w), from = k;
      const go = (to: number, step: number, why?: Why) => { if (c + step < cost[to]) (cost[to] = c + step), (before[to] = from), (reasons[to] = why), queue.push(c + step, to); };
      for (const [dx, dy] of STEPS) {
        const a = x + dx, b = y + dy, to = b * w + a;
        if (a < 0 || b < 0 || a >= w || b >= h || done[to]) continue;
        if (dx && dy) { if (reachable(grid, x, y, a, b) && !meets(solid, w, x, y, dx, dy)) go(to, 14); continue; }
        const free = passable(grid, x, y, a, b) && !meets(solid, w, x, y, dx, dy), no = free ? undefined : stops(x, y, dx, dy);
        if (no) go(to, 10 + (cleared.has(to) ? 0 : no[1] * EFFORT[no[0]] * FAR), no[1] && !cleared.has(to) ? no[0] : undefined);
        else if (free) go(to, 10);
      }
      const on = rooms.length ? through(rooms, x, y) : undefined;
      if (on) go(key(on), 10);
    }
  };
  yield* explore();
  /** The tiles on the way to one of these, from the start. */
  const wayTo = (goals: Thing[]) => {
    const to = goals.map(key).filter((k) => cost[k] < Infinity).sort((a, b) => cost[a] - cost[b])[0], steps: { k: number; why?: Why }[] = [];
    for (let k = to ?? -1; k >= 0; k = before[k]) steps.push({ k, why: reasons[k] });
    return steps.reverse();
  };
  const asked = new Set<Thing>(); // gates whose switch was looked for
  const blocks = function* (goals: Thing[][]): Slices<Stop[]> { const all: Stop[] = []; for (const g of goals) all.push(...(yield* blocksOne(g))); return all; };
  const blocksOne = function* (g: Thing[]): Slices<Stop[]> {
    const out: Stop[] = [], known: Stop[] = [], switches: Thing[][] = [];
    let last: Stop | undefined;
    for (const { k, why } of wayTo(g)) {
      const at = why && spot(k);
      if (!at) { if (cleared.has(k)) known.push(cleared.get(k)!); last = undefined; continue; }
      // A gate is shut because the squad can't get to what opens it, so that is in the way too.
      const gate = why === 'gate' || why === 'ice' ? standing.get(k) : undefined;
      if (gate && !asked.has(gate)) {
        const row = gateRow(l.things, gate.id), opens = l.things.filter((t) => t.opens?.some((id) => row.some((r) => r.id === id)));
        for (const r of row) asked.add(r);
        if (opens.length && !opens.some((t) => seen.has(key(t)))) switches.push(opens);
      }
      if (last?.why === why) last.spots.push(at);
      else out.push((last = { why, spots: [at] }));
      cleared.set(k, last);
    }
    if (out.length) yield* explore();
    return [...new Set(known), ...out, ...(yield* blocks(switches))];
  };

  // ---------- what is wrong ----------
  const { findings } = way, open = yield* walk(l.things, rooms, shut(), start, nothingSolid(w, l.grid.h)); // as if nothing stood in the way
  way.behindTrees = (x, y) => open.has(y * w + x);
  const stuck = solid.on.get(key(start));
  if (stuck) findings.push({ text: 'Something stands so close to the start that the squad is stuck in it.', stops: [{ why: whyOf(stuck), spots: [spot(key(start))!] }] });
  for (const { door: d } of rooms) {
    // The door is on the building's own ground, so the tile before it has to be level with that.
    const t = tileAt(grid, d.x, d.y), wall = tileAt(grid, d.x - 1, d.y), out = d.x >= from.grid.w;
    if (t && !out && edgeHeight(t, 'W') === wall?.h) continue;
    const text = "Something blocks a cabin's door, so the squad can't go inside.", stop: Stop = { why: 'door', spots: [{ x: out ? d.x - 1 : d.x, y: d.y }] };
    const told = findings.find((f) => f.text === text);
    if (told) told.stops.push(stop); else findings.push({ text, stops: [stop] });
  }
  const got = (t: Thing) => seen.has(key(t)), could = (t: Thing) => open.has(key(t));
  /** Trees in the way are told apart from land in the way: they are the easier mistake to miss, and to put right. */
  const whose = (stops: Stop[]) => (stops.every((s) => s.why === 'tree') ? 'Trees block' : stops.every((s) => s.why === 'limit') ? (from.limits!.some((a) => a.stay) ? 'The edge of an area blocks' : 'A no-go area blocks') : 'Something blocks');
  if (!exits.length) findings.push({ text: 'There is no exit yet.', stops: [] });
  else {
    way.route = wayTo(exits).flatMap(({ k }) => spot(k) ?? []);
    if (!exits.some(got)) { const s = yield* blocks([exits]); findings.push({ text: exits.some(could) ? `${whose(s)} the way from the start to the exit.` : "The squad can't walk from the start to the exit.", stops: s }); }
  }
  for (const [name, kinds] of [['checkpoint', ['checkpoint']], ['treat', ['treat', 'heal']]] as const) {
    const missed = l.things.filter((t) => (kinds as readonly string[]).includes(t.kind) && !got(t));
    if (!missed.length) continue;
    const s = yield* blocks(missed.map((t) => [t]));
    findings.push({ text: missed.every(could) ? `${whose(s)} the way to a ${name}.` : `The squad can't reach every ${name}.`, stops: s });
  }
  way.stops = [...new Set(findings.flatMap((f) => f.stops))]; // each place once, however much is behind it
  return way;
}

/** What would stop the squad from finishing this level, in words for whoever builds it. */
export const problems = (l: Level): string[] => surveyWay(l).findings.map((f) => f.text);

/** The tiles that something among these keeps the squad from the middle of. */
export const solidOn = (things: readonly Pick<Thing, 'kind' | 'x' | 'y' | 'dx' | 'dy' | 'flip' | 'turn'>[], w: number, h: number): Set<number> => new Set(solidTiles(things.filter((t) => standsInTheWay(t as Thing)) as Thing[], w, h).on.keys());
/** Every tile the squad gets to from a start, with `more` standing in the level too. `grid`: the level's, with walls. */
export const groundReached = (things: Thing[], more: readonly Thing[], grid: IsoGrid, start: Thing): Tiles => finish(walk(things, [], { ...grid, tiles: [...grid.tiles] }, start, solidTiles([...things, ...more].filter(standsInTheWay), grid.w, grid.h)));

/**
 * Where the squad gets in a level without gates, and what of it something new would close. Only the ground round the new is
 * walked again, so it takes no longer in a bigger level.
 */
export class Walked {
  private box?: { x0: number; y0: number; x1: number; y1: number };
  private inside?: Int32Array; // the places in the box as they were, by number
  private beyond?: { of: Int32Array; count: number }; // and those outside it

  private constructor(private readonly grid: IsoGrid, private readonly trunks: Thing[], private readonly solid: Solid, private readonly start: number, readonly before: Tiles) {}
  /** `grid`: the level's, with walls. */
  static *steps(things: Thing[], grid: IsoGrid, start: Thing): Slices<Walked> {
    const trunks = things.filter(standsInTheWay), solid = solidTiles(trunks, grid.w, grid.h);
    yield;
    return new Walked(grid, trunks, solid, start.y * grid.w + start.x, yield* walk([], [], grid, start, solid));
  }

  /** The ground these can be on. */
  about(x0: number, y0: number, x1: number, y1: number) {
    const { w, h } = this.grid, box = { x0: Math.max(0, x0 - 5), y0: Math.max(0, y0 - 5), x1: Math.min(w, x1 + 6), y1: Math.min(h, y1 + 6) }, was = this.box;
    if (was && was.x0 === box.x0 && was.y0 === box.y0 && was.x1 === box.x1 && was.y1 === box.y1) return;
    (this.box = box), (this.beyond = undefined), (this.inside = this.places(this.solid, true).of);
  }

  private within(k: number) { const { x0, y0, x1, y1 } = this.box!, { w } = this.grid, x = k % w, y = (k - x) / w; return x >= x0 && x < x1 && y >= y0 && y < y1; }
  /** Numbers the places that hang together, in the box or outside it. 0: nobody gets there. */
  private places(solid: Solid, within: boolean) {
    const { grid, before, start } = this, { w, h } = grid, of = new Int32Array(w * h);
    let count = 0;
    const free = (k: number) => before.has(k) && !of[k] && (k === start || !solid.on.has(k)) && this.within(k) === within;
    const from = (first: number) => {
      const todo = [first];
      of[first] = ++count;
      for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
        const x = k % w, y = (k - x) / w;
        for (const [dx, dy] of STEPS) { const a = x + dx, b = y + dy, to = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && free(to) && reachable(grid, x, y, a, b) && !meets(solid, w, x, y, dx, dy)) (of[to] = count), todo.push(to); }
      }
    };
    if (within) { const { x0, y0, x1, y1 } = this.box!; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (free(y * w + x)) from(y * w + x); }
    else for (const k of before.all) if (free(k)) from(k);
    return { of, count };
  }

  /** With these too: what the squad no longer gets to in the box, and what it still does. Undefined when nothing is closed. */
  closed(more: readonly Thing[]): { cut: (k: number) => boolean; open: (k: number) => boolean } | undefined {
    const { grid, before, start } = this, { w, h } = grid, { x0, y0, x1, y1 } = this.box!, near = this.trunks.filter((t) => t.x > x0 - 9 && t.x < x1 + 9 && t.y > y0 - 9 && t.y < y1 + 9);
    const solid = solidTiles([...near, ...more], w, h), now = this.places(solid, true), same = new Map<number, number>();
    let split = false;
    for (let y = y0; y < y1 && !split; y++) for (let x = x0; x < x1; x++) { const k = y * w + x, p = now.of[k]; if (!p) continue; const was = this.inside![k], one = same.get(was); if (one === undefined) same.set(was, p); else if (one !== p) { split = true; break; } }
    if (!split) return;
    // It fell apart in the box. The parts can still hang together round the outside.
    const out = (this.beyond ??= this.places(this.solid, false)), up = Array.from({ length: now.count + out.count + 1 }, (_, i) => i);
    const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, number = (k: number) => (this.within(k) ? now.of[k] : out.of[k] && out.of[k] + now.count);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (x > x0 && y > y0 && x < x1 - 1 && y < y1 - 1) continue;
      const k = y * w + x;
      if (!now.of[k]) continue;
      for (const [dx, dy] of STEPS) { const a = x + dx, b = y + dy, to = b * w + a; if (a < 0 || b < 0 || a >= w || b >= h || this.within(to) || !out.of[to]) continue; if (reachable(grid, x, y, a, b) && !meets(this.solid, w, x, y, dx, dy)) up[top(number(k))] = top(number(to)); }
    }
    const home = top(number(start)), open = (k: number) => { const n = number(k); return n > 0 && top(n) === home; }, cut = (k: number) => before.has(k) && !(solid.on.has(k) && this.within(k)) && !open(k);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (cut(y * w + x)) return { cut, open };
  }
}
