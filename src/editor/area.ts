// Copying a whole area: a camp, a riverbank, a piece of forest. What is copied is a small level of its own, so whatever a
// level can hold is copied, saved and read like a level. No screen, so every rule has a test (area.test.ts).

import { readTurn } from '../world/painterly/turn';
import { isHole, tileAt, type IsoGrid } from '../world/iso';
import { footprint, isPlant, MAX_HEIGHT, newLevel, readLevel, writeLevel, MAX_SIZE, type Level, type LevelFile, type Thing } from '../world/levelFile';
import { writePlant } from '../world/plants';
import { relink } from '../world/story';
import { isAir } from '../world/painterly/air';
import { isFlora } from '../world/painterly/pack';
import type { Piece } from '../world/tileLook';
import { offOf } from '../world/offGrid';
import { blocked, makeRoom, ONLY_ONE, tidyStairs, type Cell } from './edit';

/** Tiles from (x, y), `w` by `h` of them. */
export interface Area { x: number; y: number; w: number; h: number }
/** A copied area. Its grid has one row and one column more than the area: paths lie on tile corners, and that is where the last ones are. */
export type Stamp = Level;

export const sizeOf = (s: Stamp) => ({ w: s.grid.w - 1, h: s.grid.h - 1 });
export const between = (a: Cell, b: Cell): Area => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });
const inside = (a: Area, x: number, y: number) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
const tilesOf = (t: Thing, a: Area) => footprint(t).filter(([x, y]) => inside(a, x, y)).length;
/** The things that stand wholly inside an area and can be copied. */
export const thingsIn = (l: Level, a: Area) => l.things.filter((t) => t.kind !== 'start' && tilesOf(t, a) === footprint(t).length);

/** Copies an area. A copy stands on its own: what its things point at comes along, or is let go if it was outside. */
export function take(l: Level, a: Area, name = 'Copy'): Stamp {
  const grid: IsoGrid = { w: a.w + 1, h: a.h + 1, tiles: [] };
  for (let y = 0; y <= a.h; y++) for (let x = 0; x <= a.w; x++) {
    const t = tileAt(l.grid, a.x + x, a.y + y);
    grid.tiles.push(x < a.w && y < a.h ? { ...t! } : { h: 0, ground: 'grass', ...(t?.path ? { path: true } : {}), ...(t?.floor ? { floor: t.floor } : {}) });
  }
  // The ground lies on corners: of those there is one more again, which nothing uses.
  if (l.grid.soil) grid.soil = Array.from({ length: (a.w + 2) * (a.h + 2) }, (_, i) => l.grid.soil![Math.min(l.grid.h, a.y + Math.floor(i / (a.w + 2))) * (l.grid.w + 1) + Math.min(l.grid.w, a.x + i % (a.w + 2))]);
  const from = thingsIn(l, a), ids = new Set(from.map((t) => t.id)), things = structuredClone(from);
  for (const t of things) {
    (t.x -= a.x), (t.y -= a.y), delete t.made;
    relink(t, (id) => (ids.has(id) ? id : undefined), (c) => (inside(a, c.x, c.y) ? { x: c.x - a.x, y: c.y - a.y } : undefined));
  }
  return { ...newLevel(name, 1), look: l.look, scatter: l.scatter, wild: structuredClone(l.wild), grid, things };
}

