// The enemies in a level from the editor: how far a dog sees and where it walks (`dog` on a dog), and groups that arrive
// later (`group` on a marker). This file reads, writes and checks those, and runs the groups. No Phaser.
// Design: docs/level-editor-blueprint.md, "Enemies".

import { DOG_KINDS, isDogKind, type DogKind } from '../dogs/kinds';
import type { Senses } from '../ai/senses';
import type { Vec } from '../movement';
import { TILE } from './constants';
import { passable, tileAt, type IsoGrid } from './iso';
import type { Thing } from './levelFile';
import { nearSize } from './story';

export type Cell = { x: number; y: number };
export const isEnemy = (k: string) => k === 'group' || isDogKind(k);

/** What is not as usual about a dog. */
export interface DogPlan {
  sees?: number; // tiles
  walk?: [number, number][]; // the stops of its patrol, after the tile it stands on
  round?: boolean; // from the last stop straight on to the first, instead of back the way it came
  cone?: number; // degrees it sees, up to all round it. Without it, it is a dog from before format 28: it sees all round, attacks at once, and has nothing of what follows
  look?: number; // degrees in the level it looks to, 0 along x: down to the right on the screen
  sweeps?: boolean; // looks from side to side
  wary?: boolean; // makes sure before it attacks
  ears?: number; // tiles: hears running and fighting this far off
  sleeps?: boolean; // until something wakes it
  alone?: boolean; // doesn't bark for the others
}

/** Dogs that aren't there until the squad walks onto the marker, or until something else has happened. */
export interface Group {
  who: Partial<Record<DogKind, number>>;
  start: 'walk' | 'after';
  size: number; // tiles across the area the squad walks into
  after?: number; // the puzzle, scene or group it comes after
  from?: Cell; // where it comes in
}

export const SEES: readonly [number, number] = [2, 18], USUAL_SIGHT = 9, STOPS = 12, MOST = 6, MOST_IN_ALL = 12;
export const CONE: readonly [number, number] = [30, 360], EARS: readonly [number, number] = [0, 10];
/** Tiles across which a dog that is after the squad brings the others along. */
export const BARK = 10;
/** Ready-made dogs. A dog is of the kind that its settings are the same as. */
export const DOG_TYPES = {
  guard: { cone: 100, sweeps: true, wary: true, ears: 4 },
  lookout: { sees: 16, cone: 50, sweeps: true, wary: true },
  sleeping: { cone: 140, wary: true, ears: 3, sleeps: true },
  patrol: { sees: 8, cone: 90, wary: true, ears: 4 },
} as const satisfies Record<string, DogPlan>;
export type DogType = keyof typeof DOG_TYPES;
/** Makes it a dog of this type. It still stands, walks and looks where it did. */
export const asType = ({ walk, round, look }: DogPlan, type: DogType): DogPlan => ({ ...DOG_TYPES[type], ...(look ? { look } : {}), ...(walk ? { walk } : {}), ...(round ? { round } : {}) });
const manner = (d: DogPlan) => [d.sees ?? USUAL_SIGHT, d.cone, !!d.sweeps, !!d.wary, d.ears ?? 0, !!d.sleeps, !!d.alone].join();
export const typeOf = (d: DogPlan = {}): DogType | undefined => (Object.keys(DOG_TYPES) as DogType[]).find((k) => manner(DOG_TYPES[k]) === manner(d));
/** Whole degrees from 0 to 359. */
export const degrees = (n: number) => ((Math.round(n) % 360) + 360) % 360;
/** How a dog in the game notices the squad, or undefined for one from before. */
export const sensesOf = (d: DogPlan): Senses | undefined => (d.cone ? { look: ((d.look ?? 0) * Math.PI) / 180, half: (d.cone * Math.PI) / 360, sweeps: !!d.sweeps, ears: (d.ears ?? 0) * TILE, sleeps: !!d.sleeps, alone: !!d.alone } : undefined);

export const newGroup = (): Group => ({ who: { 'k9-cop': 3 }, start: 'walk', size: 3 });
export const headCount = (g: Group) => DOG_KINDS.reduce((n, k) => n + (g.who[k] ?? 0), 0);

