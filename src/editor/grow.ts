// The Plants tool's rules: what grows where, from a few settings and a number to roll the dice with. The same settings
// always give the same plants. No screen, so every rule has a test (grow.test.ts).

import { passable, tileAt, type IsoGrid } from '../world/iso';
import { footprint, isPlant, type Level, type Thing } from '../world/levelFile';
import { isLight } from '../world/lighting';
import { PLANT_COLOURS, readPlant, SIZES, writePlant, type PlantColour } from '../world/plants';
import { isSecret } from '../world/secrets';
import { isSound } from '../world/levelSound';
import { isPuzzle } from '../world/story';
import { tileTop } from '../world/tileLook';
import { isTree, offTheMiddle, understory, valleyArt } from '../world/valleyNature';
import { solidOn, squeeze, standsInTheWay } from '../world/way';
import type { Cell } from './edit';

/** `autumn`: gold and red mixed, and evergreens stay green. */
export const GROWN_COLOURS = [...PLANT_COLOURS, 'autumn'] as const;
/** What the brush plants. Each look has its own picture of them. */
export type MixKind = (typeof valleyArt)[number];
export type GrownColour = (typeof GROWN_COLOURS)[number];
export interface Growth {
  mix: Record<MixKind, number>; // how much of each, against the others, 0 to 100
  tall: number; // per cent of the ground with tall grass
  amount: number; // per cent of the tiles with a plant
  groups: number; // 0 spread evenly, 100 in clumps with clearings between
  size: number; // per cent of the usual
  vary: number; // how much sizes differ, 0 to 100
  loose: number; // how far off the middle of their tiles plants stand, 0 to 100
  clear: number; // tiles from a path that stay free of trees
  way: boolean; // trees never close a way
  colour: GrownColour;
  seed: number;
}

const mix = (spruce: number, birch: number, fern: number, heather: number, granite: number) => ({ spruce, birch, fern, heather, granite });
const usual = { size: 100, vary: 40, loose: 100, clear: 1, way: true, colour: 'natural' as GrownColour };
export const MIXES = {
  forest: { ...usual, mix: mix(65, 15, 30, 5, 5), amount: 45, groups: 30, tall: 10 },
  grove: { ...usual, mix: mix(0, 65, 25, 15, 0), amount: 35, groups: 40, tall: 25, colour: 'fresh' },
  autumn: { ...usual, mix: mix(12, 55, 20, 20, 5), amount: 38, groups: 35, tall: 25, colour: 'autumn' },
  bushes: { ...usual, mix: mix(0, 0, 60, 35, 8), amount: 45, groups: 50, tall: 15 },
  meadow: { ...usual, mix: mix(0, 0, 12, 60, 3), amount: 14, groups: 60, tall: 65 },
  rocks: { ...usual, mix: mix(0, 0, 18, 12, 70), amount: 30, groups: 60, tall: 8 },
} satisfies Record<string, Omit<Growth, 'seed'>>;
export type MixName = keyof typeof MIXES;
export const startGrowth = (name: MixName, seed = 1): Growth => ({ ...structuredClone(MIXES[name]), seed });

