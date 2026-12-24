// The shapes that say which ground nobody walks through: blocks, rounds, areas drawn point by point, and walls along a line.
// Points can be rounded, and the line then bends through them. All in tiles from the foot: x towards the lower right, y towards
// the lower left. The game blocks by their outline (`outlineOf`, world/blocks.ts). No screen.

export type Point = [x: number, y: number, round?: 1];
/** From x, from y, to x, to y. */
export type Box = [number, number, number, number];
/** `turn`: whole degrees round its middle, on the ground, with the clock as it is seen on screen. */
export interface Round { round: Box; turn?: number }
/** A block that is turned. */
export interface Turned { block: Box; turn: number }
/** An area with these corners. With `wide` it is a wall of that thickness along them, and what is between them stays open. */
export interface Drawn { points: Point[]; wide?: number }
export type Solid = Box | Round | Turned | Drawn;
type P = readonly [number, number];

export const FAR = 4; // tiles from the foot
export const WIDE = [0.1, 2] as const, POINTS = 24;
export const isBox = (s: Solid): s is Box => Array.isArray(s);
export const isRound = (s: Solid): s is Round => 'round' in s;
export const isDrawn = (s: Solid): s is Drawn => 'points' in s;
type Framed = Exclude<Solid, Drawn>;
/** The block that a block or a round fills, before it is turned. */
export const frameOf = (s: Framed): Box => (isBox(s) ? s : isRound(s) ? s.round : s.block);
export const turnOf = (s: Solid): number => (isBox(s) || isDrawn(s) ? 0 : s.turn ?? 0);
/** The same kind of shape with another block or another turn. */
export function reframed(s: Framed, b: Box, turn = turnOf(s)): Solid {
  const d = ((Math.round(turn) % 360) + 360) % 360, to = d > 180 ? d - 360 : d;
  return isRound(s) ? { round: b, ...(to ? { turn: to } : {}) } : to ? { block: b, turn: to } : b;
}
export const middleOf = (b: Box): P => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** A place on the ground turned round another one. */
export function spin([x, y]: P, [u, v]: P, deg: number): P {
  if (!deg) return [x, y];
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), a = x - u, b = y - v;
  return [u + a * c - b * s, v + a * s + b * c];
}

const spot = (p: Point): P => [p[0], p[1]];
const BEND = 8; // pieces between two points of a bend
/** The line through the points, with its bends. */
export function lineOf({ points: all, wide }: Drawn): P[] {
  const n = all.length, closed = wide === undefined, out: P[] = [], at = (i: number) => (closed ? all[(i + n) % n] : all[Math.max(0, Math.min(n - 1, i))]);
  const unit = (a: P, b: P): P => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1), long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    out.push([a[0], a[1]]);
    if (!a[2] && !b[2]) continue;
    const u = unit(a[2] ? spot(at(i - 1)) : spot(a), spot(b)), v = unit(spot(a), spot(b[2] ? at(i + 2) : b));
    for (let k = 1; k < BEND; k++) {
      const t = k / BEND, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, (t3 - 2 * t2 + t) * long, 3 * t2 - 2 * t3, (t3 - t2) * long];
      out.push([0, 1].map((c) => h[0] * spot(a)[c] + h[1] * u[c] + h[2] * spot(b)[c] + h[3] * v[c]) as unknown as P);
    }
  }
  if (!closed) out.push([all[n - 1][0], all[n - 1][1]]);
  return out;
}
/** The edge all the way round it. */
export function outlineOf(s: Solid): P[] {
  if (isBox(s)) return [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]];
  if (!isDrawn(s) && turnOf(s)) { const b = frameOf(s), mid = middleOf(b); return outlineOf(isRound(s) ? { round: b } : b).map((p) => spin(p, mid, turnOf(s))); }
  if (isRound(s)) { const [a, b, c, d] = s.round; return Array.from({ length: 32 }, (_, i) => [(a + c) / 2 + Math.cos(i * Math.PI / 16) * (c - a) / 2, (b + d) / 2 + Math.sin(i * Math.PI / 16) * (d - b) / 2]); }
  if (!isDrawn(s)) return outlineOf(s.block);
  const line = lineOf(s);
  if (s.wide === undefined) return line;
  const half = s.wide / 2, side = (to: 1 | -1) => line.map((p, i): P => {
    const dirs = [[line[i - 1], p], [p, line[i + 1]]].flatMap(([a, b]) => { const d = a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0; return d ? [[-(b[1] - a[1]) / d, (b[0] - a[0]) / d]] : []; });
    if (!dirs.length) return [p[0], p[1]];
    const [x, y] = [0, 1].map((c) => dirs.reduce((sum, d) => sum + d[c], 0) / dirs.length), long = Math.max(0.5, Math.hypot(x, y)); // a sharp corner stays within twice the width
    return [p[0] + to * half * x / (long * long), p[1] + to * half * y / (long * long)];
  });
  return [...side(1), ...side(-1).reverse()];
}
export function inside(all: readonly P[], [x, y]: P): boolean {
  let on = false;
  for (let i = 0, j = all.length - 1; i < all.length; j = i++) if (all[i][1] > y !== all[j][1] > y && x < (all[j][0] - all[i][0]) * (y - all[i][1]) / (all[j][1] - all[i][1]) + all[i][0]) on = !on;
  return on;
}
/** The point of a straight piece that is nearest. */
export function nearestOn(a: P, b: P, p: P): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return [a[0] + dx * t, a[1] + dy * t];
}
const off = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const boundsIn = (all: readonly P[]): Box => (all.length ? [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))] : [0, 0, 0, 0]);
/** How far they go from the foot, each way. */
export const around = (all: readonly Solid[]): Box => boundsIn(all.flatMap(outlineOf));

