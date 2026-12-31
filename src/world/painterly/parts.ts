// How a plant, a stone or something from the asset library is put on the screen: where, and what it is drawn before and after.
// The game and the level editor both ask here. No Phaser.

import { shapesOf } from '../../library/extras';
import { around, blocksIn } from '../../library/shapes';
import { cutIn, has, lowestOver, type Layer } from '../../library/mask';
import { TILE } from '../constants';
import { project, sortKey, STEP, surfaceZ, tileAt, type IsoGrid } from '../iso';
import type { Flora } from './pack';
import { placed, type Planted } from './place';
import { POSE_PAD } from './poses';
import { boxOf, framed, onGround, turned } from './turn';
import { reach, roomOf, type Room } from './within';

/** Flat ground lies under everything, small plants just over it, and what lies on the ground in between. */
export const SMALL = -1e6, LYING = SMALL - 1e5;
/** A standing column of the picture. `from`, `to`: px in its cell on the sheet of poses; `ox`: px from its left edge to the foot, as it is drawn. `down`: how much nearer the ground under it is, in px on the screen. */
export interface Part { key: number; from: number; to: number; ox: number; down: number; /** Only these px of the picture, when some of them are always over or under the squad. */ layer?: Layer }
export interface Put { x: number; y: number; z: number; root: { x: number; y: number }; parts: Part[]; /** The ground it takes up, when one can walk into it. */ room?: Room }

const SLICE = 8, LONG = 0.8; // px a slice; tiles longer one way than the other

/**
 * One depth is right for what is about as long as it is wide. A long wall has someone in front of its one end and behind its
 * other at the same time, so it is cut into columns, each as deep as the ground it stands on there. So is
 * what is solid in several places, such as a tent with an open side.
 */
export function put(grid: IsoGrid, a: Flora, t: Planted): Put {
  if (a.card?.floor) return entered(grid, a, t);
  const all = stood(grid, a, t), m = a.card?.mask;
  if (!m) return all;
  const { x, y } = all.root, frame = a.card!.frame, w = a.w + 2 * POSE_PAD, foot = a.anchor[0] + POSE_PAD, part = (key: number, layer: Layer, down = 0): Part => ({ key, from: 0, to: w, down, ox: t.flip ? w - foot : foot, layer }), parts = all.parts.map((p): Part => ({ ...p, layer: 'rest' }));
  if (has(m, frame, 'under')) parts.unshift(part(lyingKey(grid, t, all), 'under'));
  const low = lowestOver(m, frame);
  if (low !== undefined) {
    // Over everyone whose head can reach it, and still under a tree that stands well in front of it.
    const [, , , b] = boxOf(framed({ anchor: a.anchor, bounds: [0, 0, a.w, low] }, t.flip), t.turn), down = Math.max(0, b + HEAD);
    parts.push(part(Math.max(sortKey(x + down + TILE / 2, y + down + TILE / 2, all.z), ...parts.map((p) => p.key + 0.01)), 'over', down));
  }
  return { ...all, parts };
}
/**
 * What one can walk into: the layer behind whoever is inside stands along its far edge, and the one in front of them along its
 * near edge, column by column. So what is beside it, before it or behind it sorts with it too.
 */