/** A number from 0 up to 1 that is always the same for a tile, a seed and a purpose. */
function dice(x: number, y: number, seed: number, what: number) {
  let h = Math.imul(x + 11, 73856093) ^ Math.imul(y + 17, 19349663) ^ Math.imul(seed + 3, 83492791) ^ Math.imul(what + 1, 2654435761 | 0);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** The same, flowing from tile to tile over `wide` tiles. */
function drift(x: number, y: number, wide: number, seed: number, what: number) {
  const a = Math.floor(x / wide), b = Math.floor(y / wide), u = x / wide - a, v = y / wide - b, ease = (t: number) => t * t * (3 - 2 * t);
  const side = (j: number) => dice(a, j, seed, what) + (dice(a + 1, j, seed, what) - dice(a, j, seed, what)) * ease(u);
  return side(b) + (side(b + 1) - side(b)) * ease(v);
}
/** How likely a clump is here against the average, 0 to about 2. */
const clump = (x: number, y: number, g: Growth, what: number) => {
  const t = Math.max(0, Math.min(1, (drift(x, y, 5.5, g.seed, what) - 0.4) / 0.2));
  return 1 + (2 * t * t * (3 - 2 * t) - 1) * (g.groups / 100);
};

/** What nobody walks through. Hidden paths, gates and cracked walls are ways. */
const solid = (t: Thing) => t.kind === 'cabin' || t.kind === 'chest' || isLight(t.kind) || isPuzzle(t.kind) || (isPlant(t.kind) && isTree(t.kind));

const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
/** Can everyone who could walk over this tile still walk round it, close by, once it is closed? */
export function leavesAWay(g: IsoGrid, closed: ReadonlySet<number>, x: number, y: number): boolean {
  const spot = RING.map(([dx, dy]) => [x + dx, y + dy]), open = spot.map(([a, b]) => !!tileAt(g, a, b) && !closed.has(b * g.w + a));
  const joined = spot.map(([a, b], i) => { const n = (i + 1) % 8; return open[i] && open[n] && passable(g, a, b, spot[n][0], spot[n][1]); });
  const doors = [0, 2, 4, 6].filter((i) => open[i] && passable(g, x, y, spot[i][0], spot[i][1]));
  if (doors.length < 2) return true;
  const seen = new Set([doors[0]]);
  for (const i of seen) { if (joined[i]) seen.add((i + 1) % 8); if (joined[(i + 7) % 8]) seen.add((i + 7) % 8); }
  return doors.every((i) => seen.has(i));
}

/** The tiles a level's things stand on. Sounds take no room. */
const taken = (l: Level) => new Set(l.things.filter((t) => !isSound(t.kind)).flatMap((t) => footprint(t).map(([x, y]) => y * l.grid.w + x)));

/** Grows plants on these cells, round what stands there already. Returns what it added. */
export function grow(l: Level, cells: readonly Cell[], g: Growth): { things: Thing[]; tall: number[] } {
  const { grid } = l, at = (x: number, y: number) => y * grid.w + x, full = taken(l), things: Thing[] = [], tall: number[] = [];
  const closed = new Set([...l.things.filter(solid).flatMap((t) => footprint(t).map(([x, y]) => at(x, y))), ...solidOn(l.things, grid.w, grid.h)]);
  const indoors = new Set(l.things.filter((t) => t.kind === 'cabin').flatMap((t) => footprint(t).map(([x, y]) => at(x, y))));
  const kinds = valleyArt.filter((k) => g.mix[k] > 0);
  const dirt = (x: number, y: number) => { const top = tileAt(grid, x, y) && tileTop(grid, x, y); return top?.sheet === 'valley' ? top.frame & 15 : 0; };
  const crossing = (x: number, y: number) => { const t = tileAt(grid, x, y); return !!t?.ramp || t?.ground === 'bridge'; };
  const byPath = (x: number, y: number, r: number) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (tileAt(grid, x + i, y + j) && dirt(x + i, y + j)) return true; return false; };
  const byCrossing = (x: number, y: number) => RING.some(([i, j]) => !(i && j) && crossing(x + i, y + j));
  // In the order of the dice, so trees that must leave a way open don't line up from one side.
  for (const { x, y } of [...cells].sort((a, b) => dice(a.x, a.y, g.seed, 0) - dice(b.x, b.y, g.seed, 0))) {
    const t = tileAt(grid, x, y), k = at(x, y);
    if (!t || t.ground !== 'grass' || t.ramp || t.water || dirt(x, y) === 15) continue;
    if (!t.tall && !indoors.has(k) && dice(x, y, g.seed, 1) < (g.tall / 100) * clump(x, y, g, 20)) (t.tall = true), tall.push(k);
    if (full.has(k) || !kinds.length || dirt(x, y) || byCrossing(x, y) || dice(x, y, g.seed, 2) >= (g.amount / 100) * clump(x, y, g, 21)) continue;
    // In groups, each kind has places it likes better.
    const shares = kinds.map((kind, i) => g.mix[kind] * (1 + (4 * drift(x, y, 5, g.seed, 30 + i) ** 2 - 1) * (g.groups / 100) * 0.8));
    let n = 0;
    for (let pick = dice(x, y, g.seed, 3) * shares.reduce((a, b) => a + b); n < kinds.length - 1 && pick >= shares[n]; n++) pick -= shares[n];
    const kind = kinds[n];
    if (isTree(kind)) {
      if (g.clear && byPath(x, y, g.clear)) continue;
      if (g.way && !leavesAWay(grid, closed, x, y)) continue;
      closed.add(k);
    }
    const size = Math.max(SIZES[0], Math.min(SIZES[1], Math.round((g.size * (1 + (dice(x, y, g.seed, 4) - 0.5) * (g.vary / 100) * 1.2)) / 5) * 5));
    const plant = writePlant({ size, colour: colourOf(kind, g, dice(x, y, g.seed, 5)), ...offTheMiddle(grid, kind, x, y, dice(x, y, g.seed, 7), dice(x, y, g.seed, 8), g.loose / 100) });
    things.push({ kind, x, y, ...(dice(x, y, g.seed, 6) < 0.5 ? { flip: true } : {}), ...(plant ? { plant } : {}) });
    full.add(k);
  }
  l.things.push(...things);
  return { things, tall };
}
const colourOf = (kind: MixKind, { colour }: Growth, d: number): PlantColour =>
  kind === 'granite' ? 'natural' : colour !== 'autumn' ? colour : kind === 'spruce' ? (d < 0.12 ? 'gold' : 'natural') : d < 0.45 ? 'gold' : d < 0.75 ? 'red' : 'natural';

