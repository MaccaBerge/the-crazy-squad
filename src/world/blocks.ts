// What stands in the way, exactly as it was drawn: how far feet, shots and looks are from its edge. A trunk or a stone is a
// circle. What comes from the art library has the outline of its blocking, one a shape, and everything of one kind shares it,
// so a house costs a level no more than a trunk. In world px. No Phaser.

import { boundsIn, inside, isDrawn, nearestOn, outlineOf, type Solid } from '../library/shapes';
import type { Vec } from '../movement';
import { TILE } from './constants';
import { onGround, type Pt } from './painterly/turn';

/** A piece of solid ground, in px from the foot of what it belongs to. */
export interface Shape {
  edge: readonly Pt[]; // the line round it
  line: Float64Array; // the same, x and y by turns, as it is asked for the most
  pieces: readonly (readonly Pt[])[]; // what fills it. A wall may bend back over itself, so it is one piece for every bit of its line
  box: readonly [left: number, top: number, right: number, bottom: number];
}
/** Something solid: this shape from its foot at (x, y), or without one a circle round it. */
export interface Body extends Vec { shape?: Shape }
/** How thick a circle is, from its middle. */
export const TRUNK = 5;

const known = new WeakMap<Solid, Map<string, Shape>>(); // the shapes are never changed, only replaced
/** A shape of the library as it stands on the ground. Mirrored on screen, x and y change places. */
export function shapeOf(s: Solid, flip = false, turn = 0): Shape {
  let its = known.get(s);
  if (!its) known.set(s, (its = new Map()));
  const key = `${flip}${turn}`;
  let out = its.get(key);
  if (out) return out;
  const edge = outlineOf(s).map(([x, y]) => onGround(flip ? [y * TILE, x * TILE] : [x * TILE, y * TILE], turn)), n = edge.length;
  const pieces = isDrawn(s) && s.wide !== undefined ? Array.from({ length: n / 2 - 1 }, (_, i) => [edge[i], edge[i + 1], edge[n - 2 - i], edge[n - 1 - i]]) : [edge];
  if (its.size > 40) its.clear(); // while it is being turned by hand
  its.set(key, (out = { edge, line: Float64Array.from(edge.flat()), pieces, box: boundsIn(edge) }));
  return out;
}

