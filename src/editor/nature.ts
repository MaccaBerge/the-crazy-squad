// The nature brush of the Painterly Twilight, on a level: an area to plant, what would grow there before it does, and the
// areas planted earlier, which can be grown again. What grows where is world/painterly/groves.ts. No screen.

import { finish, type Slices } from '../slices';
import { newBrush, type Brush } from './brushSize';
import { isHole, tileAt, type IsoTile } from '../world/iso';
import { isDog, footprint, walls, type Level, type Thing } from '../world/levelFile';
import { isAir } from '../world/painterly/air';
import { DEFAULT_GROVE, scatterSteps, type Around, type Grove, type GroveLook, type Sprout } from '../world/painterly/groves';
import { isFlora, isSolidFlora, type FloraId } from '../world/painterly/pack';
import { groundReached, solidOn, Walked } from '../world/way';

export interface NatureOptions {
  show: 'plant' | 'keep';
  less: boolean; // the brush takes away
  brush: Brush;
  look: GroveLook;
  cells: Set<number>; // the area that is being prepared
  past: number[][]; // that area before each stroke
  id?: number; // the planted area it is, when it was one already
  count: number; // plants in the preview
  walked?: { key: string; of: Walked }; // where the squad gets in the level without it
}
export const startNature = (): NatureOptions => ({ show: 'plant', less: false, brush: newBrush(5), look: { ...DEFAULT_GROVE }, cells: new Set(), past: [], count: 0 });
export function letGo(n: NatureOptions) { (n.cells = new Set()), (n.past = []), (n.id = undefined), (n.count = 0), (n.walked = undefined); }

/** It is an area that was planted before, just as it is. */
export function asPlanted(l: Level, n: NatureOptions): boolean {
  const g = l.groves?.find((k) => k.id === n.id);
  return !!g && g.cells.length === n.cells.size && g.cells.every((c) => n.cells.has(c)) && (Object.keys(n.look) as (keyof GroveLook)[]).every((k) => n.look[k] === g[k]);
}

interface Box { x0: number; y0: number; x1: number; y1: number } // without the last
const REACH = 40; // tiles: what stands further away has nothing to say about what grows here
const boxOf = (cells: Iterable<number>, w: number, h: number): Box => { const b = { x0: w, y0: h, x1: 0, y1: 0 }; for (const c of cells) { const x = c % w, y = (c - x) / w; (b.x0 = Math.min(b.x0, x)), (b.y0 = Math.min(b.y0, y)), (b.x1 = Math.max(b.x1, x + 1)), (b.y1 = Math.max(b.y1, y + 1)); } return b; };
const wider = ({ x0, y0, x1, y1 }: Box, n: number, w: number, h: number): Box => ({ x0: Math.max(0, x0 - n), y0: Math.max(0, y0 - n), x1: Math.min(w, x1 + n), y1: Math.min(h, y1 + n) });
const tilesOf = (l: Level, b: Box | undefined, visit: (t: IsoTile, i: number, x: number, y: number) => void) => { const { w, h, tiles } = l.grid, { x0, y0, x1, y1 } = b ?? { x0: 0, y0: 0, x1: w, y1: h }; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) visit(tiles[y * w + x], y * w + x, x, y); };

