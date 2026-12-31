// What the Enemies tool does to the level: a dog's sight and its patrol, a group and what it comes after, set in the panel
// or by clicking the level. And what an enemy still needs. No screen, so every rule has a test (enemyTool.test.ts).

import { DOG_KINDS, isDogKind, type DogKind } from '../dogs/kinds';
import { asType, BARK, degrees, headCount, MOST, MOST_IN_ALL, STOPS, USUAL_SIGHT, waitsForItself, type DogPlan, type DogType, type Group } from '../world/enemies';
import { isHole, passable, tileAt, type IsoGrid } from '../world/iso';
import { isLight } from '../world/lighting';
import { footprint, isPlant, walls, type Level, type Thing } from '../world/levelFile';
import { hasFloor, isSolid, seek } from '../world/rooms';
import { secretNeeds } from '../world/secrets';
import { canLead, idOf, unfinished } from '../world/story';
import { isTree } from '../world/valleyNature';
import { thingAt, type Cell } from './edit';
import type { Aim } from './storyPanel';

/** The level as a dog walks it and sees it. `shut`: gates and cracked walls are closed, and paths of ice not yet frozen. */
export function ground(l: Level, shut: boolean): IsoGrid {
  const grid = walls(l);
  for (const t of l.things) {
    const tile = tileAt(grid, t.x, t.y)!;
    if (t.kind === 'gate' || t.kind === 'wall') tile.gate = shut;
    if (t.kind === 'crossing') tile.water = shut;
    if (t.kind === 'hidden') tile.veil = true;
  }
  return grid;
}
/** Whether a dog could walk from one tile to all of these. */
function walks(grid: IsoGrid, from: Cell, to: Cell[]): boolean {
  const seen = new Set([from.y * grid.w + from.x]), queue = [from];
  for (const c of queue) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = { x: c.x + dx, y: c.y + dy }, k = n.y * grid.w + n.x;
    if (!seen.has(k) && passable(grid, c.x, c.y, n.x, n.y)) (seen.add(k), queue.push(n));
  }
  return to.every((c) => seen.has(c.y * grid.w + c.x));
}
const stops = (t: Thing): Cell[] => (t.dog?.walk ?? []).map(([x, y]) => ({ x, y }));

/** A click in the panel. Returns what the next click on the level answers, if the change asks for one. */
export function enemyAct(l: Level, t: Thing, what: string, v: string): Aim | undefined {
  const g = t.group;
  if (isDogKind(t.kind)) {
    const { walk, round, ...rest } = t.dog ?? {}, own = (more: DogPlan) => { t.dog = { cone: 360, ...t.dog, ...more }; }; // whoever gets something new is no longer a dog from before
    if (what === 'type') { t.dog = asType(t.dog ?? {}, v as DogType); return v === 'patrol' && !walk ? { what: 'walk' } : undefined; }
    if (what === 'cone' || what === 'ears') own({ [what]: +v });
    if (what === 'sweeps' || what === 'wary' || what === 'sleeps' || what === 'alone') own({ [what]: !t.dog?.[what] });
    if (what === 'turn') turnDog(t);
    if (what === 'sees') t.dog = { ...t.dog, sees: +v };
    if (what === 'round') t.dog = { ...t.dog, round: v === 'true' };
    if (what === 'stay') t.dog = rest;
  }
  if (!g) return;
  const [act, kind] = what.split(':') as [string, DogKind];
  if (act === 'more' && DOG_KINDS.includes(kind) && (g.who[kind] ?? 0) < MOST && headCount(g) < MOST_IN_ALL) g.who[kind] = (g.who[kind] ?? 0) + 1;
  if (act === 'less' && g.who[kind] && !--g.who[kind]!) delete g.who[kind];
  if (act === 'near') g.size = +v;
  if (act === 'comes') {
    g.start = v as Group['start'];
    if (v === 'walk') delete g.after;
    else return { what: 'after' };
  }
}