/** How far a point is from its edge, and under 0 inside it. From `far` on the answer may be too small, but never under `far`. */
export function gap({ x, y, shape }: Body, px: number, py: number, far = Infinity): number {
  const u = px - x, v = py - y;
  if (!shape) return Math.hypot(u, v) - TRUNK;
  const { line, box } = shape, out = Math.max(box[0] - u, box[1] - v, u - box[2], v - box[3]), n = line.length;
  if (out >= far) return out;
  let least = Infinity, ax = line[n - 2], ay = line[n - 1];
  for (let i = 0; i < n; i += 2) {
    const bx = line[i], by = line[i + 1], dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1))), p = ax + dx * k - u, q = ay + dy * k - v, d = p * p + q * q;
    if (d < least) least = d;
    (ax = bx), (ay = by);
  }
  return Math.sqrt(least) * (out < 0 && shape.pieces.some((p) => inside(p, [u, v])) ? -1 : 1);
}
/** Whether a look or a shot meets it there. They go a px at a time, and half a px more to either side lets none through the thinnest wall. */
export const hit = (b: Body, x: number, y: number) => gap(b, x, y, 1) <= (b.shape ? 0.5 : 0);
/** The point of it that is nearest: the same point when that is inside. */
export function nearest(b: Body, p: Vec): Vec {
  const off = gap(b, p.x, p.y);
  if (off <= 0) return { x: p.x, y: p.y };
  if (!b.shape) { const k = TRUNK / (off + TRUNK); return { x: b.x + (p.x - b.x) * k, y: b.y + (p.y - b.y) * k }; }
  let best: Pt = [0, 0], least = Infinity;
  b.shape.edge.forEach((q, i, all) => { const at = nearestOn(q, all[(i + 1) % all.length], [p.x - b.x, p.y - b.y]), d = Math.hypot(at[0] + b.x - p.x, at[1] + b.y - p.y); if (d < least) (least = d), (best = at); });
  return { x: b.x + best[0], y: b.y + best[1] };
}
/** Whether it is closer than `by` px to the way from one point straight to another. */
export function onWay(b: Body, p: Vec, q: Vec, by: number): boolean {
  const near = (x: number, y: number) => { const [u, v] = nearestOn([p.x, p.y], [q.x, q.y], [x, y]); return Math.hypot(u - x, v - y); };
  if (!b.shape) return near(b.x, b.y) - TRUNK < by;
  // From the middle of the way most of them are known already.
  const half = Math.hypot(q.x - p.x, q.y - p.y) / 2, mid = gap(b, (p.x + q.x) / 2, (p.y + q.y) / 2, half + by);
  if (mid < by || mid >= half + by) return mid < by;
  return gap(b, p.x, p.y, by) < by || gap(b, q.x, q.y, by) < by || b.shape.edge.some(([x, y]) => near(b.x + x, b.y + y) < by) || crosses(b, p, q);
}
function crosses({ x, y, shape }: Body, p: Vec, q: Vec) {
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0;
  return shape!.edge.some(([u, v], i, all) => {
    const [s, t] = all[(i + 1) % all.length], ax = x + u, ay = y + v, bx = x + s, by = y + t;
    return side(p.x, p.y, q.x, q.y, ax, ay) !== side(p.x, p.y, q.x, q.y, bx, by) && side(ax, ay, bx, by, p.x, p.y) !== side(ax, ay, bx, by, q.x, q.y);
  });
}
/** How far two are from each other, and under 0 how deep they stand in each other. From `far` on it is only known to be as much. */
export function apart(a: Body, b: Body, far = Infinity): number {
  if (!a.shape) return gap(b, a.x, a.y) - TRUNK;
  if (!b.shape) return gap(a, b.x, b.y) - TRUNK;
  const [l, t, r, d] = a.shape.box, [l2, t2, r2, d2] = b.shape.box, x = b.x - a.x, y = b.y - a.y, out = Math.max(l2 + x - r, l - r2 - x, t2 + y - d, t - d2 - y);
  if (out >= far) return out;
  let least = Infinity;
  const along = ({ x, y, shape }: Body, to: Body) => shape!.edge.forEach(([u, v], i, all) => {
    const [s, t] = all[(i + 1) % all.length], n = Math.max(1, Math.ceil(Math.hypot(s - u, t - v) / 2));
    for (let k = 0; k < n; k++) least = Math.min(least, gap(to, x + u + (s - u) * k / n, y + v + (t - v) * k / n, least));
  });
  along(a, b), along(b, a);
  return least;
}
/** Whether any of its ground lies in this square, or on its edge. */
function lies({ x, y, shape }: Body, l: number, t: number, r: number, b: number): boolean {
  if (!shape) return Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b)) < TRUNK;
  // From its middle most of them are known already.
  const half = Math.min(r - l, b - t) / 2, mid = gap({ x, y, shape }, (l + r) / 2, (t + b) / 2);
  if (mid < half || mid > half * 1.5) return mid < half;
  const enters = ([ax, ay]: Pt, [bx, by]: Pt) => {
    let from = 0, to = 1;
    for (const [p, q] of [[ax - bx, ax + x - l], [bx - ax, r - ax - x], [ay - by, ay + y - t], [by - ay, b - ay - y]]) { if (!p) { if (q < 0) return false; } else if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p); }
    return from <= to;
  };
  return shape.edge.some((p, i, all) => enters(p, all[(i + 1) % all.length]));
}
/** The tiles it covers, also in part. With `more` those it comes that close to as well, in px. */
export function eachTile(b: Body, more: number, visit: (x: number, y: number) => void) {
  const [l, t, r, d] = b.shape?.box ?? [-TRUNK, -TRUNK, TRUNK, TRUNK], by = more || -0.05; // along its edge is not on it
  for (let y = Math.floor((b.y + t - by) / TILE); y <= Math.floor((b.y + d + by) / TILE); y++) for (let x = Math.floor((b.x + l - by) / TILE); x <= Math.floor((b.x + r + by) / TILE); x++)
    if (lies(b, x * TILE - by, y * TILE - by, (x + 1) * TILE + by, (y + 1) * TILE + by)) visit(x, y);
}

/** The feet of the squad and of dogs are round to a shape, so a doorway is as wide whichever way a building faces: this far
 * from their middle, which lies that far up from where they stand on both axes. A look or a bite has none (`w` near 0). */
const SOLE = 3, UP = 1.5;
/** How much room there is between a shape and the feet of someone who stands at `p`. Under 0 there is none. */
export function feetGap(b: Body, p: Vec, w = 12, far = Infinity): number { const k = Math.min(1, w / 8); return gap(b, p.x - UP * k, p.y - UP * k, far + SOLE * k) - SOLE * k; }
/** The middle of those feet. */
export const soleOf = (p: Vec): Vec => ({ x: p.x - UP, y: p.y - UP });
export const FEET = SOLE;
