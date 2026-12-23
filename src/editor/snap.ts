// Clicking into place, in the asset library: what is dragged stops where it lines up with the foot, the middle of the picture
// or something else that is set there. No screen, so it has tests. artDialog.ts asks, and artScene.ts draws the lines.

import { boundsIn, frameOf, isDrawn, outlineOf, turnOf, type Solid } from '../library/shapes';
import { dragged, GROUND, pointsOf, type Grip } from './shapeTool';

type P = readonly [number, number];
/** Where it lines up now: along the tiles (from the foot), or straight across the picture, in px. */
export interface Guides { tile?: [number?, number?]; px?: [number?, number?] }
const PER = Math.hypot(16, 8); // px on the picture along one tile

/** How far to the nearest place to stop, and that place. */
function nearest(from: readonly number[], to: readonly number[], limit: number): { by: number; at: number } | undefined {
  let best: { by: number; at: number } | undefined;
  for (const v of from) for (const at of to) if (Math.abs(at - v) <= limit && (!best || Math.abs(at - v) < Math.abs(best.by))) best = { by: at - v, at };
  return best;
}
const boundsOf = (s: Solid) => (isDrawn(s) ? boundsIn(pointsOf(s)) : turnOf(s) ? boundsIn(outlineOf(s)) : frameOf(s));

/** A shape that was just dragged, lined up with the foot, the others and its own other points. `near`: px on the picture. */
export function snapShape(s: Solid, g: Grip, others: readonly Solid[], near: number, plane = GROUND, home: P = [0, 0]): { s: Solid; tile: [number?, number?] } {
  const all = others.map(boundsOf), limit = plane === GROUND ? near / PER : near, own = boundsOf(s), at = g.on === 'line' ? { on: 'point', i: g.i, n: g.n + 1 } as const : g, tile: [number?, number?] = [], by = [0, 0];
  for (const k of [0, 1] as const) {
    const edges = [home[k], ...all.flatMap((b) => [b[k], b[k + 2]])], mids = [home[k], ...all.map((b) => (b[k] + b[k + 2]) / 2)];
    let hit: ReturnType<typeof nearest>;
    if (turnOf(s) && at.on !== 'body') continue; // its sides don't run along the tiles
    if (at.on === 'body') { const a = nearest([(own[k] + own[k + 2]) / 2], mids, limit), b = nearest([own[k], own[k + 2]], edges, limit); hit = a && (!b || Math.abs(a.by) <= Math.abs(b.by)) ? a : b; }
    if (at.on === 'corner') hit = nearest([own[k ? at.y : at.x]], edges, limit);
    if (at.on === 'side' && at.k % 2 === k) hit = nearest([own[at.k]], edges, limit);
    if (at.on === 'point' && isDrawn(s)) hit = nearest([s.points[at.n][k]], [...edges, ...pointsOf(s).filter((_, n) => n !== at.n).map((p) => p[k])], limit);
    if (hit) (tile[k] = hit.at), (by[k] = hit.by);
  }
  return { s: by[0] || by[1] ? dragged(s, at, [0, 0], [by[0], by[1]], 'fine', plane) : s, tile };
}

/** The same for a place on the picture: `to` are the places it can line up with. */
export function snapSpot([x, y]: P, to: { x: readonly number[]; y: readonly number[] }, near: number): { at: [number, number]; px: [number?, number?] } {
  const a = nearest([x], to.x, near), b = nearest([y], to.y, near);
  return { at: [a?.at ?? x, b?.at ?? y], px: [a?.at, b?.at] };
}
