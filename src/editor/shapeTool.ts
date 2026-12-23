// Working on the shapes that block, in the asset library: what lies under the pointer, what a drag makes of it, and the
// ready-made ones. No screen, so it has tests. artDialog.ts does what comes out of it, and artScene.ts draws it.

import { POINTS, boundsIn, FAR, frameOf, isBox, isDrawn, isRound, inside, lineOf, middleOf, nearestOn, outlineOf, reframed, spin, turnOf, type Box, type Drawn, type Point, type Solid } from '../library/shapes';
import { REACH } from '../library/mask';
import type { Pixels } from '../library/picture';

type P = readonly [number, number];
const swap = (all: readonly Point[], n: number, out: number, ...by: Point[]) => [...all.slice(0, n), ...by, ...all.slice(n + out)];
/** What can be taken hold of: the handle that turns it, a corner or a side of a block or a round, a point, a place on the line for a new point, or all of it. */
export type Grip =
  | { on: 'corner'; i: number; x: 0 | 2; y: 1 | 3 }
  | { on: 'side'; i: number; k: 0 | 1 | 2 | 3 }
  | { on: 'point'; i: number; n: number }
  | { on: 'line'; i: number; n: number; at: P }
  | { on: 'turn'; i: number }
  | { on: 'body'; i: number };

/** Where shapes lie: on the ground, in tiles from the foot, or flat on the picture, in px from its corner. `far`: px on the
 * picture between two of its places. `body`, `point`, `even`, `fine`: the steps things go in. `least`: how thin a shape can get. */
export interface Plane { far: (a: P, b: P) => number; lo: number; hi: number; body: number; point: number; even: number; fine: number; least: number }
export const GROUND: Plane = { far: (a, b) => Math.hypot((a[0] - b[0] - a[1] + b[1]) * 16, (a[0] - b[0] + a[1] - b[1]) * 8), lo: -FAR, hi: FAR, body: 0.1, point: 0.05, even: 0.5, fine: 0.01, least: 0.2 };
export const PICTURE: Plane = { far: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), lo: REACH[0], hi: REACH[1], body: 1, point: 1, even: 8, fine: 0.25, least: 2 };
const CORNERS = [[0, 1], [2, 1], [2, 3], [0, 3]] as const;
export const cornersOf = (b: Box): P[] => CORNERS.map(([x, y]) => [b[x], b[y]]);
/** The middle of each side: x from, y from, x to, y to. */
export const sidesOf = (b: Box): P[] => { const [x, y] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return [[b[0], y], [x, b[1]], [b[2], y], [x, b[3]]]; };
/** The box round a shape, turned as it is: its corners, the middles of its sides, and the handle beside it that turns it. `by`:
 * how far a drawn one is being turned. `near`: px on the picture that are close to the pointer. */
export function boxRound(s: Solid, near: number, by = 0, plane = GROUND): { corners: P[]; sides: P[]; stem: P; handle: P } {
  const b = isDrawn(s) ? boundsIn(outlineOf(s)) : frameOf(s), mid = middleOf(b), deg = isDrawn(s) ? by : turnOf(s), to = (p: P) => spin(p, mid, deg);
  const stem: P = [mid[0], b[1]], way = spin([0, -1], [0, 0], deg), long = (2.6 * near) / plane.far(way, [0, 0]), [x, y] = to(stem);
  return { corners: cornersOf(b).map(to), sides: sidesOf(b).map(to), stem: [x, y], handle: [x + way[0] * long, y + way[1] * long] };
}
export const pointsOf = (s: Drawn): P[] => s.points.map(([x, y]) => [x, y]);

/** The nearest place on the line of a drawn shape, and the point it comes after. */
function onLine(s: Drawn, p: P, { far }: Plane): { n: number; at: P; off: number } {
  const line = lineOf(s), marks = pointsOf(s).map(([x, y]) => line.findIndex((q) => q[0] === x && q[1] === y)), closed = s.wide === undefined;
  let best = { n: 0, at: line[0], off: Infinity };
  for (let k = 0; k < line.length - (closed ? 0 : 1); k++) { const at = nearestOn(line[k], line[(k + 1) % line.length], p), off = far(at, p); if (off < best.off) best = { n: marks.filter((m) => m <= k).length - 1, at, off }; }
  return best;
}
const hit = (s: Solid, p: P) => inside(outlineOf(s), p);

