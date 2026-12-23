// Which parts of a picture are drawn over everyone who walks there, and which under them: the beam of a gate, the roof over a
// porch, the floor of a hut. They are shapes like those that block, but flat on the picture, in px from its top left corner.
// Whatever no shape says anything about goes in front of and behind the squad by where it stands, as always. No screen.

import { inside, outlineOf, type Solid } from './shapes';

export const SIDES = ['over', 'under'] as const;
export type Side = (typeof SIDES)[number];
export interface Mask { as: Side; shape: Solid }
/** How far a shape may reach round the picture, in px. */
export const REACH = [-32, 288] as const;
/** The layers a picture is drawn in. `rest` is what no shape is about. */
export type Layer = 'rest' | Side;

const known = new WeakMap<readonly Mask[], Uint8Array>(); // they are never changed, only replaced
/** What each px of the picture is: 0 as always, 1 over the squad, 2 under it. Of two shapes on one spot the last one counts. */
export function maskOf(all: readonly Mask[], [w, h]: readonly [number, number]): Uint8Array {
  let out = known.get(all);
  if (out) return out;
  known.set(all, (out = new Uint8Array(w * h)));
  for (const { as, shape } of all) {
    const line = outlineOf(shape), side = (k: 0 | 1, most: number) => { const n = line.map((p) => p[k]); return [Math.max(0, Math.floor(Math.min(...n))), Math.min(most, Math.ceil(Math.max(...n)))]; }, [l, r] = side(0, w), [t, b] = side(1, h);
    for (let y = t; y < b; y++) for (let x = l; x < r; x++) if (inside(line, [x + 0.5, y + 0.5])) out[y * w + x] = as === 'over' ? 1 : 2;
  }
  return out;
}
/** The lowest row of the picture that is drawn over the squad, plus one. */
export function lowestOver(all: readonly Mask[], [w, h]: readonly [number, number]): number | undefined { const last = maskOf(all, [w, h]).lastIndexOf(1); return last < 0 ? undefined : Math.floor(last / w) + 1; }
export const has = (all: readonly Mask[], frame: readonly [number, number], as: Side) => maskOf(all, frame).includes(as === 'over' ? 1 : 2);
