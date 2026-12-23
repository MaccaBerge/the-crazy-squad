// What covers what among the plants. Small plants lie under everyone who walks, so they are drawn before all that stands. That
// also put them under the roots of a stump they grow in front of. Those few move up, to just over what they grow in front of,
// and no further: whoever walks there is still drawn over them. No Phaser.

import type { Flora } from './pack';
import { POSE_PAD } from './poses';

export interface Grown {
  a: Flora;
  x: number; // its foot on screen, in level px
  y: number;
  z: number; // how high the ground is under it
  flip?: boolean;
  span?: readonly [number, number]; // only this part of it, from the left to the right
  down?: number; // px: how much nearer the ground under that part is than its foot
  key: number; // where it comes in the drawing order
}
interface Spot { key: number; foot: number; left: number; right: number; top: number; bottom: number }

const CELL = 48, OVER = 1e-4; // far less than between two things that stand on one tile

/** The drawing order of each, in the order given. Things that stand keep theirs. */
export function layered(all: readonly Grown[]): number[] {
  const keys = all.map((g) => g.key), cells = new Map<string, Spot[]>();
  const spots = all.map(({ a, x, y, z, flip, span = [-Infinity, Infinity], down = 0, key }): Spot => {
    const [l, t, r, b] = a.bounds, left = x + (flip ? a.anchor[0] - r : l - a.anchor[0]);
    return { key, foot: y + z + down, left: Math.max(span[0], left - POSE_PAD), right: Math.min(span[1], left + r - l + POSE_PAD), top: y + t - a.anchor[1], bottom: y + b - a.anchor[1] };
  });
  const each = (s: Spot, visit: (cell: string) => void) => {
    for (let i = Math.floor(s.left / CELL); i <= Math.floor(s.right / CELL); i++) for (let j = Math.floor(s.top / CELL); j <= Math.floor(s.bottom / CELL); j++) visit(`${i},${j}`);
  };
  const seen = (s: Spot) => each(s, (c) => { const on = cells.get(c); if (on) on.push(s); else cells.set(c, [s]); });
  const low = (i: number) => all[i].a.layer === 'ground';
  spots.forEach((s, i) => { if (!low(i)) seen(s); });
  // From the back, so a plant that moved up takes along the ones in front of it.
  for (const i of spots.map((_, i) => i).filter(low).sort((p, q) => spots[p].foot - spots[q].foot)) {
    const s = spots[i];
    each(s, (c) => {
      for (const o of cells.get(c) ?? []) if (o.foot < s.foot && o.key >= s.key && o.left < s.right && o.right > s.left && o.top < s.bottom && o.bottom > s.top) s.key = o.key + OVER;
    });
    if (s.key !== keys[i]) (keys[i] = s.key), seen(s);
  }
  return keys;
}
