// The nature brush of the Painterly Twilight, on a level: an area to plant, what would grow there before it does, and the
// areas planted earlier, which can be grown again. What grows where is world/painterly/groves.ts. No screen.

import { tileAt } from '../world/iso';
import { isDog, footprint, walls, type Level, type Thing } from '../world/levelFile';
import { isAir } from '../world/painterly/air';
import { DEFAULT_GROVE, scatter, type Around, type Grove, type GroveLook, type Sprout } from '../world/painterly/groves';
import { isFlora, isSolidFlora, type FloraId } from '../world/painterly/pack';
import { groundReached, solidOn } from '../world/way';

export interface NatureOptions {
  show: 'plant' | 'keep';
  how: 'brush' | 'fill' | 'less';
  wide: number;
  look: GroveLook;
  cells: Set<number>; // the area that is being prepared
  past: number[][]; // that area before each stroke
  id?: number; // the planted area it is, when it was one already
  count: number; // plants in the preview
}
export const startNature = (): NatureOptions => ({ show: 'plant', how: 'brush', wide: 5, look: { ...DEFAULT_GROVE }, cells: new Set(), past: [], count: 0 });
export function letGo(n: NatureOptions) { (n.cells = new Set()), (n.past = []), (n.id = undefined), (n.count = 0); }

const near = (l: Level, x: number, y: number, r: number, to: Set<number>) => { for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (tileAt(l.grid, i, j)) to.add(j * l.grid.w + i); };
/** Ground that always stays clear and in sight: where the squad starts, leaves, climbs, crosses and fights. */
export function guardsOf(l: Level): Set<number> {
  const out = new Set<number>(), { grid: g } = l;
  g.tiles.forEach((t, i) => {
    const x = i % g.w, y = Math.floor(i / g.w), add = (dx: number, dy: number) => { if (tileAt(g, x + dx, y + dy)) out.add((y + dy) * g.w + x + dx); };
    if (t.keep) out.add(i);
    if (t.ramp) for (const [dx, dy] of t.ramp === 'N' ? [[0, 0], [0, -1], [0, 1]] : [[0, 0], [-1, 0], [1, 0]]) add(dx, dy);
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
export function aroundOf(l: Level, id?: number): Around {
  const { grid: g } = l, taken = new Set<number>(), standing: Plant[] = [];
  g.tiles.forEach((t, i) => { if (t.water || t.ramp || t.ground === 'bridge') taken.add(i); });
  for (const t of l.things) if (isFlora(t.kind)) { if (!isGrown(t, id)) standing.push(t as Plant); } else if (!isAir(t.kind)) for (const [x, y] of footprint(t)) taken.add(y * g.w + x);
  return { standing, taken, guarded: guardsOf(l) };
}

/** Takes away the new trees and boulders that would close a way the squad has now. */
function keepWays(l: Level, id: number | undefined, sprouts: Sprout[]): Sprout[] {
  const start = l.things.find((t) => t.kind === 'start');
  if (!start || !sprouts.some((s) => isSolidFlora(s.kind))) return sprouts;
  const { w, h } = l.grid, kept = l.things.filter((t) => !isGrown(t, id)), grid = walls(l), reached = (more: Thing[]) => groundReached(kept, more, grid, start), before = reached([]);
  let now = sprouts;
  for (let i = 0; i < 24; i++) {
    const solids = now.filter((s) => isSolidFlora(s.kind)), after = reached(solids), on = solidOn(solids, w, h), lost = [...before].filter((k) => !after.has(k) && !on.has(k));
    if (!lost.length) return now;
    // The one that touches both sides of the gap goes; without one, any that touches what was cut off.
    const cut = new Set(lost), touch = (s: Sprout, set: ReadonlySet<number>) => solidTilesNear(s, w, h).some((k) => set.has(k));
    const wall = solids.find((s) => touch(s, cut) && touch(s, after)) ?? solids.find((s) => touch(s, cut));
    if (!wall) return now;
    now = now.filter((s) => s !== wall);
  }
  return now.filter((s) => !isSolidFlora(s.kind));
}
const solidTilesNear = (s: Sprout, w: number, h: number) => [...solidOn([s], w, h)].flatMap((k) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => k + dy * w + dx)));

/** What would grow in the area with these settings. */
export const growth = (l: Level, look: GroveLook, cells: Iterable<number>, id?: number): Sprout[] => keepWays(l, id, scatter(l.grid, look, cells, aroundOf(l, id)));

const thingOf = ({ kind, x, y, dx, dy, flip }: Sprout, id?: number): Thing => ({ kind, x, y, ...(flip ? { flip } : {}), ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(id === undefined ? {} : { made: id }) });
/** The level as it would be. The level itself is left alone. */
export function natured(l: Level, n: NatureOptions): Level {
  const sprouts = growth(l, n.look, n.cells, n.id);
  n.count = sprouts.length;
  return { ...l, things: [...l.things.filter((t) => !isGrown(t, n.id)), ...sprouts.map((s) => thingOf(s, n.id))] };
}

/** Plants an area, or grows one again. Returns its number. */
export function plantGrove(l: Level, look: GroveLook, cells: Iterable<number>, was?: number): number {
  const id = was ?? Math.max(0, ...(l.groves ?? []).map((g) => g.id), ...l.things.map((t) => t.made ?? 0)) + 1, on = [...cells].sort((a, b) => a - b), sprouts = growth(l, look, on, was);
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
