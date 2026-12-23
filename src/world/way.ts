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
import { isTree, standsAt } from './valleyNature';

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
export const standsInTheWay = (t: Thing) => t.kind === 'chest' || isLight(t.kind) || (isPlant(t.kind) && isTree(t.kind)) || isSolidFlora(t.kind);
/** Where the trunk is, in world px. */
export const footOf = (t: Thing) => { if (isFlora(t.kind)) { const { x, y } = placed(flora(t.kind), t); return { x, y }; } const off = isPlant(t.kind) ? standsAt(t.kind, t.plant) : { x: 0, y: 0 }; return { x: (t.x + 0.5) * TILE + off.x, y: (t.y + 0.5) * TILE + off.y }; };
/** The middles of everything about it that nobody walks through: a log has several. */
export const feetOf = (t: Thing): Vec[] => (isFlora(t.kind) ? placed(flora(t.kind), t).blockers : [footOf(t)]);
/** What stands on which tile. A log or a big oak takes more than one. */
interface Solid { t: Thing; at: Vec[] }
function solidTiles(things: Thing[], w: number, h: number): Map<number, Solid> {
  const out = new Map<number, Solid>();
  for (const t of things) for (const f of feetOf(t)) {
    const x = Math.floor(f.x / TILE), y = Math.floor(f.y / TILE), k = y * w + x, on = out.get(k);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    if (on) on.at.push(f); else out.set(k, { t, at: [f] });
  }
  return out;
}
/**
 * Is there room for the squad to squeeze between two trunks that stand corner to corner? As much as when both stand in the
 * middle of their tiles: feet of 12 × 6 px, and 5 px kept from each trunk (fitsFeet).
 */
export function squeeze(a: Thing, b: Thing): boolean { return between(footOf(a), footOf(b)); }
function between(p: Vec, q: Vec): boolean {
  return Math.hypot(Math.max(0, Math.abs(p.x - q.x) - 12), Math.max(0, Math.abs(p.y - q.y) - 6)) > 10.7;
}
/** Can the squad step to the tile at a corner, past what stands on the two tiles beside the step? */
const slips = (solid: ReadonlyMap<number, Solid>, w: number, x: number, y: number, dx: number, dy: number) => {
  const a = solid.get(y * w + x + dx), b = solid.get((y + dy) * w + x);
  return !a || !b || a.at.every((p) => b.at.every((q) => between(p, q)));
};
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** How hard it would be for the builder to clear. The way goes where the least is wrong, and is as short as it can be after that. */
const EFFORT: Record<Why, number> = { gate: 6, door: 6, ice: 7, tree: 7, lamp: 7, chest: 7, furniture: 8, stairs: 9, floor: 10, water: 10, cliff: 10, cabin: 40, bridge: 0, stuck: 0, cut: 0, plant: 0, crowd: 0, art: 0 };
const FAR = 100_000; // longer than any way there is

/** Everywhere the squad gets to. Opens the gates it can on `grid`. `solid`: tiles that something stands on. */
function walk(things: Thing[], rooms: readonly RoomSpot[], grid: IsoGrid, start: Thing, solid: ReadonlyMap<number, Solid>): Set<number> {
  const used = new Set<Thing>();
  const pass = () => {
    const seen = new Set([start.y * grid.w + start.x]);
    for (const k of seen) {
      const x = k % grid.w, y = Math.floor(k / grid.w);
      // Trees leave room to squeeze past at a corner, but not between two that stand side by side.
      for (const [dx, dy] of STEPS) { const to = (y + dy) * grid.w + x + dx; if (tileAt(grid, x + dx, y + dy) && !seen.has(to) && !solid.has(to) && reachable(grid, x, y, x + dx, y + dy) && (!dx || !dy || slips(solid, grid.w, x, y, dx, dy))) seen.add(to); }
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
  const solid = solidTiles(l.things.filter(standsInTheWay), w, l.grid.h);
  const shut = () => { const grid = walls(l); startStory(storyRun(l.things, placeId).story, grid); return grid; }; // gates shut

  // Where a room's tiles are in the builder's own level.
  const homes = rooms.map(({ x, door, mat }) => {
    const home = from.things.find((t) => t.kind === 'cabin' && t.x === door.x - 3 && t.y === door.y - 1)!, own = home.inside!.things.find((t) => t.kind === 'mat')!;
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
    return seen.has(j * w + i) ? 'here' : t.water || t.gate || solid.has(j * w + i) ? 'closed' : 'ends';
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
    const s = solid.get(k)?.t;
    if (s) return [isLight(s.kind) ? 'lamp' : s.kind === 'chest' ? 'chest' : 'tree', 1];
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
        if (dx && dy) { if (!solid.has(to) && reachable(grid, x, y, x + dx, y + dy) && slips(solid, w, x, y, dx, dy)) go(to, 14); continue; }
        const no = passable(grid, x, y, x + dx, y + dy) && !solid.has(to) ? undefined : stops(x, y, dx, dy);
        if (no) go(to, 10 + (cleared.has(to) ? 0 : no[1] * EFFORT[no[0]] * FAR), no[1] && !cleared.has(to) ? no[0] : undefined);
        else if (passable(grid, x, y, x + dx, y + dy) && !solid.has(to)) go(to, 10);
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
  const { findings } = way, open = walk(l.things, rooms, shut(), start, new Map()); // as if nothing stood in the way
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

/** The tiles that something among these stands on, as solid as a trunk. */
export const solidOn = (things: readonly Pick<Thing, 'kind' | 'x' | 'y' | 'dx' | 'dy' | 'flip'>[], w: number, h: number): Set<number> => new Set(solidTiles(things.filter((t) => standsInTheWay(t as Thing)) as Thing[], w, h).keys());
/** Every tile the squad gets to from a start, with `more` standing in the level too. `grid`: the level's, with walls. */
export const groundReached = (things: Thing[], more: readonly Thing[], grid: IsoGrid, start: Thing) => walk(things, [], { ...grid, tiles: [...grid.tiles] }, start, solidTiles([...things, ...more].filter(standsInTheWay), grid.w, grid.h));