/** What is under the pointer. The one that is picked comes first, and only that one has corners and points to take. */
export function gripAt(all: readonly Solid[], pick: number, p: P, near: number, plane = GROUND): Grip | undefined {
  const { far } = plane, s = all[pick], close = (them: P[]) => { const offs = them.map((q) => far(q, p)), k = offs.indexOf(Math.min(...offs)); return offs[k] < near ? k : -1; };
  const round = s && boxRound(s, near, 0, plane);
  if (round && far(round.handle, p) < near) return { on: 'turn', i: pick };
  if (s && isDrawn(s)) {
    const n = close(pointsOf(s));
    if (n >= 0) return { on: 'point', i: pick, n };
    const line = onLine(s, p, plane);
    // The line of a wall is its middle, so most of a thin wall is for moving it: only right on the line it takes a new point.
    if (line.off < near * (s.wide === undefined ? 0.6 : 0.35) && s.points.length < POINTS) return { on: 'line', i: pick, n: line.n, at: line.at };
  } else if (s) {
    const k = close(round!.corners);
    if (k >= 0) return { on: 'corner', i: pick, x: CORNERS[k][0], y: CORNERS[k][1] };
    const side = close(round!.sides);
    if (side >= 0) return { on: 'side', i: pick, k: side as 0 };
  }
  const i = s && hit(s, p) ? pick : all.reduce((last, o, k) => (hit(o, p) || (isDrawn(o) && onLine(o, p, plane).off < near * 0.6) ? k : last), -1);
  return i >= 0 ? { on: 'body', i } : undefined;
}

