// Turned pictures. A thing in a level can be turned round its foot, in whole degrees with the clock as it is seen on screen.
// What it blocks turns along with the picture: the same spots of the drawing stay solid. No Phaser.

export type Pt = readonly [x: number, y: number];
/** Left, top, right, bottom. */
export type Rect4 = [number, number, number, number];

/** -179 to 180, and 0 for anything that is no angle. */
export const readTurn = (n: unknown): number => { if (typeof n !== 'number' || !Number.isFinite(n)) return 0; const d = ((Math.round(n) % 360) + 360) % 360; return d > 180 ? d - 360 : d; };

const sines = (deg: number) => (deg % 90 ? [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)] : [[1, 0], [0, 1], [-1, 0], [0, -1]][(((deg / 90) % 4) + 4) % 4]);
/** A place on screen, seen from the foot, after the turn. */
export function turned(p: Pt, deg = 0): Pt { if (!deg) return p; const [c, s] = sines(deg); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
/** The same for a place on the ground, in world px from the foot. */
export function onGround([x, y]: Pt, deg = 0): Pt {
  if (!deg) return [x, y];
  const [a, b] = turned([x - y, (x + y) / 2], deg);
  return [b + a / 2, b - a / 2];
}
/** What a rectangle takes up after the turn. */
export function boxOf([l, t, r, b]: readonly number[], deg = 0): Rect4 {
  if (!deg) return [l, t, r, b];
  const all = [turned([l, t], deg), turned([r, t], deg), turned([r, b], deg), turned([l, b], deg)], x = all.map((p) => p[0]), y = all.map((p) => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
/** What a picture in the editor's list takes up round its anchor, in px of the level. */
export const roundFoot = ({ ox, oy, scale, flip, turn, cut: { w, h } }: { ox: number; oy: number; scale: number; flip?: boolean; turn?: number; cut: { w: number; h: number } }) => { const l = (flip ? ox - w : -ox) * scale, t = -oy * scale; return boxOf([l, t, l + w * scale, t + h * scale], turn); };
/** Where a picture shows round its foot, before it is turned. */
export const framed = ({ anchor: [x, y], bounds: [l, t, r, b] }: { anchor: readonly number[]; bounds: readonly number[] }, flip = false): Rect4 => (flip ? [x - r, t - y, x - l, b - y] : [l - x, t - y, r - x, b - y]);

const NEAR = 9.5; // px between two circles that nobody gets through
const known = new WeakMap<object, Map<string, Pt[]>>();
/** The middles of the circles it blocks, in world px from the foot. Where the turn pulls two apart, one more goes in between. */
export function solidOf(all: readonly (readonly number[])[], flip = false, deg = 0): readonly Pt[] {
  const plain = () => all.map(([p, q]): Pt => (flip ? [q, p] : [p, q]));
  if (!deg) return plain();
  let its = known.get(all);
  if (!its) known.set(all, (its = new Map()));
  let out = its.get(`${flip}${deg}`);
  if (out) return out;
  const was = plain(), far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  out = was.map((p) => onGround(p, deg));
  const n = out.length, add = (p: Pt) => { if (out!.every((o) => far(o, p) > 3)) out!.push(p); };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (far(was[i], was[j]) <= NEAR && far(out[i], out[j]) > NEAR) add([(out[i][0] + out[j][0]) / 2, (out[i][1] + out[j][1]) / 2]);
  if (its.size > 40) its.clear();
  its.set(`${flip}${deg}`, out);
  return out;
}