// ---------- the file ----------

const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;

/** The enemy fields of a thing, checked and in a fixed order. For reading a file and for writing one. */
export function enemyFields(t: Thing, grid: IsoGrid): Pick<Thing, 'dog' | 'group'> {
  const on = (x: unknown, y: unknown) => Number.isInteger(x) && Number.isInteger(y) && !!tileAt(grid, x as number, y as number);
  if (isDogKind(t.kind) && t.dog) {
    const { sees, walk, round, cone, look, ears } = t.dog, number = (n: unknown): n is number => Number.isFinite(n), stops = (Array.isArray(walk) ? walk : []).filter((s) => Array.isArray(s) && on(s[0], s[1])).slice(0, STOPS).map(([x, y]): [number, number] => [x, y]);
    const dog: DogPlan = {
      ...(typeof sees === 'number' && sees >= SEES[0] && sees <= SEES[1] && Math.round(sees) !== USUAL_SIGHT ? { sees: Math.round(sees) } : {}),
      ...(stops.length ? { walk: stops } : {}),
      ...(stops.length > 1 && round ? { round: true } : {}),
      ...(number(cone) ? {
        cone: Math.max(CONE[0], Math.min(CONE[1], Math.round(cone))), ...(number(look) && degrees(look) ? { look: degrees(look) } : {}),
        ...(t.dog.sweeps ? { sweeps: true } : {}), ...(t.dog.wary ? { wary: true } : {}), ...(number(ears) && ears >= 1 ? { ears: Math.min(EARS[1], Math.round(ears)) } : {}),
        ...(t.dog.sleeps ? { sleeps: true } : {}), ...(t.dog.alone ? { alone: true } : {}),
      } : {}),
    };
    return Object.keys(dog).length ? { dog } : {};
  }
  if (t.kind !== 'group') return {};
  const g = t.group ?? newGroup(), who: Group['who'] = {};
  let room = MOST_IN_ALL;
  for (const k of DOG_KINDS) {
    const n = Math.min(room, MOST, whole(g.who?.[k]) ? g.who[k]! : 0);
    if (n) (who[k] = n), (room -= n);
  }
  return { group: {
    who, start: g.start === 'after' ? 'after' : 'walk', size: nearSize(g.size, 3),
    ...(whole(g.after) ? { after: g.after } : {}), ...(g.from && on(g.from.x, g.from.y) ? { from: { x: g.from.x, y: g.from.y } } : {}),
  } };
}

// ---------- the game ----------

/** A group as the game runs it. Ids are by place, as for everything else in a run. */
export interface GroupRun {
  id: number;
  who: DogKind[];
  from: Cell;
  area?: { x: number; y: number; w: number; h: number }; // comes when the squad walks in here
  after?: number; // or after this puzzle, scene or group
  last: boolean; // waits for every enemy to be beaten, or never comes: nothing should wait for it
}

const byId = (things: Thing[], id?: number) => (id === undefined ? undefined : things.find((t) => t.id === id));

/** Whether this comes only once every enemy is beaten or the level ends, or perhaps never: nobody has to find every treat. */
function comesLast(things: Thing[], t: Thing | undefined, seen = new Set<Thing>()): boolean {
  if (!t || seen.has(t)) return true;
  seen.add(t);
  if (t.group) return !t.group.from || !headCount(t.group) || (t.group.start === 'after' && comesLast(things, byId(things, t.group.after), seen));
  if (!t.scene) return false;
  const { start, steps, puzzle, group } = t.scene;
  if (!steps.length || start === 'clear' || start === 'treats' || start === 'end') return true;
  return start === 'solved' ? puzzle === undefined : start === 'beaten' ? comesLast(things, byId(things, group), seen) : false;
}

/** A group that waits for itself, by way of others, never comes. */
export function waitsForItself(things: Thing[], t: Thing): boolean {
  const next = (o?: Thing) => (o?.group?.start === 'after' ? byId(things, o.group.after) : o?.scene?.start === 'beaten' ? byId(things, o.scene.group) : undefined);
  const seen = new Set<Thing>();
  for (let o = next(t); o && !seen.has(o); o = next(o)) { if (o === t) return true; seen.add(o); }
  return false;
}

