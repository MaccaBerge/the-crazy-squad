// Which parts of a picture are drawn over everyone who walks there, and which under them: the beam of a gate, the roof over a
// porch, the floor of a hut. They are shapes like those that block, but flat on the picture, in px from its top left corner.
// Whatever no shape says anything about goes in front of and behind the squad by where it stands, as always.
// A thing with a floor is another matter: there the shapes only count for whoever is inside, and all else of it is in front of
// them (world/painterly/within.ts). No screen.

import { gap, shapeOf, FEET } from '../world/blocks';
import { boundsIn, inside, isBox, outlineOf, type Drawn, type Solid } from './shapes';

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

const whole = new WeakMap<readonly Mask[], readonly Mask[]>();
/** The shapes as they count for what is drawn: with a floor, all that nobody marked is over whoever is inside. Undefined: the picture is one. */
export function layersIn({ mask, floor, frame }: { mask?: readonly Mask[]; floor?: readonly Solid[]; frame: readonly [number, number] }): readonly Mask[] | undefined {
  if (!floor || !mask) return floor ? undefined : mask;
  let out = whole.get(mask);
  if (!out) whole.set(mask, (out = [{ as: 'over', shape: [0, 0, frame[0], frame[1]] }, ...mask]));
  return has(out, frame, 'under') ? out : undefined;
}
/** The layers its picture is cut into. */
export const cutIn = (c: { mask?: readonly Mask[]; floor?: readonly Solid[]; frame: readonly [number, number] }): Layer[] => { const m = layersIn(c); return m ? [...(c.floor ? [] : ['rest' as const]), ...SIDES.filter((s) => has(m, c.frame, s))] : []; };

/** Whether what blocks leaves no room to stand on the floor. */
export function shutIn(floor: readonly Solid[], solid: readonly Solid[]): boolean {
  const walls = solid.map((s) => ({ x: 0, y: 0, shape: shapeOf(s) }));
  return !floor.some((f) => { const line = outlineOf(f), [l, t, r, b] = boundsIn(line); for (let y = t + 0.1; y < b; y += 0.2) for (let x = l + 0.1; x < r; x += 0.2) if (inside(line, [x, y]) && walls.every((w) => gap(w, x * 16, y * 16) > FEET)) return true; return false; });
}

/** A floor to start from: all the ground between what blocks, out to its outer edges, so that a doorway belongs to it. */
export function floorFor(solid: readonly Solid[]): Solid {
  const all = solid.flatMap(outlineOf).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as const);
  if (!all.length) return [-1, -1, 1, 1];
  const box = boundsIn(all).map((n) => Math.max(-4, Math.min(4, n))) as [number, number, number, number], [l, t, r, b] = box;
  if ([[l, t], [r, t], [r, b], [l, b]].every(([x, y]) => all.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.05)) || solid.every(isBox)) return box;
  // The line round all of it, as a string would lie.
  const sorted = [...all].sort((p, q) => p[0] - q[0] || p[1] - q[1]), half = (from: typeof sorted) => { const out: (readonly [number, number])[] = []; for (const p of from) { while (out.length > 1) { const [a, c] = [out[out.length - 2], out[out.length - 1]]; if ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  let edge = [...half(sorted), ...half(sorted.reverse())];
  while (edge.length > 12) { // without the corner that says least
    const say = edge.map((p, i) => { const a = edge[(i + edge.length - 1) % edge.length], c = edge[(i + 1) % edge.length]; return Math.abs((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])); }), least = say.indexOf(Math.min(...say));
    edge = edge.filter((_, i) => i !== least);
  }
  return { points: edge.map(([x, y]) => [Math.max(-4, Math.min(4, x)), Math.max(-4, Math.min(4, y))]) } as Drawn;
}