const near = (l: Level, x: number, y: number, r: number, to: Set<number>) => { for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (tileAt(l.grid, i, j)) to.add(j * l.grid.w + i); };
/** Ground that always stays clear and in sight: where the squad starts, leaves, climbs, crosses and fights. */
export function guardsOf(l: Level, box?: Box): Set<number> {
  const out = new Set<number>(), { grid: g } = l;
  tilesOf(l, box, (t, i, x, y) => {
    const add = (dx: number, dy: number) => { if (tileAt(g, x + dx, y + dy)) out.add((y + dy) * g.w + x + dx); };
    if (t.keep) out.add(i);
    if (t.ramp) for (const [dx, dy] of t.ramp === 'N' || t.ramp === 'S' ? [[0, 0], [0, -1], [0, 1]] : [[0, 0], [-1, 0], [1, 0]]) add(dx, dy);
    if (t.ground === 'bridge') for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) add(dx, dy);
  });
  for (const t of l.things) {
    if (isFlora(t.kind) || isAir(t.kind)) continue;
    if (t.kind === 'start' || t.kind === 'exit' || t.kind === 'checkpoint' || t.kind === 'gate' || t.kind === 'chest' || t.kind === 'hack' || t.kind === 'repair' || t.kind === 'freeze') near(l, t.x, t.y, 1, out);
    if (isDog(t.kind)) near(l, t.x, t.y, 1, out), t.dog?.walk?.forEach(([x, y]) => near(l, x, y, 0, out));
    if (t.group) near(l, t.x, t.y, Math.max(1, (t.group.size - 1) >> 1), out), t.group.from && near(l, t.group.from.x, t.group.from.y, 1, out);
  }
  return out;
}

type Plant = Thing & { kind: FloraId };
const isGrown = (t: Thing, id?: number) => id !== undefined && t.made === id && !t.locked;
/** What an area has to grow round. `id`: an area that grows again, so its own plants are not in the way. */
export function aroundOf(l: Level, id?: number, box?: Box): Around {
  const { grid: g } = l, taken = new Set<number>(), standing: Plant[] = [];
  tilesOf(l, box, (t, i) => { if (t.water || t.ramp || t.ground === 'bridge' || isHole(t)) taken.add(i); });
  for (const t of l.things) if (box && (t.x < box.x0 || t.y < box.y0 || t.x >= box.x1 || t.y >= box.y1)) continue; else if (isFlora(t.kind)) { if (!isGrown(t, id)) standing.push(t as Plant); } else if (!isAir(t.kind)) for (const [x, y] of footprint(t)) taken.add(y * g.w + x);
  return { standing, taken, guarded: guardsOf(l, box) };
}

/** Something that opens a way when the squad gets to it. */
const opensWays = (t: Thing) => !!t.opens?.length || !!t.scene?.steps.some((s) => s.do === 'open');
/** Takes away the new trees and boulders that would close a way the squad has now. `keep`: where to keep what is worked out about the level. */
function* keepWays(l: Level, id: number | undefined, sprouts: Sprout[], box: Box, keep?: { n: NatureOptions; key: string }): Slices<Sprout[]> {
  const start = l.things.find((t) => t.kind === 'start');
  if (!start || !sprouts.some((s) => isSolidFlora(s.kind))) return sprouts;
  const { w, h } = l.grid, kept = () => l.things.filter((t) => !isGrown(t, id));
  /** What these close: the tiles, and those that stay open. */
  let closed: (solids: Sprout[]) => { cut: (k: number) => boolean; open: (k: number) => boolean } | undefined;
  if (l.things.some(opensWays)) {
    const all = kept(), grid = walls(l), reached = (more: Thing[]) => groundReached(all, more, grid, start), before = reached([]);
    closed = (solids) => { const after = reached(solids), on = solidOn(solids, w, h), cut = (k: number) => before.has(k) && !after.has(k) && !on.has(k); return before.all.some(cut) ? { cut, open: (k) => after.has(k) } : undefined; };
  } else {
    const key = keep && `${keep.key},${id}`, had = keep?.n.walked, walked = had && had.key === key ? had.of : yield* Walked.steps(kept(), walls(l), start);
    if (keep) keep.n.walked = { key: key!, of: walked };
    walked.about(box.x0, box.y0, box.x1, box.y1), (closed = (solids) => walked.closed(solids));
  }
  let now = sprouts;
  for (let i = 0; i < 40; i++) {
    yield;
    const solids = now.filter((s) => isSolidFlora(s.kind)), lost = closed(solids);
    if (!lost) return now;
    // The one that touches both sides of the gap goes; without one, any that touches what was cut off.
    const touch = (s: Sprout, is: (k: number) => boolean) => solidTilesNear(s, w, h).some(is);
    const wall = solids.find((s) => touch(s, lost.cut) && touch(s, lost.open)) ?? solids.find((s) => touch(s, lost.cut));
    if (!wall) return now;
    // After a while several go at once, far from each other: a large area can have many such gaps.
    const go = new Set([wall]);
    if (i > 7) for (const s of solids) if (touch(s, lost.cut) && [...go].every((g) => Math.max(Math.abs(g.x - s.x), Math.abs(g.y - s.y)) > 12)) go.add(s);
    now = now.filter((s) => !go.has(s));
  }
  return now.filter((s) => !isSolidFlora(s.kind));
}
const solidTilesNear = (s: Sprout, w: number, h: number) => [...solidOn([s], w, h)].flatMap((k) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => k + dy * w + dx)));

