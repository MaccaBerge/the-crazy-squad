// Where the squad can walk in a level, and what stands in its way: the editor's check and its view of the way. It walks
// tile by tile by the game's own rules, through doors, and through gates the squad can open. No Phaser.

import { edgeHeight, passable, reachable, tileAt, type IsoGrid, type Rise } from './iso';
import { footprint, isPlant, placeId, walls, type Level, type Thing } from './levelFile';
import { isLight } from './lighting';
import { isSolid, roomAt, wholeWorld, type RoomSpot } from './rooms';
import { gateRow, isDoor, openReached, startStory, storyRun } from './story';
import { TILE } from './constants';
import type { Vec } from '../movement';
import { flora, isFlora, isSolidFlora } from './painterly/pack';
import { placed } from './painterly/place';
import { givesWay } from './painterly/actions';
import { cabinRing, doorTile } from './cabin';
import { cornerOf, spotOf } from './offGrid';
import { isTree } from './valleyNature';

/** What can be in the way. */
export type Why = 'water' | 'ice' | 'cliff' | 'stairs' | 'gate' | 'tree' | 'lamp' | 'chest' | 'cabin' | 'furniture' | 'floor' | 'door' | 'bridge' | 'stuck' | 'cut' | 'plant' | 'crowd' | 'art'; // the last six: checks.ts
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
  /** What stands on a tile and is as solid as a tree trunk. */
  solid: readonly Thing[];
}

