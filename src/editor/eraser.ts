// What the eraser takes: everything, only the kinds that were chosen, or the ground itself. Pure functions on the level, so
// every rule is tested without a screen (eraser.test.ts).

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
import { canErase, clearBuilt, clearGround, paintFloor, type Cell, type Placeable } from './edit';
import { without } from './nearby';
import { CATALOGUE, type Category } from './tools';

export interface Eraser {
  what: 'things' | 'some' | 'ground';
  only: Set<Placeable>; // the kinds that go, with `some`
  size: number; // tiles across; 0: only what the pointer is on
  shape: 'round' | 'square' | 'drawn';
  drawn?: Drawn; // with `drawn`: the shape as far as it is made
}
/** A shape made corner by corner, in world px. Closed, it takes what is in it. */
export interface Drawn { at: Vec[]; closed: boolean; /** The level it is in. */ of: Level }
export const startEraser = (): Eraser => ({ what: 'things', only: new Set(), size: 0, shape: 'round' });

/** What a thing counts as: one that has several looks is one kind. */
export const kindOf = (t: Pick<Thing, 'kind'>): Placeable => (isFlora(t.kind) ? headOf(t.kind) : t.kind) as Placeable;
export const wants = (e: Eraser, kind: Placeable) => e.what === 'things' || (e.what === 'some' && e.only.has(kind));
/** Stairs or a bridge on a tile. */
export function builtOn(l: Level, x: number, y: number): 'stairs' | 'bridge' | undefined {
  const t = tileAt(l.grid, x, y);
  return t?.ramp ? 'stairs' : t?.ground === 'bridge' ? 'bridge' : undefined;
}

/** A brush at a spot, in world px: how far it reaches each way, and what is in it. A square covers whole tiles, as many as its size says. */
export function reachOf(e: Pick<Eraser, 'size' | 'shape' | 'drawn'>, s: Vec) {
  if (e.shape === 'drawn') return within(e.drawn?.at ?? []);
  const n = Math.max(1, e.size), r = (n / 2) * TILE;
  if (e.shape === 'round') return { left: s.x - r, top: s.y - r, right: s.x + r, bottom: s.y + r, has: (p: Vec) => (p.x - s.x) ** 2 + (p.y - s.y) ** 2 <= r * r };
  const left = Math.round(s.x / TILE - n / 2) * TILE, top = Math.round(s.y / TILE - n / 2) * TILE, right = left + n * TILE, bottom = top + n * TILE;
  return { left, top, right, bottom, has: (p: Vec) => p.x >= left && p.x < right && p.y >= top && p.y < bottom };
}
/** What is inside these corners. Where the line crosses itself, what it goes round twice is outside. */
function within(at: readonly Vec[]) {
  // By rows of a tile, so a spot is only held against the few sides that pass there, however many there are.
  const rows = new Map<number, [Vec, Vec][]>(), xs = at.map((p) => p.x), ys = at.map((p) => p.y);
  if (at.length > 2) at.forEach((a, i) => {
    const b = at[(i + 1) % at.length];
    for (let r = Math.floor(Math.min(a.y, b.y) / TILE); r <= Math.floor(Math.max(a.y, b.y) / TILE); r++) { const row = rows.get(r); if (row) row.push([a, b]); else rows.set(r, [[a, b]]); }
  });
  const has = (p: Vec) => { let on = false; for (const [a, b] of rows.get(Math.floor(p.y / TILE)) ?? []) if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) on = !on; return on; };
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys), has };
}
/** A line drawn by hand with only the corners it needs to stay within `by` px of where it was. */
export function fewer(at: readonly Vec[], by: number): Vec[] {
  const [a, b] = [at[0], at[at.length - 1]], long = Math.hypot(b?.x - a?.x, b?.y - a?.y);
  let most = by, n = 0;
  for (let i = 1; i < at.length - 1; i++) { const p = at[i], far = long ? Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / long : Math.hypot(p.x - a.x, p.y - a.y); if (far > most) (most = far), (n = i); }
  return n ? [...fewer(at.slice(0, n + 1), by).slice(0, -1), ...fewer(at.slice(n), by)] : at.length > 2 ? [a, b] : at.slice();
}
/** The way from corner to corner, in steps short enough to lie on the land. */
export function sidesOf(at: readonly Vec[], closed: boolean): Vec[] {
  return at.flatMap((a, i) => {
    const b = at[i + 1] ?? (closed ? at[0] : undefined), n = b ? Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (TILE / 2))) : 1;
    return Array.from({ length: n }, (_, k) => (b ? { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n } : a));
  });
}
/** The way round its edge, in world px. */
export function edgeOf(e: Eraser, s: Vec): Vec[] {
  const { left, top, right, bottom } = reachOf(e, s), n = Math.max(24, e.size);
  if (e.shape === 'round') return Array.from({ length: 4 * n }, (_, i) => { const a = (i / (2 * n)) * Math.PI, r = (right - left) / 2; return { x: s.x + r * Math.cos(a), y: s.y + r * Math.sin(a) }; });
  const [l, t, w, h] = [left + 0.5, top + 0.5, right - left - 1, bottom - top - 1]; // just inside, so it lies on its own tiles where the land steps
  return [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]].flatMap(([x, y, dx, dy]) => Array.from({ length: n }, (_, i) => ({ x: l + (x + (dx * i) / n) * w, y: t + (y + (dy * i) / n) * h })));
}