function entered(grid: IsoGrid, a: Flora, t: Planted): Put {
  const p = placed(a, t), z = surfaceZ(grid, p.x, p.y), at = project(p.x, p.y, z), w = a.w + 2 * POSE_PAD, foot = a.anchor[0] + POSE_PAD, card = a.card!;
  const root = { x: p.x, y: p.y }, room = roomOf(card.floor!, shapesOf(card), root, t.flip, t.turn), back: Part[] = [], front: Part[] = [], layers = cutIn(card);
  for (let from = foot % SLICE - SLICE; from < w; from += SLICE) {
    const l = Math.max(0, from), r = Math.min(w, from + SLICE);
    if (r <= l) continue;
    const [across] = turned([((l + r) / 2 - foot) * (t.flip ? -1 : 1), 0], t.turn), { far, near } = reach(room, p.x - p.y + across), deep = ([x, y]: readonly [number, number]) => sortKey(x, y, z);
    const part = (key: number, [x, y]: readonly [number, number], layer?: Layer): Part => ({ key, from: l, to: r, ox: t.flip ? r - foot : foot - l, down: (x + y - p.x - p.y) / 2, layer });
    const behind = deep(far);
    if (layers.includes('under')) back.push(part(behind, far, 'under'));
    if (!layers.length || layers.includes('over')) front.push(part(Math.max(deep(near), behind + 1), near, layers.length ? 'over' : undefined));
  }
  return { x: Math.round(at.x), y: Math.round(at.y), z, root, parts: [...back, ...front], room };
}
const HEAD = 30; // px on the screen from the feet to over the head of the tallest
/** Under everyone, and over the ground it lies on. */
const lyingKey = (grid: IsoGrid, t: Planted, { root: { x, y }, z }: Put, small = false) => { const high = tileAt(grid, t.x, t.y)?.h ?? 0; return high ? sortKey((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, z - STEP) + (small ? 0.5 : 0.4) + (x + y) * 1e-6 : (small ? SMALL : LYING) + x + y; };
function stood(grid: IsoGrid, a: Flora, t: Planted): Put {
  const p = placed(a, t), z = surfaceZ(grid, p.x, p.y), at = project(p.x, p.y, z), w = a.w + 2 * POSE_PAD, foot = a.anchor[0] + POSE_PAD;
  const spot = { x: Math.round(at.x), y: Math.round(at.y), z, root: { x: p.x, y: p.y } }, part = (key: number, from = 0, to = w, down = 0): Part => ({ key, from, to, down, ox: t.flip ? to - foot : foot - from });
  if (a.layer === 'ground') return { ...spot, parts: [part(lyingKey(grid, t, { ...spot, parts: [] }, !a.card?.lies))] };
  const shapes = a.card ? shapesOf(a.card) : [], [first] = [around(shapes)].map((b) => b.map((n) => n * TILE));
  if (!shapes.length || (shapes.length === 1 && Math.abs(first[2] - first[0] - first[3] + first[1]) < LONG * TILE && Math.hypot(first[0] + first[2], first[1] + first[3]) < LONG * TILE)) return { ...spot, parts: [part(sortKey(p.x, p.y, z))] };
  const boxes = shapes.flatMap(blocksIn).map(([l, u, r, d]) => (t.flip ? [u, l, d, r] : [l, u, r, d]).map((n) => n * TILE)), parts: Part[] = [];
  for (let from = foot % SLICE - SLICE; from < w; from += SLICE) {
    const l = Math.max(0, from), r = Math.min(w, from + SLICE);
    if (r <= l) continue;
    // Where the ground under this column is solid, nearest to whoever looks. Beside all of it: the end that is closest, and of
    // two as close the one behind, so nobody goes under what is only drawn there.
    const line = ((l + r) / 2 - foot) * (t.flip ? -1 : 1); // x - y on the ground
    let best = { off: Infinity, x: 0, y: 0 };
    for (const [x0, y0, x1, y1] of boxes) {
      const across = Math.max(x0 - y1, Math.min(x1 - y0, line)), x = (Math.max(x0, across + y0) + Math.min(x1, across + y1)) / 2, off = Math.abs(line - across), y = x - across;
      if (off < best.off - 0.01 || (off < best.off + 0.01 && (x + y > best.x + best.y) === off < 0.01)) best = { off, x, y };
    }
    const [bx, by] = onGround([best.x, best.y], t.turn); // the drawing and the ground it stands on turn together
    parts.push(part(sortKey(p.x + bx, p.y + by, z), l, r, (bx + by) / 2));
  }
  return { ...spot, parts };
}

/** Px to each side that its crown keeps snow off the ground. */
export const crownOf = (a: Flora) => (a.canopy ? Math.round((a.bounds[2] - a.bounds[0]) * 0.5) : undefined);
/** Px to each side that it stops the wind at the ground: a trunk, a bush, a rock, a house. */
export const stopsOf = (a: Flora) => (a.canopy ? 9 : a.layer === 'ground' || a.category === 'detail' || a.card?.floor || a.anchor[1] - a.bounds[1] < 10 ? undefined : Math.min(44, Math.round((a.bounds[2] - a.bounds[0]) * 0.42)));
/** Throws a shadow on the ground: trees, and posts and lamps and the like. A house would throw one from its middle. */
export const casts = (a: Flora) => (a.card?.shadow ? a.card.shadow.size > 0 : a.canopy || (!!a.card && a.layer !== 'ground' && a.anchor[1] - a.bounds[1] > 16 && Math.max(...a.card.blocks) <= 1.2));