export function groupRuns(things: Thing[], place: (t: Thing) => number): GroupRun[] {
  return things.flatMap((t) => {
    const g = t.group, after = byId(things, g?.after);
    if (!g?.from || !headCount(g) || (g.start === 'after' && !after)) return [];
    const r = (g.size - 1) / 2, who = DOG_KINDS.flatMap((k) => Array<DogKind>(g.who[k] ?? 0).fill(k));
    return [{ id: place(t), who, from: g.from, last: comesLast(things, t), ...(g.start === 'after' ? { after: place(after!) } : { area: { x: (t.x - r) * TILE, y: (t.y - r) * TILE, w: g.size * TILE, h: g.size * TILE } }) }];
  });
}

/** `n` tiles to come in on: `from` and the nearest ones that can be walked to from it. The same tile again if there are too few. */
export function room(grid: IsoGrid, from: Cell, n: number, fits: (c: Cell) => boolean): Cell[] {
  const seen = new Set([from.y * grid.w + from.x]), queue = [from], out: Cell[] = [];
  for (const c of queue) {
    if (fits(c)) out.push(c);
    if (out.length >= n) return out;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const x = c.x + dx, y = c.y + dy, k = y * grid.w + x;
      if (!seen.has(k) && passable(grid, c.x, c.y, x, y)) (seen.add(k), queue.push({ x, y }));
    }
  }
  return Array.from({ length: n }, (_, i) => out[i % out.length] ?? from);
}

const GAP = 0.35; // s between two dogs of a group coming in, so they come as a stream you can read

/** The groups of one run: which have come, which are beaten. `D` is a dog in the game. */
export class Arrivals<D extends { readonly out: boolean }> {
  readonly beaten: Set<number>;
  private live = new Map<number, { left: DogKind[]; t: number; dogs: D[]; sent: number }>();

  /** `beaten`: the groups beaten before the checkpoint. They don't come again; the others do. */
  constructor(readonly groups: readonly GroupRun[], beaten: Iterable<number> = []) { this.beaten = new Set(beaten); }

  private start(g: GroupRun) { if (!this.beaten.has(g.id) && !this.live.has(g.id)) this.live.set(g.id, { left: [...g.who], t: 0, dogs: [], sent: 0 }); }
  /** This puzzle, scene or group is done. */
  after(id: number) { for (const g of this.groups) if (g.after === id) this.start(g); }
  /** The squad stands here. */
  reach(p: Vec) { for (const g of this.groups) { const a = g.area; if (a && p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h) this.start(g); } }

  /** How far, in px, to the nearest place where a group would come in now. */
  ahead(p: Vec): number {
    return this.groups.reduce((least, g) => (!g.area || this.beaten.has(g.id) || this.live.has(g.id) ? least : Math.min(least, Math.hypot(Math.max(g.area.x - p.x, 0, p.x - g.area.x - g.area.w), Math.max(g.area.y - p.y, 0, p.y - g.area.y - g.area.h)))), Infinity);
  }

  /** Sends in who is due. Returns the groups that were beaten this step. */
  step(dt: number, send: (g: GroupRun, kind: DogKind, n: number) => D): number[] {
    const done: number[] = [];
    for (const g of this.groups) {
      const l = this.live.get(g.id);
      if (!l) continue;
      l.t -= dt;
      if (l.left.length && l.t <= 0) (l.dogs.push(send(g, l.left.shift()!, l.sent++))), (l.t = GAP);
      if (l.left.length || !l.dogs.every((d) => d.out)) continue;
      this.live.delete(g.id);
      this.beaten.add(g.id);
      done.push(g.id);
    }
    for (const id of done) this.after(id);
    return done;
  }

  /** Whether more dogs are to come before every enemy counts as beaten. */
  get waiting() { return this.groups.some((g) => !g.last && !this.beaten.has(g.id)); }
}