/** The same area as seen in a mirror: left and right on the screen change places. Stairs still climb the way the art can. */
export function mirrored(s: Stamp): Stamp {
  const { w, h, tiles } = s.grid, swap = (c: Cell) => ({ x: c.y, y: c.x });
  const grid: IsoGrid = { w: h, h: w, tiles: Array.from({ length: w * h }, (_, i) => {
    const t = { ...tiles[(i % h) * w + Math.floor(i / h)] };
    if (t.ramp) t.ramp = t.ramp === 'N' ? 'W' : 'N';
    if (t.piece) t.piece = mirroredPiece(t.piece);
    return t;
  }) };
  if (s.grid.soil) grid.soil = Array.from({ length: (w + 1) * (h + 1) }, (_, i) => s.grid.soil![(i % (h + 1)) * (w + 1) + Math.floor(i / (h + 1))]);
  const things = structuredClone(s.things);
  for (const t of things) {
    const { dx, dy } = t;
    Object.assign(t, swap(t));
    delete t.dx, delete t.dy;
    if (dx) t.dy = dx;
    if (dy) t.dx = dy;
    if (t.plant?.x || t.plant?.y) t.plant = writePlant({ ...t.plant, x: t.plant.y, y: t.plant.x });
    relink(t, (id) => id, swap);
    if (isPlant(t.kind) || isFlora(t.kind) || t.kind === 'gate' || t.kind === 'hidden') { if (t.flip) delete t.flip; else t.flip = true; if (t.turn) t.turn = readTurn(-t.turn); }
  }
  return { ...s, grid, things };
}
/** `p`: a bit per corner, top, right, bottom, left. `s`: a bit per tile of the 3 × 3 round it, row by row (tileLook.ts). */
function mirroredPiece(p: Piece): Piece {
  const n = +p.slice(1), turned = p[0] === 'p' ? [0, 3, 2, 1] : [0, 3, 6, 1, 4, 7, 2, 5, 8];
  return `${p[0] as 'p' | 's'}${turned.reduce((m, from, to) => m | (n >> from & 1) << to, 0)}`;
}

/** Where a stamp lands with the pointer on a tile: round it, and always whole inside the level. */
export function landing(l: Level, s: Stamp, at: Cell): Area {
  const { w, h } = sizeOf(s), fit = (n: number, size: number, all: number) => Math.max(0, Math.min(all - size, n - ((size - 1) >> 1)));
  return { x: fit(at.x, w, l.grid.w), y: fit(at.y, h, l.grid.h), w, h };
}

/** Why a stamp can't go here, or undefined if it can. `ground`: with its land and water, which replace what is there. */
export function cantStamp(l: Level, s: Stamp, a: Area, ground: boolean): string | undefined {
  if ((s.look === 'painterly') !== (l.look === 'painterly')) return 'This copy is from a level with other art';
  if (a.w > l.grid.w || a.h > l.grid.h) return 'It is bigger than this level';
  if (!ground) return s.things.some((t) => fits(l, t, a)) ? undefined : 'Nothing in it fits here';
  for (const t of l.things) {
    const n = tilesOf(t, a);
    if (isAir(t.kind)) continue;
    if (t.kind !== 'start' && n && n < footprint(t).length) return `The ${t.kind} is in the way`;
    if (t.kind !== 'start' || !n) continue;
    const x = t.x - a.x, y = t.y - a.y, tile = tileAt(s.grid, x, y)!;
    if (tile.water || isHole(tile) || tile.ramp || tile.ground === 'bridge' || s.things.some((o) => footprint(o).some(([i, j]) => i === x && j === y))) return 'The squad starts here';
  }
}
/** What there is only one of isn't moved by a copy. */
const isSpare = (l: Level, t: Thing) => ONLY_ONE.includes(t.kind) && l.things.some((o) => o.kind === t.kind);
const fits = (l: Level, t: Thing, a: Area) => !isSpare(l, t) && !blocked(l, t.kind, a.x + t.x, a.y + t.y, undefined, offOf(t));

/** The height most of these tiles have. */
function level(heights: number[]): number {
  const n = Array<number>(MAX_HEIGHT + 1).fill(0);
  for (const h of heights) n[h]++;
  return n.indexOf(Math.max(...n));
}