/** The area planted last. It can be grown again with other settings, until something else is done. */
export class Planting {
  readonly cells = new Map<number, Cell>();
  private made = new Set<Thing>();
  private tall: number[] = [];
  constructor(readonly level: Level) {}

  add(cells: readonly Cell[], g: Growth) {
    const fresh = cells.filter((c) => !this.cells.has(c.y * this.level.grid.w + c.x));
    for (const c of fresh) this.cells.set(c.y * this.level.grid.w + c.x, c);
    this.grow(fresh, g);
  }
  again(g: Growth) {
    const { level, made } = this;
    level.things = level.things.filter((t) => !made.has(t));
    for (const k of this.tall) delete level.grid.tiles[k].tall;
    made.clear();
    this.tall = [];
    this.grow([...this.cells.values()], g);
  }
  private grow(cells: readonly Cell[], g: Growth) {
    const { things, tall } = grow(this.level, cells, g);
    for (const t of things) this.made.add(t);
    this.tall.push(...tall);
  }
}

/** Takes away the plants and the tall grass on these cells. */
export function clearPlants(l: Level, cells: readonly Cell[]) {
  const here = new Set(cells.map((c) => c.y * l.grid.w + c.x));
  l.things = l.things.filter((t) => !isPlant(t.kind) || !here.has(t.y * l.grid.w + t.x));
  for (const k of here) delete l.grid.tiles[k].tall;
}

/** Moves every plant in the level off the middle of its tile, or back to it with `much` 0. No way gets closed. Those that share a tile stay where they were put. */
export function loosen(l: Level, much: number, seed: number) {
  const { w } = l.grid, at = (t: Thing) => t.y * w + t.x, solid = l.things.filter(standsInTheWay), crowd = new Map<number, number>();
  for (const t of l.things) if (isPlant(t.kind) || standsInTheWay(t)) crowd.set(at(t), (crowd.get(at(t)) ?? 0) + 1);
  const set = (t: Thing, to: { x: number; y: number }) => { const plant = writePlant({ ...readPlant(t.plant), ...to }); if (plant) t.plant = plant; else delete t.plant; };
  const plants = l.things.filter((t) => isPlant(t.kind) && crowd.get(at(t)) === 1);
  for (const t of plants) set(t, { x: 0, y: 0 }); // from the middle there is always room to squeeze past
  for (const t of plants) {
    if (!isPlant(t.kind)) continue;
    const to = offTheMiddle(l.grid, t.kind, t.x, t.y, dice(t.x, t.y, seed, 7), dice(t.x, t.y, seed, 8), much / 100);
    set(t, to);
    if (!isTree(t.kind)) continue;
    // A tree that would close the gap to one at its corner leans the other way, or stays where it is.
    const tight = () => solid.some((o) => Math.abs(o.x - t.x) === 1 && Math.abs(o.y - t.y) === 1 && !squeeze(t, o));
    if (tight()) set(t, { x: -to.x, y: -to.y });
    if (tight()) set(t, { x: 0, y: 0 });
  }
}

/** The wild plants of a level, where the game shows them. */
export function wildPlants(l: Level) {
  const placed = new Set(l.things.flatMap((t) => (t.kind === 'cabin' || isPlant(t.kind) || isSecret(t.kind) ? footprint(t) : []).map(([x, y]) => y * l.grid.w + x)));
  return l.scatter ? understory(l.grid, l.wild, l.look === 'twilight').filter((p) => !placed.has(p.ty * l.grid.w + p.tx)) : [];
}
/** Turns the wild plants into plants like those placed by hand. Where something else stands on the same tile, only that stays. */
export function keepWild(l: Level) {
  const full = taken(l);
  l.things.push(...wildPlants(l).filter((p) => !full.has(p.ty * l.grid.w + p.tx)).map((p): Thing => ({ kind: p.kind, x: p.tx, y: p.ty, ...(p.flip ? { flip: true } : {}), ...(writePlant(p.look) ? { plant: writePlant(p.look) } : {}) })));
  l.scatter = false;
}
