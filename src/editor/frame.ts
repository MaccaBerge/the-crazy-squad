// The frame round a level while its size is changed: the line along its edges, the handles on it, and what a drag of one means.
// Places are in px of the level (`project`). No canvas, so the rules have a test (frame.test.ts).

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt, unproject, type IsoGrid } from '../world/iso';
import { MIN_SIZE, mostFor, type Level } from '../world/levelFile';
import { roomFor, spare, type By, type Side } from './enlarge';

/** The level's edges, and the corners between them, clockwise from the top. */
export const GRIPS: readonly (readonly Side[])[] = [['W', 'N'], ['N'], ['N', 'E'], ['E'], ['S', 'E'], ['S'], ['W', 'S'], ['W']];
/** The way the pointer goes there, on the screen. */
export const cursorOf = (sides: readonly Side[]) => (sides.length > 1 ? (sides.includes('N') === sides.includes('W') ? 'ns-resize' : 'ew-resize') : sides[0] === 'W' || sides[0] === 'E' ? 'nwse-resize' : 'nesw-resize');

const box = (g: IsoGrid, by: By) => ({ x0: 0 - (by.W ?? 0), y0: 0 - (by.N ?? 0), x1: g.w + (by.E ?? 0), y1: g.h + (by.S ?? 0) });
/** The part of the view the frame lies in, to stay near it. */
export function around(g: IsoGrid, by: By) {
  const { x0, y0, x1, y1 } = box(g, by);
  return { left: project(x0 * TILE, y1 * TILE).x, right: project(x1 * TILE, y0 * TILE).x, top: project(x0 * TILE, y0 * TILE).y, bottom: project(x1 * TILE, y1 * TILE).y };
}

/** Along one edge: how long it is, and where a place on it is. It lies on the land, and new land is as high as the edge it goes on from. */
function edge(g: IsoGrid, by: By, side: Side) {
  const { x0, y0, x1, y1 } = box(g, by), down = side === 'W' || side === 'E', at = side === 'W' ? x0 : side === 'E' ? x1 : side === 'N' ? y0 : y1;
  const clamp = (n: number, most: number) => Math.max(0, Math.min(most - 1, n)), row = side === 'E' || side === 'S' ? at - 1 : at;
  const height = (i: number) => tileAt(g, clamp(down ? row : x0 + i, g.w), clamp(down ? y0 + i : row, g.h))!.h;
  return { long: down ? y1 - y0 : x1 - x0, height, spot: (i: number, h: number) => project((down ? at : x0 + i) * TILE, (down ? y0 + i : at) * TILE, h * STEP) };
}
/** The line along an edge, with a corner only where the height changes. */
export function lineOf(g: IsoGrid, by: By, side: Side): Vec[] {
  const { long, height, spot } = edge(g, by, side), out = [spot(0, height(0))];
  for (let i = 1; i < long; i++) if (height(i) !== height(i - 1)) out.push(spot(i, height(i - 1)), spot(i, height(i)));
  return [...out, spot(long, height(long - 1))];
}
/** All the way round, clockwise from the top. */
export const rimOf = (g: IsoGrid, by: By): Vec[] => [...lineOf(g, by, 'N'), ...lineOf(g, by, 'E'), ...lineOf(g, by, 'S').reverse(), ...lineOf(g, by, 'W').reverse()];

export interface Grip { sides: readonly Side[]; at: Vec }
/** Where the handles are. One on an edge is as near its middle as can be seen. */
export function gripsOf(g: IsoGrid, by: By, seen: (p: Vec) => boolean): Grip[] {
  return GRIPS.map((sides) => {
    const { long, height, spot } = edge(g, by, sides[0]), on = (i: number) => spot(i, height(Math.min(i, long - 1)));
    if (sides.length > 1) return { sides, at: on(sides[1] === 'S' || sides[1] === 'E' ? long : 0) };
    const half = long >> 1;
    for (let n = 0; n <= half; n++) for (const i of [half - n, half + n]) if (i <= long && seen(on(i))) return { sides, at: on(i) };
    return { sides, at: on(half) };
  });
}
/** What is taken hold of here: a handle, or an edge anywhere along it. `near` and `close`: px of the level round a handle and an edge. */
export function gripAt(g: IsoGrid, p: Vec, grips: readonly Grip[], near: number, close: number): readonly Side[] | undefined {
  const far = (a: Vec) => Math.hypot(a.x - p.x, a.y - p.y), best = grips.reduce((a, b) => (far(b.at) < far(a.at) ? b : a));
  if (far(best.at) <= near) return best.sides;
  return GRIPS.find(([side, more]) => !more && lineOf(g, {}, side).some((b, i, all) => {
    if (!i) return false;
    const a = all[i - 1], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) <= close;
  }));
}

/** Rows at a time: one close up, more where a row is only a few px wide. `scale`: px on the screen for each px of the level. */
export function rowsAtOnce(scale: number) { let n = 1; while (n * TILE * scale < 8 && n < 16) n *= 2; return n; }
/** How far each side can go, asked once when a drag begins. */
export const limitsOf = (l: Level, sides: readonly Side[]) => sides.map((side) => ({ side, out: roomFor(l, side), in: spare(l, side) }));
/** What a drag of these sides means, `moved` in px of the level. The new size is a whole number of `step`s. `why`: what stops it. */
export function pulled(l: Level, limits: ReturnType<typeof limitsOf>, moved: Vec, step: number): { by: By; why?: string } {
  const d = unproject(moved.x, moved.y), by: By = {};
  let why: string | undefined;
  for (const { side, out, in: less } of limits) {
    const wide = side === 'W' || side === 'E', size = wide ? l.grid.w : l.grid.h, rows = ((wide ? d.x : d.y) / TILE) * (side === 'W' || side === 'N' ? -1 : 1);
    const want = Math.abs(rows) < step / 2 ? 0 : Math.round((size + rows) / step) * step - size;
    if (want > out) why = `${mostFor(l.look)} is the most`;
    if (want < -less) why = size - less > MIN_SIZE ? 'The squad starts here' : 'It can\'t get smaller';
    by[side] = Math.max(-less, Math.min(out, want));
  }
  return { by, why };
}