const snap = (n: number, by: number, { lo, hi }: Plane) => Math.max(lo, Math.min(hi, Math.round(n / by) * by)), tidy = (n: number) => Math.round(n * 100) / 100 || 0;
/** Moved as far as it can go. */
export function shifted(s: Solid, by: P, step?: number, plane = GROUND): Solid {
  step ??= plane.body;
  const b = isDrawn(s) ? boundsIn(pointsOf(s)) : frameOf(s), [dx, dy] = [0, 1].map((k) => Math.max(plane.lo - b[k], Math.min(plane.hi - b[k + 2], tidy(Math.round(by[k] / step!) * step!))));
  if (isDrawn(s)) return { ...s, points: s.points.map(([x, y, ...r]) => [tidy(x + dx), tidy(y + dy), ...r] as Point) };
  const to = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy].map(tidy) as Box;
  return reframed(s, to);
}
/** Turned so many degrees more. A drawn one keeps its points, so it is turned round its middle and stays drawn. */
export function turnedBy(s: Solid, deg: number, { lo, hi } = GROUND): Solid {
  if (!isDrawn(s)) return reframed(s, frameOf(s), turnOf(s) + deg);
  const mid = middleOf(boundsIn(outlineOf(s))), points = s.points.map(([x, y, ...r]) => { const [u, v] = spin([x, y], mid, deg); return [tidy(u), tidy(v), ...r] as Point; });
  return points.some(([x, y]) => Math.min(x, y) < lo || Math.max(x, y) > hi) ? s : { ...s, points };
}
/** How far the pointer went round the middle of a shape, in the steps that turning goes in. */
export function turnTo(s: Solid, from: P, to: P, pace?: Pace): number {
  const [u, v] = middleOf(isDrawn(s) ? boundsIn(outlineOf(s)) : frameOf(s)), at = ([x, y]: P) => Math.atan2(y - v, x - u), step = pace === 'even' ? 45 : pace === 'fine' ? 1 : 5, was = turnOf(s);
  return Math.round((was + ((at(to) - at(from)) * 180) / Math.PI) / step) * step - was;
}
/** How far it goes at a time: even lines up with half tiles, and fine is as fine as it is saved. */
export type Pace = 'even' | 'fine' | undefined;
const stepOf = (pace: Pace, usual: 'body' | 'point', plane: Plane) => plane[pace ?? usual];
/** What a shape becomes when what is held goes from one place on the ground to another. */
export function dragged(s: Solid, g: Grip, from: P, to: P, pace?: Pace, plane = GROUND): Solid {
  if (g.on === 'body') return shifted(s, [to[0] - from[0], to[1] - from[1]], stepOf(pace, 'body', plane), plane);
  if (g.on === 'turn') return turnedBy(s, turnTo(s, from, to, pace), plane);
  if (isDrawn(s)) {
    if (g.on === 'line') return dragged({ ...s, points: swap(s.points, g.n + 1, 0, [tidy(g.at[0]), tidy(g.at[1]), ...(s.points[g.n][2] ? [1] : [])] as Point) }, { on: 'point', i: g.i, n: g.n + 1 }, from, to, pace, plane);
    if (g.on !== 'point') return s;
    const [x, y, ...r] = s.points[g.n], step = stepOf(pace, 'point', plane);
    return { ...s, points: swap(s.points, g.n, 1, [tidy(snap(x + to[0] - from[0], step, plane)), tidy(snap(y + to[1] - from[1], step, plane)), ...r] as Point) };
  }
  const b = [...frameOf(s)] as Box, step = stepOf(pace, 'body', plane), { least } = plane, deg = turnOf(s);
  if (deg) {
    // Along its own sides, and the side across from what is held stays where it is.
    const by = spin([to[0] - from[0], to[1] - from[1]], [0, 0], -deg), was = middleOf(b);
    for (const k of g.on === 'corner' ? [g.x, g.y] : g.on === 'side' ? [g.k] : []) { const n = b[k] + Math.round(by[k % 2] / step) * step; b[k] = k < 2 ? Math.min(n, b[k + 2] - least) : Math.max(n, b[k - 2] + least); }
    const now = middleOf(b), mid = spin(now, was, deg), next = b.map((n, k) => tidy(n + mid[k % 2] - now[k % 2])) as Box;
    return next.some((n) => n < plane.lo || n > plane.hi) ? s : reframed(s, next);
  }
  for (const k of g.on === 'corner' ? [g.x, g.y] : g.on === 'side' ? [g.k] : []) { const n = snap(b[k] + to[k % 2] - from[k % 2], step, plane); b[k] = tidy(k < 2 ? Math.min(n, b[k + 2] - least) : Math.max(n, b[k - 2] + least)); }
  return reframed(s, b);
}
/** An arrow that goes round. */
export const TURNING = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g id="a"><path d="M18.5 8.5A7.5 7.5 0 1 0 19.5 13M19 4v5h-5" stroke="#241520" stroke-width="5"/><path d="M18.5 8.5A7.5 7.5 0 1 0 19.5 13M19 4v5h-5" stroke="#fff" stroke-width="2"/></g></svg>')}") 12 12, grab`;
/** The pointer that says what will happen. A flipped picture has its sides the other way round. */
export function cursorOf(g: Grip | undefined, flip: boolean, s?: Solid, plane = GROUND): string | undefined {
  if (!g) return;
  if (g.on === 'turn') return TURNING;
  if (s && (turnOf(s) || plane === PICTURE) && !isDrawn(s) && (g.on === 'corner' || g.on === 'side')) { // by the way it lies on screen
    const b = frameOf(s), mid = middleOf(b), [u, v] = spin(g.on === 'corner' ? [b[g.x], b[g.y]] : sidesOf(b)[g.k], mid, turnOf(s)), [i, j] = [u - mid[0], v - mid[1]], x = (plane === PICTURE ? i : (i - j) * 2) * (flip ? -1 : 1), y = plane === PICTURE ? j : i + j;
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 4) + 4) % 4];
  }
  if (g.on === 'corner') return (g.x === 0) === (g.y === 1) ? 'ns-resize' : 'ew-resize';
  if (g.on === 'side') return (g.k % 2 === 0) !== flip ? 'nwse-resize' : 'nesw-resize';
  return { point: 'pointer', line: 'copy', body: 'move' }[g.on];
}

/** The same shape as points, to go on from there. */
export function asPoints(s: Solid): Drawn {
  if (isDrawn(s)) return s;
  const b = frameOf(s), its = (all: P[]) => all.map((p) => spin(p, middleOf(b), turnOf(s))), sides = its(sidesOf(b));
  return { points: (isRound(s) ? sides : its(cornersOf(b))).map(([x, y]) => [tidy(x), tidy(y), ...(isRound(s) ? [1] : [])] as Point) };
}
/** Whether a point can go, and the shape is still one. */
export const canLose = (s: Drawn) => s.points.length > (s.wide === undefined ? 3 : 2);
export const without = (s: Drawn, n: number): Drawn => ({ ...s, points: swap(s.points, n, 1) });
export const rounded = (s: Drawn, n: number): Drawn => { const [x, y, r] = s.points[n]; return { ...s, points: swap(s.points, n, 1, r ? [x, y] : [x, y, 1]) }; };

