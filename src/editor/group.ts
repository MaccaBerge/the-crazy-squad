// Several things in a level at once: which of them a square goes round, and moving and copying them together. No screen, so
// it has tests (group.test.ts). main.ts does what comes out of it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, surfaceZ, tileAt } from '../world/iso';
import { footprint, isWide, type Level, type Thing } from '../world/levelFile';
import { isLoose, spotOf } from '../world/offGrid';
import { relink, twin } from '../world/story';
import { take, type Stamp } from './area';
import { footOf } from '../world/way';
import { blocked, gridSpot, ONLY_ONE, shift, stand } from './edit';

/** A thing that is moved, and as it was before. */
export interface Moved { t: Thing; was: Thing }
export const asMoved = (all: Iterable<Thing>): Moved[] => [...all].map((t) => ({ t, was: structuredClone(t) }));

/** Those that stand inside the square between two points of the view. */
export function caughtIn(l: Level, among: Iterable<Thing>, a: Vec, b: Vec): Thing[] {
  const [left, right] = [a.x, b.x].sort((m, n) => m - n), [top, low] = [a.y, b.y].sort((m, n) => m - n);
  return [...among].filter((t) => { const f = footOf(t), p = project(f.x, f.y, surfaceZ(l.grid, f.x, f.y)); return p.x >= left && p.x <= right && p.y >= top && p.y <= low; });
}

export const canCopy = (t: Thing) => !ONLY_ONE.includes(t.kind);
/** Copies where the originals stand, not in the level yet. What they point at among themselves are the copies. */
export function copiesOf(l: Level, all: Iterable<Thing>): Thing[] {
  const made: Thing[] = [], ids = new Map<number, number>();
  for (const t of all) if (canCopy(t)) { const c = twin([...l.things, ...made], t, t.x, t.y); delete c.made; made.push(c); if (t.id !== undefined && c.id !== undefined) ids.set(t.id, c.id); }
  for (const t of made) relink(t, (id) => ids.get(id) ?? id, (c) => c);
  return made;
}

const isBig = (t: Thing) => isWide(t.kind) || footprint(t).length > 1;
/** The things that can be in the way at a tile: big ones wherever they are, the rest when they are close. In a forest that saves most of the work. */
function others(l: Level, them: ReadonlySet<Thing>) {
  const rest = l.things.filter((t) => !them.has(t)), big = rest.filter(isBig), on = new Map<number, Thing[]>(), key = (x: number, y: number) => y * l.grid.w + x;
  for (const t of rest) if (!isBig(t)) { const k = key(t.x, t.y), all = on.get(k); if (all) all.push(t); else on.set(k, [t]); }
  return (t: Thing, { x, y }: { x: number; y: number }) => {
    if (isBig(t)) return rest;
    const near = [...big];
    for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) if (i >= 0 && i < l.grid.w) near.push(...(on.get(key(i, j)) ?? []));
    return near;
  };
}

/**
 * Moves them all this far from where they were, in world px, or none of them. Says why not. When one of them keeps to the
 * grid they all go by whole tiles, so they stay as they are to each other. `along`: the tiles they point at move too.
 */
export function moveGroup(l: Level, all: readonly Moved[], by: Vec, along = false): string | undefined {
  const step = all.every(({ was }) => isLoose(was.kind)) ? 1 : TILE, dx = Math.round(by.x / step) * step, dy = Math.round(by.y / step) * step, them = new Set(all.map(({ t }) => t));
  const beside = others(l, them);
  const to = all.map(({ was }) => { const s = spotOf(was); return isLoose(was.kind) ? gridSpot(s.x + dx, s.y + dy) : { x: was.x + dx / TILE, y: was.y + dy / TILE, off: { x: 0, y: 0 } }; });
  for (const [i, { was }] of all.entries()) { const no = blocked({ ...l, things: beside(was, to[i]) }, was.kind, to[i].x, to[i].y, was, to[i].off); if (no) return no; }
  const tx = Math.round(dx / TILE), ty = Math.round(dy / TILE);
  all.forEach(({ t, was }, i) => {
    if (dx || dy) delete t.made;
    if (along) { const now = structuredClone(was); relink(now, (id) => id, (c) => (tileAt(l.grid, c.x + tx, c.y + ty) ? { x: c.x + tx, y: c.y + ty } : undefined)); for (const k of ['dog', 'group', 'scene'] as const) if (now[k]) Object.assign(t, { [k]: now[k] }); }
    shift(l, t, to[i].x, to[i].y), stand(t, to[i].off);
  });
}

/** These alone, as an area that is ready to be put down again. Undefined when there is nothing to copy among them. */
export function stampOf(l: Level, all: Iterable<Thing>): Stamp | undefined {
  const things = [...all].filter(canCopy), tiles = things.flatMap(footprint), xs = tiles.map(([x]) => x), ys = tiles.map(([, y]) => y);
  if (!things.length) return;
  const least = (n: number[]) => n.reduce((a, b) => Math.min(a, b)), most = (n: number[]) => n.reduce((a, b) => Math.max(a, b)), x = least(xs), y = least(ys);
  return take({ ...l, things }, { x, y, w: most(xs) - x + 1, h: most(ys) - y + 1 });
}

/** Copies on the nearest free spot beside them. They are in the level then. */
export function copyBeside(l: Level, all: Iterable<Thing>): Thing[] {
  const made = asMoved(copiesOf(l, all));
  if (made.length) for (let r = 1; r < 8; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (Math.max(Math.abs(x), Math.abs(y)) !== r || moveGroup(l, made, { x: x * TILE, y: y * TILE }, true)) continue;
    const things = made.map(({ t }) => t);
    l.things = l.things.concat(things);
    return things;
  }
  return [];
}
