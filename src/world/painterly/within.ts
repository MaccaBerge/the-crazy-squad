// Things with a floor: a cave, a hut, a gate. Whether someone is in front of one, in it or behind it goes by where their feet
// are on the ground, and never by the picture. The picture comes in two layers: what is behind whoever is inside, and what is
// in front of them. The game and the level editor both ask here. No Phaser.

import { outlineOf, inside, type Solid } from '../../library/shapes';
import type { Layer } from '../../library/mask';
import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { onGround, type Pt } from './turn';

/** The ground a thing takes up in a level, in world px. */
export interface Room { floor: readonly (readonly Pt[])[]; /** The floor and all that blocks. */ all: readonly (readonly Pt[])[]; left: number; right: number }
export type Where = 'inside' | 'front' | 'behind';

export function roomOf(floor: readonly Solid[], solid: readonly Solid[], root: Vec, flip = false, turn = 0): Room {
  const lay = (s: Solid) => outlineOf(s).map(([x, y]) => { const [u, v] = onGround(flip ? [y * TILE, x * TILE] : [x * TILE, y * TILE], turn); return [root.x + u, root.y + v] as const; });
  const its = floor.map(lay), all = [...its, ...solid.map(lay)], across = all.flat().map(([x, y]) => x - y);
  return { floor: its, all, left: Math.min(...across), right: Math.max(...across) };
}

/** How much floor there is, in tiles. */
export const sizeOf = ({ floor }: Room) => floor.reduce((all, line) => all + Math.abs(line.reduce((s, [x, y], i) => { const [u, v] = line[(i + 1) % line.length]; return s + x * v - u * y; }, 0)) / 2 / TILE ** 2, 0);

/** The ground of a room along one upright line of the screen, from its far edge to its near one. `across`: x - y of that line. */
export function reach({ all, left, right }: Room, across: number): { far: Pt; near: Pt } {
  const at = Math.max(left + 0.01, Math.min(right - 0.01, across)); // beside all of it: the end that is closest
  let far = Infinity, near = -Infinity;
  for (const line of all) line.forEach(([x, y], i) => {
    const [u, v] = line[(i + 1) % line.length], a = x - y - at, b = u - v - at;
    if (a > 0 === b > 0) return;
    const k = a / (a - b), deep = x + y + (u + v - x - y) * k;
    (far = Math.min(far, deep)), (near = Math.max(near, deep));
  });
  if (far > near) far = near = all[0][0][0] + all[0][0][1]; // two parts with nothing between them there
  return { far: [(far + at) / 2, (far - at) / 2], near: [(near + at) / 2, (near - at) / 2] };
}

/** Where someone with their feet there is. */
export function whereIs(room: Room, { x, y }: Vec): Where {
  if (room.floor.some((f) => inside(f, [x, y]))) return 'inside';
  const { far, near } = reach(room, x - y);
  return x + y > (far[0] + far[1] + near[0] + near[1]) / 2 ? 'front' : 'behind';
}

/** A standing part of its picture, as far as it reaches on the screen. */
export interface Leaf { key: number; layer?: Layer; left: number; right: number }
const GAP = 0.2; // more than between someone and the shadow at their feet

/**
 * The place in the drawing order of someone who would have `key`, so that they are before, between or after the layers. Only the
 * parts they can touch on the screen count, so they stay where they are among everything else.
 */
export function between(where: Where, leaves: readonly Leaf[], [left, right]: readonly [number, number], key: number): number {
  let lo = -Infinity, hi = Infinity;
  for (const l of leaves) {
    if (l.right <= left || l.left >= right) continue;
    if (where === 'front' || (where === 'inside' && l.layer === 'under')) lo = Math.max(lo, l.key);
    else hi = Math.min(hi, l.key);
  }
  const order = key * 1e-8; // two who are moved to one place keep their order
  if (key > hi - GAP) key = hi - GAP + order;
  if (key < lo + GAP) key = Math.min(lo + GAP, (lo + Math.max(lo, hi)) / 2) + order;
  return key;
}
