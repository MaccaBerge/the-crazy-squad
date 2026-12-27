// A trail through the forest: the builder draws where it goes, and both sides fill with forest nobody gets through. The squad
// can leave the trail a little; then trunks, rocks and dead wood stand so close that there is no way between them, and behind
// them the forest gets dark. Only what blocks everywhere else blocks here, so a bush never does. No screen (trail.test.ts).

import { finish, type Slices } from '../slices';
import { isHole, passable, reachable, tileAt } from '../world/iso';
import { footprint, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { TILE } from '../world/constants';
import { isAir } from '../world/painterly/air';
import { covers, DEFAULT_GROVE, type GroveLook } from '../world/painterly/groves';
import { coversEdge } from '../world/painterly/ledges';
import { flora, isFlora, isSolidFlora, MATERIALS, type FloraId } from '../world/painterly/pack';
import { placed } from '../world/painterly/place';
import { cornersAt, materialOf } from '../world/painterly/soil';
import { goes } from './landscape';
import { guardsOf, plantSteps } from './nature';
import { dice, flowing, FOUR, route } from './terrain';

export interface TrailLook {
  room: number; // tiles beside the trail that stay open
  depth: number; // tiles from the trail to where the forest ends
  seed: number;
}
export const DEFAULT_TRAIL: Readonly<TrailLook> = { room: 2, depth: 12, seed: 57 };
export const TRAIL_RANGES = { room: [0, 5], depth: [5, 20] } as const;

const GRASS = MATERIALS.indexOf('forest-grass'), DEEP = MATERIALS.indexOf('deep-floor'), TRAIL = MATERIALS.indexOf('trail');
/** What stands along the sides. All of them block round the middle of their tile, so two side by side leave no gap. */
const TREES = [['spruce', 'spruce', 'windswept-pine'], ['silver-birch', 'silver-birch', 'old-oak'], ['old-oak', 'spruce', 'windswept-pine']], WOOD = ['fallen-log', 'stump', 'fallen-log'], SLIM = ['moss-boulder', 'slate-outcrop', 'stump'], THIN = ['spruce', 'windswept-pine', 'silver-birch'], SNAGS = ['bare-snag', 'broken-trunk'], ROCKS = ['moss-boulder', 'slate-outcrop', 'moss-boulder'];
const OWN = 1, OLD = 2; // open ground: of this trail, or beside one that was there before

/** The level with these trails and hidden ways. The level itself is left alone. */
export const withTrail = (l: Level, look: TrailLook, line: ReadonlySet<number>, gaps: ReadonlySet<number> = new Set()): Level => finish(trailSteps(l, look, line, gaps));
export function* trailSteps(l: Level, look: TrailLook, line: ReadonlySet<number>, gaps: ReadonlySet<number>): Slices<Level> {
  const { w, h, tiles } = l.grid, { room, depth, seed } = look, soil = [...l.grid.soil!], out: Level = { ...l, grid: { ...l.grid, soil }, things: l.things, groves: l.groves ?? [] };
  // Only the land round it is looked at, however big the level is.
  const box = { x0: w, y0: h, x1: 0, y1: 0 }, wide = depth + 3;
  for (const on of [line, gaps]) for (const k of on) { const x = k % w, y = (k - x) / w; (box.x0 = Math.min(box.x0, x - wide)), (box.y0 = Math.min(box.y0, y - wide)), (box.x1 = Math.max(box.x1, x + wide + 1)), (box.y1 = Math.max(box.y1, y + wide + 1)); }
  (box.x0 = Math.max(0, box.x0)), (box.y0 = Math.max(0, box.y0)), (box.x1 = Math.min(w, box.x1)), (box.y1 = Math.min(h, box.y1));
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const each = function* (visit: (k: number, x: number, y: number) => void): Slices<void> { for (let y = box.y0; y < box.y1; y++) { if (y % 32 === 31) yield; for (let x = box.x0; x < box.x1; x++) visit(y * w + x, x, y); } };
  const round = (k: number, r: number, visit: (to: number) => void) => { const x = k % w, y = (k - x) / w; for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(w - 1, x + r); a++) visit(b * w + a); };

  // ---------- how far everything is from the trail ----------
  const far = new Float32Array(w * h).fill(Infinity), about = new Uint8Array(w * h); // about: what stands here has a say
  let done = 0;
  for (const k of line) {
    far[k] = 0;
    const x = k % w, y = (k - x) / w;
    if (FOUR.every(([dx, dy]) => inside(x + dx, y + dy) && line.has(k + dy * w + dx))) continue; // only its rim is near to anything else
    if (++done % 200 === 0) yield;
    round(k, wide, (to) => { const a = to % w, d = Math.hypot(a - x, (to - a) / w - y); if (d < far[to]) (far[to] = d), (about[to] = 1); });
  }
  for (const k of gaps) round(k, 9, (to) => { about[to] = 1; });

  // ---------- where the squad can be ----------
  const open = new Uint8Array(w * h), bends = flowing(5, seed, 90), wet = (k: number) => !!tiles[k].water || isHole(tiles[k]);
  // Wider here and narrower there, with a small clearing now and then, so it is no corridor.
  yield* each((k, x, y) => { if (far[k] <= room + 3 && (!far[k] || (room && far[k] <= room * (0.45 + 1.1 * bends(x, y)) + (bends(x + 90, y) > 0.7 ? 2 : 0)))) open[k] = OWN; });
  for (const k of gaps) open[k] = OWN;
  // What the builder placed gets room, and so does ground that is protected.
  const near = l.things.filter((t) => about[t.y * w + t.x]), stays = near.filter((t) => !isAir(t.kind) && !isSound(t.kind) && t.kind !== 'sunbeam' && (!isFlora(t.kind) || (!goes(t) && !t.locked)));
  const guards = guardsOf(l, box), visited: number[] = [];
  for (const k of guards) if (far[k] <= depth) open[k] = OWN;
  for (const t of stays) if (far[t.y * w + t.x] <= depth) { visited.push(t.y * w + t.x); for (const [x, y] of footprint(t)) if (inside(x, y)) round(y * w + x, 1, (to) => { open[to] = OWN; }); }
  // A path that was there runs on into this one, with the ground beside it.
  const blocked = new Set(near.filter((t) => isFlora(t.kind) && isSolidFlora(t.kind)).flatMap((t) => placed(flora(t.kind as FloraId), t).blockers.map((b) => Math.floor(b.y / TILE) * w + Math.floor(b.x / TILE))));
  let edge: number[] = [];
  yield* each((k, x, y) => { if (far[k] <= depth && !open[k] && !wet(k) && !blocked.has(k) && materialOf(l.grid, x, y).clear) (open[k] = OLD), edge.push(k); });
  for (let n = 0; n < 2; n++) { const next: number[] = []; for (const k of edge) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const to = k + dy * w + dx; if (inside(x + dx, y + dy) && !open[to] && far[to] <= depth && !blocked.has(to) && passable(l.grid, x, y, x + dx, y + dy)) (open[to] = OLD), next.push(to); } } edge = next; }
  yield;
  // A treat or a dog in the forest gets a narrow way in, so nothing that was placed is shut out.
  if (visited.length && line.size) {
    const met = new Uint8Array(w * h), join = (from: Iterable<number>) => { const todo = [...from].filter((k) => open[k] && !met[k]); for (const k of todo) met[k] = 1; for (const k of todo) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const to = k + dy * w + dx; if (inside(x + dx, y + dy) && open[to] && !met[to] && passable(l.grid, x, y, x + dx, y + dy)) (met[to] = 1), todo.push(to); } } };
    join(line);
    for (const k of visited) {
      if (met[k]) continue;
      const way = yield* route(w, h, k, (to) => met[to] === 1, (to, from) => { const x = from % w, a = to % w; return far[to] <= depth && passable(l.grid, x, (from - x) / w, a, (to - a) / w) ? (open[to] ? 0.5 : 1) : -1; });
      for (const c of way) open[c] ||= OWN;
      join(way);
    }
  }
  // Corner to corner is too tight between two trunks.
  yield* each((k, x, y) => {
    if (open[k] !== OWN || y + 1 >= h) return;
    for (const dx of [-1, 1]) if (inside(x + dx, y + 1) && open[k + w + dx] === OWN && !open[k + dx] && !open[k + w]) open[wet(k + w) ? k + dx : k + w] = OWN;
  });

  // ---------- what makes room ----------
  // Nothing tall hides the trail, or where a hidden way leaves one: there is something to notice there.
  const sight = new Set(line);
  for (const k of gaps) { let by = far[k] <= room + 2; if (!by && !line.size) round(k, 2, (to) => { by ||= materialOf(l.grid, to % w, Math.floor(to / w)).clear; }); if (by) sight.add(k); }
  const shown = (t: Thing) => { const a = flora(t.kind as FloraId), p = placed(a, t); return a.category !== 'detail' && covers(a, p.x - p.y, (p.x + p.y) / 2, !!t.flip, sight, w, h); };
  const gone = new Set<Thing>();
  for (const [n, t] of near.entries()) {
    if (n % 2000 === 1999) yield;
    if (!goes(t)) continue;
    const k = t.y * w + t.x, mine = open[k] === OWN && !guards.has(k), solid = isSolidFlora(t.kind);
    if (line.has(k) || (solid && (mine || placed(flora(t.kind as FloraId), t).blockers.some((b) => open[Math.floor(b.y / TILE) * w + Math.floor(b.x / TILE)] === OWN))) || shown(t)) gone.add(t);
  }

  // ---------- the sides: every tile the squad could step on to from open ground ----------
  // Tiles all round something, corners too, hang together side by side. With something solid in each, there is no gap.
  const middle = new Map<number, Thing>(), standing = near.filter((t) => isFlora(t.kind) && !gone.has(t));
  for (const t of standing) if (isSolidFlora(t.kind) && !flora(t.kind as FloraId).shapes && Math.abs(t.dx ?? 0) <= 3 && !t.dy && !t.turn) middle.set(t.y * w + t.x, t);
  const thick = (k: number) => { if (far[k] <= depth) return true; const x = k % w; if (cornersAt(l.grid, x, (k - x) / w).includes(DEEP)) return true; let on = false; round(k, 2, (to) => { on ||= blocked.has(to); }); return on; };
  const sides = new Set<number>(); // a path that was there goes on where this forest ends, so nothing is put in it there
  yield* each((k, x, y) => {
    if (open[k] || wet(k) || !thick(k)) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy) && open[k + dy * w + dx] && (far[k] <= depth || open[k + dy * w + dx] === OWN) && !wet(k + dy * w + dx) && reachable(l.grid, x + dx, y + dy, x, y)) return void sides.add(k);
  });
  const made: Thing[] = [], rocky = flowing(7, seed, 91), sorts = flowing(9, seed, 92), tree = new Set<number>();
  /** One sort of tree for a stretch, then another. */
  const sortAt = (x: number, y: number, roll: number) => { const all = TREES[Math.min(2, Math.max(0, Math.floor((sorts(x, y) - 0.2) * 5)))]; return `twilight-${all[Math.floor(roll * all.length)]}` as FloraId; };
  /** Open ground less than three tiles wide beside it, where a log or anything off the middle would leave no room to get past. */
  const tight = (k: number) => {
    const slot = (o: number) => { const x = o % w, y = (o - x) / w; return [[1, 0], [0, 1]].some(([dx, dy]) => { let n = 1; for (const by of [-1, 1]) for (let i = 1; i < 3 && inside(x + dx * by * i, y + dy * by * i) && open[o + (dy * w + dx) * by * i]; i++) n++; return n < 3; }); };
    let on = false;
    round(k, 1, (o) => { on ||= !!open[o] && slot(o); });
    return on;
  };
  /** The way runs straight past it. Where it bends a rock would be too wide to get round. */
  const straight = (k: number) => { const x = k % w, y = (k - x) / w, on = (dx: number, dy: number) => inside(x + dx, y + dy) && !!open[k + dy * w + dx], by = FOUR.filter(([dx, dy]) => on(dx, dy)); return by.length === 1 && [-1, 0, 1].every((n) => (by[0][0] ? on(by[0][0], n) : on(n, by[0][1]))); };
  for (const k of sides) {
    if (middle.has(k)) continue;
    const x = k % w, y = (k - x) / w, roll = (n: number) => dice(x, y, seed, 93 + n), of = (all: readonly string[], n = 0) => `twilight-${all[Math.floor(roll(n) * all.length)]}` as FloraId, flip = roll(4) < 0.5, slim = tight(k), dx = slim ? 0 : Math.round(roll(5) * 6) - 3;
    const X = TILE * (x - y) + dx, Y = (TILE * (x + y + 1) + dx) / 2, stone = rocky(x, y), beside = FOUR.filter(([a, b]) => tree.has(k + b * w + a)).length;
    const low = slim ? (straight(k) ? of(SLIM) : 'twilight-stump' as const) : of(stone < 0.42 ? ROCKS : stone > 0.6 ? WOOD : roll(1) < 0.5 ? ROCKS : WOOD);
    const high = roll(2) < (slim ? 0.7 : beside ? 0.3 : stone < 0.4 ? 0.35 : 0.8) ? slim ? of(THIN) : sortAt(x, y, roll(0)) : roll(3) < (slim ? 0.6 : 0.25) ? of(SNAGS) : low;
    const kind = high === low || covers(flora(high), X, Y, flip, sight, w, h) ? low : high;
    if (flora(kind).canopy) tree.add(k);
    made.push({ kind, x, y, ...(dx ? { dx } : {}), ...(flip ? { flip } : {}) });
  }
  // Whatever else grew in their place goes, also what blocks beside the middle.
  for (const t of standing) if (goes(t) && sides.has(t.y * w + t.x) && middle.get(t.y * w + t.x) !== t) gone.add(t);
  out.things = l.things.filter((t) => !gone.has(t)).concat(made);
  yield;

  // ---------- the ground ----------
  const row = w + 1, lay = (x: number, y: number, m: number) => { if ([[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].every(([a, b]) => !inside(a, b) || !tiles[b * w + a].keep)) soil[y * row + x] = m; };
  const rim = flowing(4, seed, 96), forest: number[] = [], light: number[] = [], hidden: number[] = [];
  yield* each((k, x, y) => {
    if (open[k]) { if (gaps.has(k) && !line.has(k)) hidden.push(k); else if (open[k] === OWN && far[k] > 0 && far[k] <= room + 3) light.push(k); return; }
    if (far[k] > depth - 3 * rim(x, y) || wet(k)) return;
    if (!sides.has(k) && !coversEdge(l.grid, x, y)) forest.push(k);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (soil[(y + b) * row + x + a] === GRASS) lay(x + a, y + b, DEEP);
  });
  for (const k of line) if (!wet(k)) { const x = k % w, y = (k - x) / w; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lay(x + a, y + b, TRAIL); }

  // Behind the sides trees stand close, where none of them hides the trail, so it gets dark within a few steps. Fewer further out.
  const woods: Thing[] = [], full = new Set(out.things.filter((t) => about[t.y * w + t.x] && isFlora(t.kind) && isSolidFlora(t.kind)).map((t) => t.y * w + t.x));
  for (const [n, k] of forest.entries()) {
    if (n % 1000 === 999) yield;
    const x = k % w, y = (k - x) / w, roll = (i: number) => dice(x, y, seed, 100 + i);
    if (roll(0) > 0.62 - (0.35 * far[k]) / depth || full.has(k) || guards.has(k) || FOUR.some(([dx, dy]) => tree.has(k + dy * w + dx)) || materialOf(l.grid, x, y).clear) continue;
    const kind = sortAt(x, y, roll(1)), flip = roll(2) < 0.5, dx = Math.round(roll(3) * 8) - 4, dy = Math.round(roll(4) * 8) - 4;
    if (covers(flora(kind), TILE * (x - y) + dx - dy, (TILE * (x + y + 1) + dx + dy) / 2, flip, sight, w, h)) continue;
    tree.add(k), full.add(k), woods.push({ kind, x, y, ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(flip ? { flip } : {}) });
  }
  out.things = out.things.concat(woods);

  // ---------- what grows ----------
  const usual: GroveLook = { ...DEFAULT_GROVE, seed: seed % 10000 }, all = out.things, plant = function* (look: Partial<GroveLook>, cells: number[]): Slices<void> { if (cells.length) yield* plantSteps(out, { ...usual, ...look }, cells, undefined, sight); };
  out.things = all.filter((t) => about[t.y * w + t.x]); // the rest is too far away to matter
  yield* plant({ preset: 'Forest edge', density: 260, cluster: 20, solids: true }, forest);
  yield* plant({ preset: 'Sparse clearing', density: 130, shrubs: false }, light);
  yield* plant({ density: 200 }, hidden); // only bushes stand in a hidden way: the squad walks through them, here as everywhere
  out.things = all.filter((t) => !about[t.y * w + t.x]).concat(out.things);
  return out;
}