/** What would grow in the area with these settings. */
export const growth = (l: Level, look: GroveLook, cells: Iterable<number>, id?: number, keep?: { n: NatureOptions; key: string }): Sprout[] => finish(growthSteps(l, look, cells, id, keep));
/** `clear`: more ground that stays clear and in sight. What grows may close ways then, as the forest beside a trail does. */
function* growthSteps(l: Level, look: GroveLook, cells: Iterable<number>, id?: number, keep?: { n: NatureOptions; key: string }, clear?: ReadonlySet<number>): Slices<Sprout[]> {
  const { w, h } = l.grid, on = [...cells], box = boxOf(on, w, h);
  if (!on.length) return [];
  const around = aroundOf(l, id, wider(box, REACH, w, h));
  yield;
  if (clear) return yield* scatterSteps(l.grid, look, on, { ...around, guarded: new Set([...around.guarded, ...clear]) });
  return yield* keepWays(l, id, yield* scatterSteps(l.grid, look, on, around), box, keep);
}

const thingOf = ({ kind, x, y, dx, dy, flip }: Sprout, id?: number): Thing => ({ kind, x, y, ...(flip ? { flip } : {}), ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(id === undefined ? {} : { made: id }) });
/** The level as it would be. The level itself is left alone. `key`: another one for every version of it. */
export function* naturedSteps(l: Level, n: NatureOptions, key?: string): Slices<Level> {
  const { id } = n, sprouts = yield* growthSteps(l, { ...n.look }, n.cells, id, key === undefined ? undefined : { n, key });
  n.count = sprouts.length;
  return { ...l, things: [...l.things.filter((t) => !isGrown(t, id)), ...sprouts.map((s) => thingOf(s, id))] };
}

/** Plants an area, or grows one again. Returns its number. */
export const plantGrove = (l: Level, look: GroveLook, cells: Iterable<number>, was?: number): number => finish(plantSteps(l, look, cells, was));
export function* plantSteps(l: Level, look: GroveLook, cells: Iterable<number>, was?: number, clear?: ReadonlySet<number>): Slices<number> {
  const id = was ?? l.things.reduce((n, t) => Math.max(n, t.made ?? 0), [...(l.groves ?? []), ...(l.trails ?? [])].reduce((n, g) => Math.max(n, g.id), 0)) + 1, on = [...cells].sort((a, b) => a - b), sprouts = yield* growthSteps(l, look, on, was, undefined, clear);
  l.things = [...l.things.filter((t) => !isGrown(t, was)), ...sprouts.map((s) => thingOf(s, id))];
  const grove: Grove = { ...look, id, version: 1, cells: on }, all = l.groves ?? [];
  l.groves = all.some((g) => g.id === id) ? all.map((g) => (g.id === id ? grove : g)) : [...all, grove];
  return id;
}
/** Grows every planted area once more, each in a new arrangement. Locked plants and those moved by hand stay. */
export function growAll(l: Level) { for (const { id, version: _, cells, ...look } of [...(l.groves ?? [])]) plantGrove(l, { ...look, seed: (look.seed + 1) % 10000 }, cells, id); }
/** Takes an area away, with what grew in it. */
export function dropGrove(l: Level, id: number) {
  l.things = l.things.filter((t) => !isGrown(t, id));
  for (const t of l.things) if (t.made === id) delete t.made;
  l.groves = l.groves?.filter((g) => g.id !== id);
}