/** What nobody walks through, though its tile is open ground. Hidden paths and cracked walls are ways. */
export const standsInTheWay = (t: Thing) => t.kind === 'chest' || isLight(t.kind) || (isPlant(t.kind) && isTree(t.kind)) || isSolidFlora(t.kind) || (t.kind === 'cabin' && cabinRing(cornerOf(t)).length > 0);
/** Where the trunk is, in world px. */
export const footOf = (t: Thing) => { if (isFlora(t.kind)) { const { x, y } = placed(flora(t.kind), t); return { x, y }; } return spotOf(t); };
/** The middles of everything about it that nobody walks through: a log has several, and a cabin off the grid a ring of them. */
export const feetOf = (t: Thing): Vec[] => (t.kind === 'cabin' ? cabinRing(cornerOf(t)) : isFlora(t.kind) ? placed(flora(t.kind), t).blockers : [footOf(t)]);
/** What is in the way of a squad that walks from the middle of one tile to the middle of the next. */
interface Solid {
  on: Map<number, Thing>; // tiles where nobody can stand in the middle. A log, a big oak or a tree between two tiles closes more than one
  cut: Map<number, Thing>; // tiles with something in the way to the tile south of them
  feet: Map<number, { t: Thing; p: Vec }[]>; // the trunks on each tile
}
const NOTHING_SOLID: Solid = { on: new Map(), cut: new Map(), feet: new Map() };
/** Closer to a trunk than the squad can get, with feet of 12 × 6 px. `long`: how far down from here they walk. */
const hits = (p: Vec, x: number, y: number, long = 0) => Math.hypot(Math.max(0, Math.abs(p.x - x) - 6), Math.max(0, y - 3 - p.y, p.y - y - 3 - long)) < 5;
function solidTiles(things: Thing[], w: number, h: number): Solid {
  const out: Solid = { on: new Map(), cut: new Map(), feet: new Map() };
  for (const t of things) for (const p of feetOf(t)) {
    const x = Math.floor(p.x / TILE), y = Math.floor(p.y / TILE), k = y * w + x;
    if (x >= 0 && y >= 0 && x < w && y < h) { const here = out.feet.get(k); if (here) here.push({ t, p }); else out.feet.set(k, [{ t, p }]); }
    for (const [dx, dy] of AROUND) {
      const a = x + dx, b = y + dy, n = b * w + a, mx = (a + 0.5) * TILE, my = (b + 0.5) * TILE;
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      if (hits(p, mx, my) && !out.on.has(n)) out.on.set(n, t);
      if (hits(p, mx, my, TILE) && !out.cut.has(n)) out.cut.set(n, t);
    }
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
function meets({ on, cut, feet }: Solid, w: number, x: number, y: number, dx: number, dy: number): Thing | undefined {
  const to = on.get((y + dy) * w + x + dx);
  if (to || (!dx && !dy)) return to;
  const out = on.has(y * w + x); // it starts in the middle of something in the way, which is counted already
  if (!dx) return out ? undefined : cut.get((dy > 0 ? y : y - 1) * w + x);
  if (!dy) return;
  // Trees leave room to squeeze past at a corner. Those on one side of the step have to be far enough from those on the other.
  const cx = (x + (dx + 1) / 2) * TILE, cy = (y + (dy + 1) / 2) * TILE, near = [...(out ? [] : [[0, 0]]), [dx, 0], [0, dy], [dx, dy]].flatMap(([a, b]) => feet.get((y + b) * w + x + a) ?? []);
  const side = ({ p }: { p: Vec }) => (p.x - cx) * dy - (p.y - cy) * dx, left = near.filter((n) => side(n) <= 0), right = near.filter((n) => side(n) >= 0);
  return left.find((a) => right.some((b) => !between(a.p, b.p)))?.t;
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

const whyOf = (t: Thing): Why => (isLight(t.kind) ? 'lamp' : t.kind === 'chest' ? 'chest' : t.kind === 'cabin' ? 'cabin' : 'tree');
/** How hard it would be for the builder to clear. The way goes where the least is wrong, and is as short as it can be after that. */
const EFFORT: Record<Why, number> = { gate: 6, door: 6, ice: 7, tree: 7, lamp: 7, chest: 7, furniture: 8, stairs: 9, floor: 10, water: 10, cliff: 10, cabin: 40, bridge: 0, stuck: 0, cut: 0, plant: 0, crowd: 0, art: 0 };
const FAR = 100_000; // longer than any way there is

/** Everywhere the squad gets to. Opens the gates it can on `grid`. `solid`: tiles that something stands on. */
function walk(things: Thing[], rooms: readonly RoomSpot[], grid: IsoGrid, start: Thing, solid: Solid): Set<number> {
  const used = new Set<Thing>();
  const pass = () => {
    const seen = new Set([start.y * grid.w + start.x]);
    for (const k of seen) {
      const x = k % grid.w, y = Math.floor(k / grid.w);
      for (const [dx, dy] of STEPS) { const to = (y + dy) * grid.w + x + dx; if (tileAt(grid, x + dx, y + dy) && !seen.has(to) && reachable(grid, x, y, x + dx, y + dy) && !meets(solid, grid.w, x, y, dx, dy)) seen.add(to); }
      const on = through(rooms, x, y);
      if (on) seen.add(on.y * grid.w + on.x);
    }
    return seen;
  };
  let seen = pass();
  while (openReached(things, grid, (x, y) => seen.has(y * grid.w + x), used)) seen = pass();
  return seen;
}
/** The other side of a door, from the tile before it or from the doormat. */
function through(rooms: readonly RoomSpot[], x: number, y: number) {
  for (const { door, mat } of rooms) if (door.x === x && door.y === y) return mat; else if (mat.x === x && mat.y === y) return door;
}

/** A heap: the smallest cost comes out first. */
class Queue {
  private a: [number, number][] = [];
  push(cost: number, k: number) {
    const { a } = this;
    let i = a.push([cost, k]) - 1;
    for (let up; i && a[(up = (i - 1) >> 1)][0] > a[i][0]; i = up) [a[i], a[up]] = [a[up], a[i]];
  }
  pop() {
    const { a } = this, top = a[0], last = a.pop();
    if (!last || !a.length) return top;
    a[0] = last;
    for (let i = 0; ;) {
      let least = i;
      for (const n of [2 * i + 1, 2 * i + 2]) if (n < a.length && a[n][0] < a[least][0]) least = n;
      if (least === i) return top;
      [a[i], a[least]] = [a[least], a[i]], (i = least);
    }
  }
}

export function surveyWay(from: Level): Way {
  const { level: l, rooms } = wholeWorld(from, placeId), { w } = l.grid;
  const start = l.things.find((t) => t.kind === 'start'), exits = l.things.filter((t) => t.kind === 'exit');
  const key = (t: { x: number; y: number }) => t.y * w + t.x;
  const solid = solidTiles(l.things.filter((t) => standsInTheWay(t) && !(isFlora(t.kind) && givesWay(t.kind))), w, l.grid.h); // what the squad can break or push is no wall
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

  const grid = shut(), seen = start ? walk(l.things, rooms, grid, start, solid) : new Set<number>();
  const reach = (x: number, y: number, home?: Thing): Reach => {
    const r = home && homes.find((h) => h.home === home), i = x + (r?.dx ?? 0), j = y + (r?.dy ?? 0), t = tileAt(grid, i, j);
    if (!t || (home && !r)) return 'closed';
    return seen.has(j * w + i) ? 'here' : t.water || t.gate || solid.on.has(j * w + i) ? 'closed' : 'ends';
  };
  const way: Way = { findings: [], route: [], stops: [], reach, solid: from.things.filter(standsInTheWay) };
  if (!start) return (way.findings = [{ text: 'The squad has no start point.', stops: [] }]), way;

  // ---------- the easiest way to everywhere, through whatever is in it ----------
  const standing = new Map(l.things.filter((t) => t.kind === 'cabin' || isSolid(t.kind) || isDoor(t.kind)).flatMap((t) => footprint(t).map(([x, y]) => [y * w + x, t] as const)));
  /** What stops a step to the next tile, and how much of it. Undefined: nobody could ever go there. */
  const stops = (x: number, y: number, dx: number, dy: number): [Why, number] | undefined => {
    const a = tileAt(grid, x, y)!, b = tileAt(grid, x + dx, y + dy), k = (y + dy) * w + x + dx, on = standing.get(k);
    if (!b || (b.off && roomAt(rooms, x + dx, y + dy) < 0)) return;
    if (b.off) return ['floor', 1];
    if (b.gate) return [on?.kind === 'cabin' ? 'cabin' : on && isSolid(on.kind) ? 'furniture' : 'gate', 1];
    if (b.water) return [on ? 'ice' : 'water', 1];
    const s = meets(solid, w, x, y, dx, dy);
    if (s) return [whyOf(s), 1];
    const side: Rise = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N', back: Rise = dx > 0 ? 'W' : dx < 0 ? 'E' : dy > 0 ? 'N' : 'S';
    const from = a.water || a.gate ? a.h : edgeHeight(a, side), to = edgeHeight(b, back); // out of what is already in the way
    if (from === to && from !== undefined) return ['water', 0]; // nothing more
    return a.ramp || b.ramp ? ['stairs', 1] : ['cliff', Math.abs(a.h - b.h)];
  };
  const cleared = new Map<number, Stop>(); // shown already, so what else lies behind it needs no second gap in the same row of trees
  let cost = new Map<number, number>(), before = new Map<number, { k: number; why?: Why }>();
  const explore = () => {
    const queue = new Queue(), done = new Set<number>();
    (cost = new Map([[key(start), 0]])), (before = new Map());
    queue.push(0, key(start));
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [c, k] = next, x = k % w, y = Math.floor(k / w);
      if (done.has(k)) continue;
      done.add(k);
      const go = (to: number, step: number, why?: Why) => { if (c + step < (cost.get(to) ?? Infinity)) cost.set(to, c + step), before.set(to, { k, why }), queue.push(c + step, to); };
      for (const [dx, dy] of STEPS) {
        const to = (y + dy) * w + x + dx;
        if (!tileAt(grid, x + dx, y + dy) || done.has(to)) continue;
        if (dx && dy) { if (reachable(grid, x, y, x + dx, y + dy) && !meets(solid, w, x, y, dx, dy)) go(to, 14); continue; }
        const free = passable(grid, x, y, x + dx, y + dy) && !meets(solid, w, x, y, dx, dy), no = free ? undefined : stops(x, y, dx, dy);
        if (no) go(to, 10 + (cleared.has(to) ? 0 : no[1] * EFFORT[no[0]] * FAR), no[1] && !cleared.has(to) ? no[0] : undefined);
        else if (free) go(to, 10);
      }
      const on = through(rooms, x, y);
      if (on) go(key(on), 10);
    }
  };
  explore();
  /** The tiles on the way to one of these, from the start. */
  const wayTo = (goals: Thing[]) => {
    const to = goals.map(key).filter((k) => cost.has(k)).sort((a, b) => cost.get(a)! - cost.get(b)!)[0], steps: { k: number; why?: Why }[] = [];
    for (let k: number | undefined = to; k !== undefined; k = before.get(k)?.k) steps.unshift({ k, why: before.get(k)?.why });
    return steps;
  };
  const asked = new Set<Thing>(); // gates whose switch was looked for
  const blocks = (goals: Thing[][]): Stop[] => goals.flatMap((g) => {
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
    if (out.length) explore();
    return [...new Set(known), ...out, ...blocks(switches)];
  });

  // ---------- what is wrong ----------
  const { findings } = way, open = walk(l.things, rooms, shut(), start, NOTHING_SOLID); // as if nothing stood in the way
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
  const whose = (stops: Stop[]) => (stops.every((s) => s.why === 'tree') ? 'Trees block' : 'Something blocks');
  if (!exits.length) findings.push({ text: 'There is no exit yet.', stops: [] });
  else {
    way.route = wayTo(exits).flatMap(({ k }) => spot(k) ?? []);
    if (!exits.some(got)) { const s = blocks([exits]); findings.push({ text: exits.some(could) ? `${whose(s)} the way from the start to the exit.` : "The squad can't walk from the start to the exit.", stops: s }); }
  }
  for (const [name, kinds] of [['checkpoint', ['checkpoint']], ['treat', ['treat', 'heal']]] as const) {
    const missed = l.things.filter((t) => (kinds as readonly string[]).includes(t.kind) && !got(t));
    if (!missed.length) continue;
    const s = blocks(missed.map((t) => [t]));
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
export const groundReached = (things: Thing[], more: readonly Thing[], grid: IsoGrid, start: Thing) => walk(things, [], { ...grid, tiles: [...grid.tiles] }, start, solidTiles([...things, ...more].filter(standsInTheWay), grid.w, grid.h));