/** Puts a stamp down. Returns the things that came with it, or undefined if it can't go there. */
export function stamp(l: Level, s: Stamp, a: Area, ground: boolean): Thing[] | undefined {
  if (cantStamp(l, s, a, ground)) return;
  // New ids are higher than any there was, so nothing that pointed at what is replaced points at the copy.
  const top = l.things.reduce((n, t) => Math.max(n, t.id ?? 0), 0), ids = new Map(s.things.flatMap((t) => (t.id === undefined ? [] : [t.id])).map((id, i) => [id, top + 1 + i]));
  if (ground) {
    l.things = l.things.filter((t) => t.kind === 'start' || !tilesOf(t, a));
    lay(l.grid, s.grid, a);
  }
  const put: Thing[] = [];
  for (const old of s.things) {
    if (!fits(l, old, a) && (!ground || isSpare(l, old))) continue;
    const t = structuredClone(old);
    (t.x += a.x), (t.y += a.y);
    if (old.id !== undefined) t.id = ids.get(old.id);
    l.things.push(t);
    if (!ground) makeRoom(l, t);
    put.push(t);
  }
  const there = new Set(put.map((t) => t.id));
  for (const t of put) relink(t, (id) => { const now = ids.get(id); return there.has(now) ? now : undefined; }, (c) => ({ x: c.x + a.x, y: c.y + a.y }));
  return put;
}

/** Lays the ground of a stamp, raised or lowered as a whole to the height of the land it lands on. */
function lay(g: IsoGrid, s: IsoGrid, a: Area) {
  const from: number[] = [], to: number[] = [];
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) from.push(tileAt(s, x, y)!.h), to.push(tileAt(g, a.x + x, a.y + y)!.h);
  const up = Math.max(-from.reduce((a, b) => Math.min(a, b)), Math.min(MAX_HEIGHT - from.reduce((a, b) => Math.max(a, b)), level(to) - level(from)));
  if (g.soil && s.soil) for (let y = 0; y <= a.h; y++) for (let x = 0; x <= a.w; x++) g.soil[(a.y + y) * (g.w + 1) + a.x + x] = s.soil[y * (s.w + 1) + x];
  const had = g.tiles.map((t) => !!t.path);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const t = tileAt(s, x, y)!; g.tiles[(a.y + y) * g.w + a.x + x] = { ...t, h: t.h + up }; }
  // On its rim, paths from both sides stay, so they join. Not where there is water now.
  for (let y = 0; y <= a.h; y++) for (let x = 0; x <= a.w; x++) {
    if (x && y && x < a.w && y < a.h) continue;
    const i = (a.y + y) * g.w + a.x + x, t = tileAt(g, a.x + x, a.y + y);
    if (!t) continue;
    const wet = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < a.w && y + dy < a.h && tileAt(s, x + dx, y + dy)!.water);
    if (tileAt(s, x, y)!.path || (had[i] && !wet)) t.path = true;
    else { delete t.path; if (t.floor === 'earth') delete t.floor; }
  }
  tidyStairs(g);
}

/** The level as it would be with the stamp down, to show before the click. The level itself is left alone. */
export function preview(l: Level, s: Stamp, a: Area, ground: boolean): Level | undefined {
  const next = { ...l, grid: { ...l.grid, tiles: l.grid.tiles.map((t) => ({ ...t })), ...(l.grid.soil ? { soil: [...l.grid.soil] } : {}) }, things: structuredClone(l.things) };
  return stamp(next, s, a, ground) && next;
}

/** A stamp without its extra row and column, to draw it. */
export function asLevel(s: Stamp): Level {
  const { w, h } = sizeOf(s);
  return { ...s, grid: { w, h, tiles: s.grid.tiles.filter((_, i) => i % s.grid.w < w && i < h * s.grid.w), ...(s.grid.soil ? { soil: s.grid.soil.filter((_, i) => i % (s.grid.w + 1) <= w && i < (h + 1) * (s.grid.w + 1)) } : {}) } };
}

// ---------- keeping them ----------

export const writeStamp = (s: Stamp): LevelFile => writeLevel(s);
export const readStamp = (f: unknown): Stamp => readLevel(f, 2, MAX_SIZE + 1);
