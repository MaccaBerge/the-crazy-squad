// What the eraser takes: which kinds, how much of them, and the ground itself. Then what is under the brush. Pure functions on
// the level, so every rule is tested without a screen (eraser.test.ts). What goes with an area that is marked: areas.ts.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { isHole, tileAt } from '../world/iso';
import { footprint, isPlant, isWide, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { spotOf } from '../world/offGrid';
import { isAir } from '../world/painterly/air';
import { headOf, isFlora } from '../world/painterly/pack';
import { hasFloor } from '../world/rooms';
import { isTree } from '../world/valleyNature';
import type { Brush } from './brushSize';
import { canErase, clearBuilt, clearGround, climbOf, CLIMBS, flightOf, paintFloor, type Cell, type Climb, type Placeable } from './edit';
import { without } from './nearby';
import { CATALOGUE, type Category } from './tools';

export interface Eraser extends Brush {
  /** Brush takes at once. The others mark an area first (areas.ts). */
  how: 'brush' | 'box' | 'shape' | 'patch';
  size: number; // tiles across; 0: only what the pointer is on
  round: boolean; // or square
  only: boolean; // only `kinds` go, or all but those
  kinds: Set<Placeable>;
  ground: boolean; // the ground goes too, with all that stands on it
  part: number; // how much of it goes, %
  loose: number; // tiles between the things of a patch; more than LOOSEST: all of that sort
  alike: boolean; // a patch is of one sort, such as trees, and not of one kind
  outside: boolean; // what is outside the marked area goes
}
/** The exit and checkpoints stay until they are ticked themselves. */
export const GOALS: ReadonlySet<Placeable> = new Set<Placeable>(['exit', 'checkpoint']);
export const LOOSEST = 8;
export const startEraser = (): Eraser => ({ how: 'brush', size: 0, round: true, only: false, kinds: new Set(GOALS), ground: false, part: 100, loose: 4, alike: true, outside: false });

/** What a thing counts as: one that has several looks is one kind. */
export const kindOf = (t: Pick<Thing, 'kind'>): Placeable => (isFlora(t.kind) ? headOf(t.kind) : t.kind) as Placeable;
export const wants = (e: Pick<Eraser, 'only' | 'kinds'>, kind: Placeable) => e.kinds.has(kind) === e.only;
/** Light and sounds stand on nothing, so the ground doesn't take them along. */
export const floating = (k: Placeable) => isAir(k as Thing['kind']) || isSound(k as Thing['kind']);
/** Goes with the ground, whatever is ticked. */
export const rides = (k: Placeable) => !floating(k) && !GOALS.has(k);
/** A number from 0 to 99 that a thing keeps while it stands there, so that thinning out leaves the same ones each time. */
export function diceOf(t: Pick<Thing, 'kind' | 'x' | 'y' | 'dx' | 'dy'>) {
  let h = Math.imul(t.x + 1, 374761393) ^ Math.imul(t.y + 1, 668265263) ^ Math.imul((t.dx ?? 0) * 64 + (t.dy ?? 0) + t.kind.length * 8192, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}
/** Whether this one goes when the eraser is on it, or the ground under it when that goes. */
export const takes = (e: Eraser, t: Thing) => { if (!canErase(t)) return false; const k = kindOf(t); return e.ground && rides(k) ? true : wants(e, k) && (e.part >= 100 || GOALS.has(k) || diceOf(t) < e.part); };
/** Stairs or a bridge on a tile. */
export function builtOn(l: Level, x: number, y: number): Climb | 'bridge' | undefined {
  const t = tileAt(l.grid, x, y);
  return t?.ramp ? climbOf(t) : t?.ground === 'bridge' ? 'bridge' : undefined;
}

export const takesBuilt = (e: Eraser) => [...CLIMBS, 'bridge' as const].some((k) => wants(e, k));

/** A brush at a spot, in world px: how far it reaches each way, and what is in it. A square covers whole tiles, as many as its size says. */
export function reachOf(e: Pick<Eraser, 'size' | 'round'>, s: Vec) {
  const n = Math.max(1, e.size), r = (n / 2) * TILE;
  if (e.round) return { left: s.x - r, top: s.y - r, right: s.x + r, bottom: s.y + r, has: (p: Vec) => (p.x - s.x) ** 2 + (p.y - s.y) ** 2 <= r * r };
  const left = Math.round(s.x / TILE - n / 2) * TILE, top = Math.round(s.y / TILE - n / 2) * TILE, right = left + n * TILE, bottom = top + n * TILE;
  return { left, top, right, bottom, has: (p: Vec) => p.x >= left && p.x < right && p.y >= top && p.y < bottom };
}
/** The way round its edge, in world px. */
export function edgeOf(e: Pick<Eraser, 'size' | 'round'>, s: Vec): Vec[] {
  const { left, top, right, bottom } = reachOf(e, s), n = Math.max(24, e.size);
  if (e.round) return Array.from({ length: 4 * n }, (_, i) => { const a = (i / (2 * n)) * Math.PI, r = (right - left) / 2; return { x: s.x + r * Math.cos(a), y: s.y + r * Math.sin(a) }; });
  const [l, t, w, h] = [left + 0.5, top + 0.5, right - left - 1, bottom - top - 1]; // just inside, so it lies on its own tiles where the land steps
  return [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]].flatMap(([x, y, dx, dy]) => Array.from({ length: n }, (_, i) => ({ x: l + (x + (dx * i) / n) * w, y: t + (y + (dy * i) / n) * h })));
}

export interface Taken { things: Thing[]; built: Cell[]; ground: Cell[] }
/** What goes with the brush at these spots, in world px. `among`: the things that can be near them. */
export function takenBy(l: Level, e: Eraser, spots: readonly Vec[], among: readonly Thing[] = l.things): Taken {
  const { grid: g } = l, reaches = spots.map((s) => reachOf(e, s)), out: Taken = { things: [], built: [], ground: [] };
  const near = (p: Vec) => reaches.some((r) => r.has(p));
  const cells = new Map<number, Cell>();
  if (e.ground || takesBuilt(e)) for (const [i, s] of spots.entries()) {
    const r = reaches[i];
    const add = (x: number, y: number) => { if (tileAt(g, x, y)) cells.set(y * g.w + x, { x, y }); };
    if (e.round) add(Math.floor(s.x / TILE), Math.floor(s.y / TILE)); // the tile under the pointer, however small the brush is
    for (let y = Math.floor(r.top / TILE); y <= r.bottom / TILE; y++) for (let x = Math.floor(r.left / TILE); x <= r.right / TILE; x++)
      if (r.has({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE })) add(x, y);
  }
  // The squad's start, the doormat and an exit that is to stay keep the ground they are on.
  if (e.ground) for (const t of among) if (!takes(e, t) && !floating(kindOf(t))) cells.delete(t.y * g.w + t.x);
  for (const t of among) {
    if (!takes(e, t)) continue;
    // With the ground go all that stand on it. Otherwise a building goes when the brush is on any part of it, the rest by where it stands.
    const tiles = () => footprint(t), on = e.ground && !floating(kindOf(t)) ? tiles().some(([x, y]) => cells.has(y * g.w + x)) : near(spotOf(t)) || ((t.kind === 'cabin' || isWide(t.kind)) && tiles().some(([x, y]) => near({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE })));
    if (on) out.things.push(t);
  }
  if (e.ground) out.ground = [...cells.values()].filter((c) => isThere(l, c));
  else for (const c of cells.values()) { const b = builtOn(l, c.x, c.y); if (b && wants(e, b)) out.built.push(c); }
  out.built = whole(l, out.built);
  return out;
}
/** Every tile of the stairs and slopes that these are parts of. */
export const whole = ({ grid: g }: Level, built: readonly Cell[]): Cell[] => { const all = new Map(built.map((c) => [c.y * g.w + c.x, c])); for (const c of built) if (tileAt(g, c.x, c.y)?.ramp) for (const f of flightOf(g, c.x, c.y)) all.set(f.y * g.w + f.x, f); return [...all.values()]; };
/** There is ground here that can be taken away. */
export const isThere = (l: Level, c: Cell) => (l.room ? hasFloor(l.grid, c.x, c.y) : !isHole(tileAt(l.grid, c.x, c.y)));
/** Takes it out of the level. False when there was nothing. */
export function takeOut(l: Level, taken: Taken): boolean {
  const { things, built, ground } = taken;
  if (things.length) l.things = without(l.things, new Set(things));
  if (built.length) taken.built = whole(l, built);
  for (const c of taken.built) clearBuilt(l, c.x, c.y);
  if (ground.length) { if (l.room) paintFloor(l, ground, false); else clearGround(l, ground); }
  return things.length + built.length + ground.length > 0;
}

/** The older looks have all their plants in one category. */
const DEAD: readonly string[] = ['granite', 'boulder', 'stones', 'stump', 'log', 'snag'];
const sortOf = (k: Placeable): Category => { const { category } = CATALOGUE[k]; return category !== 'Plants' ? category : DEAD.includes(k) ? 'Rocks' : isPlant(k) && isTree(k) ? 'Trees' : 'Bushes'; };
const GROUPS: [string, Category[]][] = [
  ['Trees', ['Trees']], ['Bushes', ['Bushes']], ['Rocks and wood', ['Rocks']], ['Small plants', ['Small']], ['Built', ['Build']], ['Props', ['Props']], ['Buildings', ['Buildings']],
  ['Furniture', ['Furniture']], ['Enemies', ['Enemies']], ['Goals and secrets', ['Squad', 'Secrets']], ['Story', ['Story']], ['Light and air', ['Air']], ['Sounds', ['Sound']],
];
export interface KindGroup { name: string; kinds: { kind: Placeable; count: number }[] }
/** Which group a kind is in. */
export const groupOf = (k: Placeable) => { const home = sortOf(k); return GROUPS.find(([, homes]) => homes.includes(home))?.[0] ?? ''; };
/** Kinds with how many there are of each, in their groups, the most first. */
export const grouped = (count: ReadonlyMap<Placeable, number>): KindGroup[] => GROUPS.flatMap(([name]) => {
  const kinds = [...count].filter(([k]) => groupOf(k) === name).map(([kind, n]) => ({ kind, count: n })).sort((a, b) => b.count - a.count || CATALOGUE[a.kind].name.localeCompare(CATALOGUE[b.kind].name));
  return kinds.length ? [{ name, kinds }] : [];
});
/** Ticks these kinds, or lets go of them when all of them go already. */
export function choose(e: Eraser, kinds: readonly Placeable[]) {
  const on = !kinds.every((k) => wants(e, k));
  for (const k of kinds) if (on === e.only) e.kinds.add(k); else e.kinds.delete(k);
}
/** Nothing is ticked, or everything but the exit and the checkpoints. */
export function chooseAll(e: Eraser, on: boolean) { (e.only = !on), (e.kinds = new Set(on ? GOALS : [])); if (!on) e.ground = false; }