/** Why a click here can't answer the Enemies tool's question, or undefined if it can. */
export function wrongSpot(l: Level, t: Thing, aim: Aim, at: Cell, on?: Thing): string | undefined {
  if (aim.what === 'after') return on === t ? 'It can\'t come after itself' : canLead(on, t) ? undefined : 'Not a puzzle, a scene or a group';
  const tile = tileAt(l.grid, at.x, at.y), there = thingAt(l, at.x, at.y);
  if (l.room && !hasFloor(l.grid, at.x, at.y)) return 'They can\'t stand here';
  if (!tile || isHole(tile) || tile.water && there?.kind !== 'crossing' || there?.kind === 'cabin') return 'They can\'t stand here';
  if (l.things.some((o) => isSolid(o.kind) && footprint(o).some(([x, y]) => x === at.x && y === at.y))) return 'Something is in the way';
  if (there && (isLight(there.kind) || there.kind === 'wall' || there.kind === 'chest' || (isPlant(there.kind) && isTree(there.kind)))) return 'Something is in the way';
  if (aim.what !== 'walk') return;
  if (t.dog?.walk?.some(([x, y]) => x === at.x && y === at.y)) return; // takes it away
  if ((t.dog?.walk?.length ?? 0) >= STOPS) return `${STOPS} stops at most`;
  return walks(ground(l, true), t, [at]) ? undefined : 'It can\'t walk there';
}

/** The click on the level that answers. True when that settles it; the stops of a patrol are clicked one after another. */
export function answerEnemy(l: Level, t: Thing, aim: Aim, at: Cell, on?: Thing): boolean {
  if (wrongSpot(l, t, aim, at, on)) return false;
  if (aim.what === 'walk') {
    const had = t.dog?.walk ?? [], left = had.filter(([x, y]) => x !== at.x || y !== at.y);
    if (at.x !== t.x || at.y !== t.y) t.dog = { ...t.dog, walk: left.length < had.length ? left : [...had, [at.x, at.y]] };
    return false;
  }
  if (t.group && aim.what === 'after') t.group.after = idOf(l.things, on!);
  if (t.group && aim.what === 'from') t.group.from = { x: at.x, y: at.y };
  return true;
}

/** What a thing still needs before it does something, or undefined. */
export function needs(l: Level, t: Thing, anywhere = seek(l)): string | undefined {
  if (t.dog?.walk) return walks(ground(l, true), t, stops(t)) ? undefined : 'It can\'t walk to all of its stops.';
  const g = t.group;
  if (!g) return unfinished(l.things, t, anywhere) ?? secretNeeds(l.things, t, anywhere);
  if (!headCount(g)) return 'Nobody is in it yet.';
  if (g.start === 'after' && g.after === undefined) return 'Choose what it comes after.';
  if (waitsForItself(l.things, t)) return 'It waits for something that waits for it, so it never comes.';
  if (!g.from) return 'Choose where they come from.';
  if (tileAt(l.grid, g.from.x, g.from.y)!.water && thingAt(l, g.from.x, g.from.y)?.kind !== 'crossing') return 'They would come in on water. Choose another spot.';
  if (isHole(tileAt(l.grid, g.from.x, g.from.y))) return 'There is no ground where they come in. Choose another spot.';
  if (g.start === 'walk' && !walks(ground(l, false), g.from, [t])) return 'They can\'t walk from where they come in to this spot.';
}

/** Turns it to the next of the eight ways it can be drawn, with the clock. */
export const turnDog = (t: Thing) => { t.dog = { cone: 360, ...t.dog, look: degrees((Math.floor((t.dog?.look ?? 0) / 45) + 1) * 45) }; };
/** The other dogs that come along when this one barks. */
export const called = (things: readonly Thing[], t: Thing) => things.filter((o) => o !== t && isDogKind(o.kind) && Math.hypot(o.x - t.x, o.y - t.y) <= BARK).length;

export const sight = (t: Thing) => t.dog?.sees ?? USUAL_SIGHT;