// ---------- filled with small pieces, for the drawing order ----------

const TILE = 16, R = 5; // px: what the game's trunks measure
const CLOSE = 3; // px between circles along an edge, so that its edge comes out even
/** The middles of the circles that fill a block round the foot, in px. */
export function circles([w, h]: readonly number[], apart = 9): number[][] {
  if (!w || !h) return [];
  const along = (tiles: number) => { const free = Math.max(0, tiles * TILE / 2 - R), n = Math.ceil(2 * free / apart) + 1; return n < 2 ? [0] : Array.from({ length: n }, (_, i) => Math.round((2 * i / (n - 1) - 1) * free * 10) / 10); };
  return along(w).flatMap((x) => along(h).map((y) => [x, y]));
}
/** The same, and closer together along its sides. */
function smooth(size: readonly number[]): number[][] {
  const [fx, fy] = size.map((n) => Math.max(0, n * TILE / 2 - R)), side = ([x, y]: number[], by: number) => Math.abs(x) > fx - by || Math.abs(y) > fy - by;
  return [...circles(size, CLOSE).filter((p) => side(p, 0.1)), ...circles(size).filter((p) => !side(p, 0.1))];
}
/** The same for a wall: rows along its line, close enough that nobody gets between. */
function along(s: Drawn): number[][] {
  const line = lineOf(s).map(([x, y]) => [x * TILE, y * TILE] as const), free = Math.max(0, s.wide! * TILE / 2 - R), rows = Math.ceil(2 * free / 9) + 1, out: number[][] = [];
  const add = ([x, y]: P, [u, v]: P) => { for (let i = 0; i < rows; i++) { const k = rows < 2 ? 0 : (2 * i / (rows - 1) - 1) * free; out.push([x - v * k, y + u * k]); } };
  for (let i = 1, left = 0; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], long = off(a, b), dir: P = long ? [(b[0] - a[0]) / long, (b[1] - a[1]) / long] : [1, 0];
    let at = left;
    for (; at < long; at += CLOSE) add([a[0] + dir[0] * at, a[1] + dir[1] * at], dir);
    left = at - long;
    if (i === line.length - 1) add(b, dir);
  }
  return out;
}
/** The same for any area. The circles stay inside it where there is room for one, and lie along the middle where it is thinner. */
function filled(edge: readonly P[]): number[][] {
  const all = edge.map(([x, y]) => [x * TILE, y * TILE] as const), [l, t, r, b] = boundsIn(all), step = Math.max(2, Math.max(r - l, b - t) / 56), spots: { p: P; deep: number }[] = [], out: P[] = [];
  for (let y = t + step / 2; y < b; y += step) for (let x = l + step / 2; x < r; x += step) if (inside(all, [x, y])) spots.push({ p: [x, y], deep: Math.min(...all.map((a, i) => off(nearestOn(a, all[(i + 1) % all.length], [x, y]), [x, y]))) });
  if (!spots.length) return [[(l + r) / 2, (t + b) / 2]];
  const free = (p: P, by: number) => out.every((o) => off(o, p) > by), rim = R - 0.6 + step, deepAt = (p: P) => Math.min(...all.map((a, i) => off(nearestOn(a, all[(i + 1) % all.length], p), p)));
  // Along the edge first, close together and all as far in, so the side is smooth.
  all.forEach((a, i) => {
    const b = all[(i + 1) % all.length], long = off(a, b);
    if (long) for (let at = 0; at < long; at += 0.5) for (const s of [1, -1]) {
      const p: P = [a[0] + (b[0] - a[0]) * at / long - (b[1] - a[1]) / long * R * s, a[1] + (b[1] - a[1]) * at / long + (b[0] - a[0]) / long * R * s];
      if (free(p, CLOSE - 0.4) && inside(all, p) && deepAt(p) > R - 0.3) out.push(p);
    }
  });
  for (const { p, deep } of spots) if (deep >= rim && free(p, 6.5)) out.push(p);
  for (const { p } of spots) if (free(p, R + 2.5)) out.push(spots.reduce((best, o) => (o.deep > best.deep && off(o.p, p) <= R ? o : best), { p, deep: 0 }).p);
  return out.map((p) => [...p]);
}
const known = new WeakMap<Solid, number[][]>(); // the shapes are never changed, only replaced
/** Circles that fill it, in px from the foot. Only what is drawn before and after goes by them (`blocksIn`), not what blocks. */
export function circlesIn(s: Solid): number[][] {
  let all = known.get(s);
  if (!all) {
    if (!isDrawn(s) && !isRound(s)) { const b = frameOf(s), x = (b[0] + b[2]) * TILE / 2, y = (b[1] + b[3]) * TILE / 2; all = smooth([b[2] - b[0], b[3] - b[1]]).map(([i, j]) => [...spin([x + i, y + j], [x, y], turnOf(s))]); } else all = isDrawn(s) && s.wide !== undefined ? along(s) : filled(outlineOf(s));
    known.set(s, (all = all.map((p) => p.map((n) => Math.round(n * 10) / 10 || 0))));
  }
  return all;
}
/** As plain blocks, for what only needs to know about where it is: a drawn shape is many small ones. */
export const blocksIn = (s: Solid): readonly Box[] => (isBox(s) ? [s] : circlesIn(s).map(([x, y]) => [(x - 4) / TILE, (y - 4) / TILE, (x + 4) / TILE, (y + 4) / TILE]));