export interface Taken { things: Thing[]; built: Cell[]; ground: Cell[] }
/** What goes with the brush at these spots, in world px. `among`: the things that can be near them. */
export function takenBy(l: Level, e: Eraser, spots: readonly Vec[], among: readonly Thing[] = l.things): Taken {
  const { grid: g } = l, reaches = spots.map((s) => reachOf(e, s)), out: Taken = { things: [], built: [], ground: [] };
  const near = (p: Vec) => reaches.some((r) => r.has(p));
  const cells = new Map<number, Cell>();
  if (e.what === 'ground' || wants(e, 'stairs') || wants(e, 'bridge')) for (const [i, s] of spots.entries()) {
    const r = reaches[i];
    const add = (x: number, y: number) => { if (tileAt(g, x, y)) cells.set(y * g.w + x, { x, y }); };
    if (e.shape === 'round') add(Math.floor(s.x / TILE), Math.floor(s.y / TILE)); // the tile under the pointer, however small the brush is
    for (let y = Math.floor(r.top / TILE); y <= r.bottom / TILE; y++) for (let x = Math.floor(r.left / TILE); x <= r.right / TILE; x++)
      if (r.has({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE })) add(x, y);
  }
  if (e.what !== 'ground') {
    for (const c of cells.values()) { const b = builtOn(l, c.x, c.y); if (b && wants(e, b)) out.built.push(c); }
    // A building goes when the brush is on any part of it, the rest by where it stands.
    for (const t of among) if (canErase(t) && wants(e, kindOf(t)) && (near(spotOf(t)) || ((t.kind === 'cabin' || isWide(t.kind)) && footprint(t).some(([x, y]) => near({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }))))) out.things.push(t);
    return out;
  }
  for (const t of among) if (!canErase(t)) cells.delete(t.y * g.w + t.x); // the squad's start and the doormat keep the ground they are on
  for (const t of among) if (canErase(t) && !isAir(t.kind) && !isSound(t.kind) && footprint(t).some(([x, y]) => cells.has(y * g.w + x))) out.things.push(t); // light and sounds stand on nothing
  out.ground = [...cells.values()].filter((c) => (l.room ? hasFloor(g, c.x, c.y) : !isHole(tileAt(g, c.x, c.y))));
  return out;
}
/** Takes it out of the level. False when there was nothing. */
export function takeOut(l: Level, { things, built, ground }: Taken): boolean {
  if (things.length) l.things = without(l.things, new Set(things));
  for (const c of built) clearBuilt(l, c.x, c.y);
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
/** What there is in the level to choose from, by kind, the most of them first. A chosen kind stays in the list when the last one is gone. */
export function kindsIn(l: Level, only: ReadonlySet<Placeable> = new Set()): KindGroup[] {
  const count = new Map<Placeable, number>([...only].map((k) => [k, 0])), add = (k: Placeable) => count.set(k, (count.get(k) ?? 0) + 1);
  for (const t of l.things) if (canErase(t)) add(kindOf(t));
  for (const t of l.grid.tiles) if (t.ramp) add('stairs'); else if (t.ground === 'bridge') add('bridge');
  return GROUPS.flatMap(([name, homes]) => {
    const kinds = [...count].filter(([k]) => homes.includes(sortOf(k))).map(([kind, n]) => ({ kind, count: n })).sort((a, b) => b.count - a.count || CATALOGUE[a.kind].name.localeCompare(CATALOGUE[b.kind].name));
    return kinds.length ? [{ name, kinds }] : [];
  });
}
/** Chooses a kind, or lets it go. A whole group is let go only when all of it was chosen. */
export function choose(e: Eraser, kinds: readonly Placeable[]) {
  const all = kinds.every((k) => e.only.has(k));
  for (const k of kinds) if (all) e.only.delete(k); else e.only.add(k);
}