export const READY = {
  block: ['Block', [-0.5, -0.5, 0.5, 0.5]],
  round: ['Round', { round: [-0.5, -0.5, 0.5, 0.5] }],
  triangle: ['Triangle', { points: [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]] }],
  bean: ['Soft shape', { points: [[-1, -0.6, 1], [0.4, -0.8, 1], [1, 0.2, 1], [0.1, 0.4, 1], [-0.5, 0.9, 1]] }],
  wall: ['Wall', { points: [[-1, 0], [1, 0]], wide: 0.3 }],
  bend: ['Bent wall', { points: [[-0.8, 0.8, 1], [-0.5, -0.5, 1], [0.8, -0.8, 1]], wide: 0.3 }],
  corner: ['Corner', { points: [[-0.8, 0.8], [-0.8, -0.8], [0.8, -0.8]], wide: 0.3 }],
  room: ['Open room', { points: [[-1, 1], [-1, -1], [1, -1], [1, 1]], wide: 0.3 }],
} as const satisfies Record<string, readonly [name: string, shape: unknown]>;
export type Ready = keyof typeof READY;
/** A ready-made one: round the foot when it is the first, or else beside the last one. */
export function made(kind: Ready, all: readonly Solid[]): Solid {
  const s = structuredClone(READY[kind][1]) as unknown as Solid, last = all.at(-1);
  if (!last) return s;
  const b = boundsIn(outlineOf(last)), own = boundsIn(outlineOf(s));
  return shifted(s, [b[2] + 0.3 - own[0], (b[1] + b[3]) / 2]);
}
/** The ready-made ones for the picture, about `size` px, round this place. */
export const FLAT = ['block', 'round', 'triangle', 'bean'] as const satisfies readonly Ready[];
export function madeOn(kind: (typeof FLAT)[number], [x, y]: P, size: number): Solid {
  const s = structuredClone(READY[kind][1]) as unknown as Solid, b = boundsIn(outlineOf(s)), k = size / Math.max(b[2] - b[0], b[3] - b[1]), [u, v] = middleOf(b), at = (n: number, to: number, from: number) => Math.round((n - from) * k + to);
  if (isDrawn(s)) return { points: s.points.map(([a, c, ...r]) => [at(a, x, u), at(c, y, v), ...r] as Point) };
  const f = frameOf(s);
  return reframed(s, [at(f[0], x, u), at(f[1], y, v), at(f[2], x, u), at(f[3], y, v)]);
}
/** A short name for what it is. */
export const nameOf = (s: Solid) => (isDrawn(s) ? (s.wide === undefined ? 'Area' : 'Wall') : isRound(s) ? 'Round' : 'Block');

/** A round where the drawing meets the ground, by how wide it is down there. */
export function fitTo({ w, h, px }: Pixels, wide: number, foot: P): Solid | undefined {
  const span = (y: number): P | undefined => { let l = -1, r = -1; for (let x = 0; x < Math.min(w, wide); x++) if (px[(y * w + x) * 4 + 3] > 127) (l = l < 0 ? x : l), (r = x + 1); return l < 0 ? undefined : [l, r]; };
  let low = h - 1;
  while (low >= 0 && !span(low)) low--;
  if (low < 0) return;
  // A round on the ground is twice as wide as it is high, so it is widest a quarter of that above its lowest px.
  let up = 0, at = span(low)!;
  for (; low - up >= 0; up++) { const s = span(low - up); if (!s) break; if (s[1] - s[0] > at[1] - at[0]) at = s; if (at[1] - at[0] < 4 * (up + 1)) break; }
  const half = Math.max(0.15, Math.min(3, (at[1] - at[0]) / 2 / (16 * Math.SQRT2))), x = (at[0] + at[1]) / 2 - foot[0], y = low + 1 - (at[1] - at[0]) / 4 - foot[1], mid = [(y + x / 2) / 16, (y - x / 2) / 16].map((n) => Math.max(half - FAR, Math.min(FAR - half, n)));
  return { round: [mid[0] - half, mid[1] - half, mid[0] + half, mid[1] + half].map((n) => Math.round(n * 10) / 10 || 0) as Box };
}
