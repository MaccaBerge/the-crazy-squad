// A trail through the forest: the builder draws where it goes, and the sides close by themselves. In some places the ground
// rises there or water runs beside it. Everywhere else is forest: the squad can wander in between the first trees, then trunks, rocks and dead wood stand so close that there is no way between them, and behind
// them the forest gets dark. Only what blocks everywhere else blocks here, so a bush never does. No screen (trail.test.ts).

import { finish, type Slices } from '../slices';
import { isHole, MAX_HEIGHT, passable, reachable, tileAt } from '../world/iso';
import { footprint, makeTile, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { TILE } from '../world/constants';
import { isAir } from '../world/painterly/air';
import { covers, DEFAULT_GROVE, type GroveLook } from '../world/painterly/groves';
import { coversEdge } from '../world/painterly/ledges';
import { flora, isFlora, isSolidFlora, MATERIALS, type FloraId } from '../world/painterly/pack';
import { placed } from '../world/painterly/place';
import { cornersAt, materialOf } from '../world/painterly/soil';
import { BANKS, CUTS, TRAIL_RANGES, type Trail, type TrailLook } from '../world/trails';
import { goes } from './landscape';
import { guardsOf, plantSteps } from './nature';
import { dice, flowing, FOUR, route } from './terrain';

export const DEFAULT_TRAIL: Readonly<TrailLook> = { room: 2, soft: 3, land: 50, depth: 14, seed: 57 };
/** The forest begins where the squad can't go on, and has to be thick there. */
export const leastDepth = ({ room, soft }: TrailLook) => room + soft + 6;

const GRASS = MATERIALS.indexOf('forest-grass'), DEEP = MATERIALS.indexOf('deep-floor'), TRAIL = MATERIALS.indexOf('trail'), DAMP = MATERIALS.indexOf('wet-ground');
/** What stands along the sides. All of them block round the middle of their tile, so two side by side leave no gap. */
const TREES = [['spruce', 'spruce', 'windswept-pine'], ['silver-birch', 'silver-birch', 'old-oak'], ['old-oak', 'spruce', 'windswept-pine']], THIN = ['spruce', 'windswept-pine', 'silver-birch'], SNAGS = ['bare-snag', 'broken-trunk', 'bare-snag'], ROCKS = [['moss-boulder', 'moss-boulder', 'slate-outcrop'], ['slate-outcrop', 'slate-outcrop', 'moss-boulder']];
/** What grows at their feet, by the sort of forest: a stretch has its own. The squad walks through all of it. */
const FEET = [['fern', 'juniper', 'fern', 'blueberry', 'fern'], ['berry-bush', 'fern', 'fern', 'blueberry', 'berry-bush'], ['fern', 'blueberry', 'juniper', 'fern', 'blueberry']], YOUNG = ['young-spruce', 'young-birch', 'leaning-pine', 'round-shrub', 'young-spruce'];
const OWN = 1, OLD = 2; // open ground: of this trail, or beside one that was there before

/** The level with this trail and its hidden ways. The level itself is left alone. `open`: the trail that this is instead of; with
 *  nothing drawn it goes. Trails whose edges meet grow as one, and one whose forest reaches into this one grows again beside it. */
export const withTrail = (l: Level, look: TrailLook, line: ReadonlySet<number>, gaps: ReadonlySet<number> = new Set(), open?: number): Level => finish(trailSteps(l, look, line, gaps, open));
export function* trailSteps(l: Level, look: TrailLook, line: ReadonlySet<number>, gaps: ReadonlySet<number>, open?: number): Slices<Level> {
  const { w, h } = l.grid, all = l.trails ?? [], one = new Set(all.filter((t) => t.id === open)), edge = (k: TrailLook) => k.room + k.soft + 3, woods = (k: TrailLook) => Math.max(k.depth, leastDepth(k)) + 4;
  const now = { look, line: new Set(line), gaps: new Set(gaps) };
  /** Takes in every trail that comes this near to one that is in, until there are no more. */
  const gather = function* (into: Set<Trail>, from: { on: ReadonlySet<number>[]; r: number }[], r: (k: TrailLook) => number, found: (t: Trail) => void): Slices<void> {
    const near = new Int16Array(w * h).fill(-9999), spread = function* (all: { on: Iterable<number>[]; r: number }[]): Slices<void> { for (const { on, r } of all) for (const cells of on) for (const k of cells) near[k] = Math.max(near[k], r); yield* widen(near, w, h); };
    for (let more = from; more.length;) {
      yield* spread(more), (more = []);
      yield;
      for (const t of all) if (!into.has(t) && [t.line, t.gaps].some((on) => on.some((k) => near[k] >= -r(t.look)))) into.add(t), found(t), more.push({ on: [new Set(t.line), new Set(t.gaps)], r: r(t.look) });
    }
  };
  if (all.length && line.size + gaps.size) yield* gather(one, [{ on: [line, gaps], r: edge(look) }], edge, (t) => {
    if (open === undefined && !line.size && !now.line.size) now.look = t.look; // a hidden way that is drawn beside a trail is one of its own
    for (const k of t.line) now.line.add(k);
    for (const k of t.gaps) now.gaps.add(k);
  });
  const again = new Set(one);
  if (all.length) yield* gather(again, [{ on: [now.line, now.gaps], r: woods(now.look) }, ...[...one].map((t) => ({ on: [new Set(t.line), new Set(t.gaps)], r: woods(t.look) }))], woods, () => {});
  const order = all.filter((t) => again.has(t)), [first] = one, id = open ?? first?.id ?? l.things.reduce((n, t) => Math.max(n, t.made ?? 0), [...(l.groves ?? []), ...all].reduce((n, g) => Math.max(n, g.id), 0)) + 1;
  let out = order.length ? yield* withoutSteps(l, order) : l;
  // Each once more, in the order they were made.
  const mine = { id, ...now }, todo = order.flatMap((t) => (t === first ? [mine] : one.has(t) ? [] : [{ id: t.id, look: t.look, line: new Set(t.line), gaps: new Set(t.gaps) }]));
  if (!first) todo.push(mine);
  const others = (id: number) => todo.flatMap((t) => (t.id === id ? [] : [...t.line, ...t.gaps]));
  for (const t of todo) if (t.line.size + t.gaps.size) out = yield* growSteps(out, t.look, t.line, t.gaps, t.id, others(t.id));
  return out === l ? { ...l } : out;
}
/** Every number becomes the most of those round it, less one for every tile between. */
function* widen(on: Int16Array, w: number, h: number): Slices<void> {
  const over = (k: number, to: number) => { if (on[to] - 1 > on[k]) on[k] = on[to] - 1; };
  for (let y = 0; y < h; y++) { if (y % 128 === 127) yield; for (let x = 0; x < w; x++) { const k = y * w + x; if (x) over(k, k - 1); if (y) { over(k, k - w); if (x) over(k, k - w - 1); if (x < w - 1) over(k, k - w + 1); } } }
  for (let y = h - 1; y >= 0; y--) { if (y % 128 === 127) yield; for (let x = w - 1; x >= 0; x--) { const k = y * w + x; if (x < w - 1) over(k, k + 1); if (y < h - 1) { over(k, k + w); if (x) over(k, k + w - 1); if (x < w - 1) over(k, k + w + 1); } } }
}
/** The level as if these trails had never been made. What was built or painted there by hand since then stays. */
function* withoutSteps(l: Level, trails: readonly Trail[]): Slices<Level> {
  const { w } = l.grid, ids = new Set(trails.map((t) => t.id)), tiles = [...l.grid.tiles], soil = [...l.grid.soil!];
  const things = l.things.filter((t) => t.made === undefined || !ids.has(t.made) || t.locked).map((t) => { if (t.made === undefined || !ids.has(t.made)) return t; const { made: _, ...own } = t; return own; });
  yield;
  for (const t of [...trails].reverse()) {
    for (const [k, c] of t.tiles) {
      const now = tiles[k], bank = BANKS.indexOf(c), cut = CUTS.indexOf(c);
      if (now.ramp || now.ground === 'bridge' || isHole(now)) continue;
      if (c === '~') { if (now.water) tiles[k] = makeTile(now.h, '.')!; }
      else if (now.water) continue;
      else if (c === '.') tiles[k] = makeTile(now.h, '~')!;
      else if (bank >= 0 ? now.h === bank + 1 : now.h === cut) tiles[k] = { ...now, h: bank >= 0 ? bank : cut + 1 };
    }
    for (const [k, was] of t.soil) if (soil[k] === DEEP || soil[k] === DAMP || soil[k] === TRAIL) soil[k] = was;
  }
  yield;
  const spots = new Set(trails.flatMap((t) => t.gone.map((g) => g.y * w + g.x))), full = new Set<number>(), areas = new Set(l.groves?.map((g) => g.id));
  for (const t of things) { const k = t.y * w + t.x; if (spots.has(k)) full.add(k); }
  const back = trails.flatMap((t) => t.gone).filter((t) => !(t.made !== undefined && ids.has(t.made)) && !full.has(t.y * w + t.x) && !tiles[t.y * w + t.x].water && !isHole(tiles[t.y * w + t.x]));
  const { trails: all, ...rest } = l, left = all!.filter((t) => !ids.has(t.id));
  return { ...rest, grid: { ...l.grid, tiles, soil }, things: things.concat(back.map((t) => { if (t.made === undefined || areas.has(t.made)) return { ...t }; const { made: _, ...own } = t; return own; })), ...(left.length ? { trails: left } : {}) };
}

/** One trail more. `others`: where trails go that are made beside it, which stay open. */
function* growSteps(l: Level, look: TrailLook, line: ReadonlySet<number>, gaps: ReadonlySet<number>, id: number, others: readonly number[]): Slices<Level> {
  const { w, h } = l.grid, { room, soft, land, seed } = look, depth = Math.max(look.depth, leastDepth(look)), soil = [...l.grid.soil!], tiles = [...l.grid.tiles], grid = { ...l.grid, soil, tiles }, out: Level = { ...l, grid, things: l.things, groves: l.groves ?? [] };
  // Only the land round it is looked at, however big the level is.
  const box = { x0: w, y0: h, x1: 0, y1: 0 }, wide = depth + 3;
  for (const on of [line, gaps]) for (const k of on) { const x = k % w, y = (k - x) / w; (box.x0 = Math.min(box.x0, x - wide)), (box.y0 = Math.min(box.y0, y - wide)), (box.x1 = Math.max(box.x1, x + wide + 1)), (box.y1 = Math.max(box.y1, y + wide + 1)); }
  (box.x0 = Math.max(0, box.x0)), (box.y0 = Math.max(0, box.y0)), (box.x1 = Math.min(w, box.x1)), (box.y1 = Math.min(h, box.y1));
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const each = function* (visit: (k: number, x: number, y: number) => void): Slices<void> { for (let y = box.y0; y < box.y1; y++) { if (y % 32 === 31) yield; for (let x = box.x0; x < box.x1; x++) visit(y * w + x, x, y); } };
  const round = (k: number, r: number, visit: (to: number) => void) => { const x = k % w, y = (k - x) / w; for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(w - 1, x + r); a++) visit(b * w + a); };

  // A hidden way goes on through a bank or a stream, as a cut or a ford: from its first tile on, one step up at most.
  let now = -1;
  const dig = (k: number, to: number) => { const t = tiles[k]; if (!t.ramp && !t.keep && t.ground !== 'bridge' && !isHole(t) && (t.water ? t.h === to : t.h === to + 1)) tiles[k] = makeTile(to, t.soft ? 'o' : '.')!; };
  for (const k of gaps) { if (now < 0) now = tiles[k].h; dig(k, now); }

  // ---------- how far everything is from the trail ----------
  const far = new Float32Array(w * h).fill(Infinity), whose = new Int32Array(w * h), about = new Uint8Array(w * h); // about: what stands here has a say
  let done = 0;
  for (const k of line) {
    far[k] = 0;
    const x = k % w, y = (k - x) / w;
    if (FOUR.every(([dx, dy]) => inside(x + dx, y + dy) && line.has(k + dy * w + dx))) continue; // only its rim is near to anything else
    if (++done % 200 === 0) yield;
    round(k, wide, (to) => { const a = to % w, d = Math.hypot(a - x, (to - a) / w - y); if (d < far[to]) (far[to] = d), (whose[to] = k), (about[to] = 1); });
  }
  for (const k of gaps) round(k, 9, (to) => { about[to] = 1; });

  // ---------- where the squad can be ----------
  const open = new Uint8Array(w * h), bends = flowing(5, seed, 90), wet = (k: number) => !!tiles[k].water || isHole(tiles[k]);
  for (const k of line) open[k] = OWN;
  for (const k of gaps) open[k] = OWN;
  // What the builder placed gets room, and so does ground that is protected.
  const near = l.things.filter((t) => about[t.y * w + t.x]), stays = near.filter((t) => !isAir(t.kind) && !isSound(t.kind) && t.kind !== 'sunbeam' && (!isFlora(t.kind) || (!goes(t) && !t.locked)));
  const guards = guardsOf(l, box), visited: number[] = [];
  for (const k of guards) if (far[k] <= depth) open[k] = OWN;
  for (const t of stays) if (far[t.y * w + t.x] <= depth) { visited.push(t.y * w + t.x); for (const [x, y] of footprint(t)) if (inside(x, y)) round(y * w + x, 1, (to) => { open[to] = OWN; }); }
  for (const k of others) if (far[k] <= depth) open[k] ||= OLD;
  // A path that was there runs on into this one, with the ground beside it.
  const blocked = new Set(near.filter((t) => isFlora(t.kind) && isSolidFlora(t.kind)).flatMap((t) => placed(flora(t.kind as FloraId), t).blockers.map((b) => Math.floor(b.y / TILE) * w + Math.floor(b.x / TILE))));
  let edge: number[] = [];
  yield* each((k, x, y) => { if (far[k] <= depth && !open[k] && !wet(k) && !blocked.has(k) && materialOf(grid, x, y).clear) (open[k] = OLD), edge.push(k); });
  for (let n = 0; n < 2; n++) { const next: number[] = []; for (const k of edge) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const to = k + dy * w + dx; if (inside(x + dx, y + dy) && !open[to] && far[to] <= depth && !blocked.has(to) && passable(grid, x, y, x + dx, y + dy)) (open[to] = OLD), next.push(to); } } edge = next; }
  yield;
  // A treat or a dog in the forest gets a narrow way in, so nothing that was placed is shut out.
  if (visited.length && line.size) {
    const met = new Uint8Array(w * h), join = (from: Iterable<number>) => { const todo = [...from].filter((k) => open[k] && !met[k]); for (const k of todo) met[k] = 1; for (const k of todo) { const x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const to = k + dy * w + dx; if (inside(x + dx, y + dy) && open[to] && !met[to] && passable(grid, x, y, x + dx, y + dy)) (met[to] = 1), todo.push(to); } } };
    join(line);
    for (const k of visited) {
      if (met[k]) continue;
      const way = yield* route(w, h, k, (to) => met[to] === 1, (to, from) => { const x = from % w, a = to % w; return far[to] <= depth && passable(grid, x, (from - x) / w, a, (to - a) / w) ? (open[to] ? 0.5 : 1) : -1; });
      for (const c of way) open[c] ||= OWN;
      join(way);
    }
  }

  // ---------- what the land does beside it ----------
  // The edge changes along the way: here the ground rises, there water runs beside the trail, and between them is forest. Both
  // get narrower to their ends, inside the forest. Only level, empty ground changes, and nothing that lies near what is there.
  const sorted = flowing(9, seed, 98), start = 0.575 + 0.08 * (1 - land / 100), BANK = 1, WATER = 2, shape = new Uint8Array(w * h), verge = new Uint8Array(w * h);
  if (land && line.size) {
    const pinned = new Uint8Array(w * h), level = (k: number) => tiles[whose[k]].h;
    yield* each((k) => { if (open[k] && !line.has(k)) round(k, 2, (to) => { pinned[to] = 1; }); });
    const plain = (k: number) => { let yes = true; round(k, 1, (to) => { const t = tiles[to]; yes &&= t.h === level(k) && !wet(to) && !t.ramp && !t.keep && t.ground !== 'bridge'; }); return yes; };
    yield* each((k, x, y) => {
      if (!far[k] || far[k] > depth - 1 || pinned[k] || !plain(k)) return;
      const a = whose[k] % w, up = x - a + y - (whose[k] - a) / w, at = sorted(a + (up > 0 ? 70 : 0), (whose[k] - a) / w), rise = up <= 0 && at > start, much = Math.min(1, ((rise ? at : 1 - at) - start) / 0.08);
      if (much <= 0) return;
      const from = room + 0.7 + (1 - much) * 3 + bends(x, y);
      if (far[k] <= from) verge[k] = 1; else if (rise) shape[k] = BANK; else if (far[k] <= from + 1 + 3 * much) shape[k] = WATER;
    });
    // Land never rises where it would hide the trail or anywhere else that is open.
    yield* each((k, x, y) => { if (shape[k] === BANK) for (const [dx, dy] of [[-1, 0], [0, -1], [-1, -1], [-2, -1], [-1, -2], [-2, -2]]) if (inside(x + dx, y + dy) && (line.has(k + dy * w + dx) || verge[k + dy * w + dx] || open[k + dy * w + dx])) return void (shape[k] = 0); });
    // No teeth: a tile with fewer than two like it beside it goes.
    for (let n = 0; n < 3; n++) yield* each((k, x, y) => { if (shape[k] && FOUR.filter(([dx, dy]) => inside(x + dx, y + dy) && shape[k + dy * w + dx] === shape[k]).length < 2) shape[k] = 0; });
    yield* each((k) => { if (shape[k] === WATER) tiles[k] = makeTile(tiles[k].h, '~')!; else if (shape[k] === BANK) tiles[k] = { ...tiles[k], h: Math.min(MAX_HEIGHT, tiles[k].h + 1) }; });
  }
  // Wider here and narrower there, with a small clearing now and then, so it is no corridor. Then come the first trees, with room
  // between them: the squad can wander in there, and it gets darker and closer until there is no way on.
  const drift = flowing(6, seed, 99), wood = new Uint8Array(w * h);
  yield* each((k, x, y) => {
    if (shape[k] || wet(k) || !far[k]) return;
    if (verge[k] || (far[k] <= room + 2.5 && room && far[k] <= room * (0.3 + 1.4 * bends(x, y)) + (bends(x + 90, y) > 0.7 ? 2 : 0))) open[k] = OWN;
    else if (!open[k] && far[k] <= room + 0.5 + soft * Math.min(1, Math.max(0, (drift(x, y) - 0.25) * 2.5)) && soft) { let old = false; round(k, 2, (to) => { old ||= open[to] === OLD; }); if (!old) (open[k] = OWN), (wood[k] = 1); }
  });
  // Corner to corner is too tight between two trunks.
  yield* each((k, x, y) => {
    if (open[k] !== OWN || y + 1 >= h) return;
    for (const dx of [-1, 1]) if (inside(x + dx, y + 1) && open[k + w + dx] === OWN && !open[k + dx] && !open[k + w]) { if (gaps.has(k)) dig(k + w, tiles[k].h); open[wet(k + w) ? k + dx : k + w] = OWN; }
  });

  // ---------- what makes room ----------
  // Nothing tall hides the trail, or where a hidden way leaves one: there is something to notice there.
  const sight = new Set(line);
  for (const k of gaps) { let by = far[k] <= room + 2; if (!by && !line.size) round(k, 2, (to) => { by ||= materialOf(grid, to % w, Math.floor(to / w)).clear; }); if (by) sight.add(k); }
  const shown = (t: Thing) => { const a = flora(t.kind as FloraId), p = placed(a, t); return a.category !== 'detail' && covers(a, p.x - p.y, (p.x + p.y) / 2, !!t.flip, sight, w, h); };
  // A crown may hang over the near rim of a wide trail, as it would. Who walks there shines through.
  const seen = new Set([...sight].filter((k) => !line.has(k) || !line.has(k - w - 1) || line.has(k + w + 1)));
  /** Whether it would stand before any of that ground. What is nearer than its foot is drawn over it, so a trunk may stand right behind the trail. */
  const before = (kind: FloraId, X: number, Y: number, flip: boolean, ground: ReadonlySet<number>) => { const a = flora(kind), [left, top, right] = a.bounds; return covers({ ...a, bounds: [left, top, right, a.anchor[1] - 28] }, X, Y, flip, ground, w, h); };
  const gone = new Set<Thing>();
  for (const [n, t] of near.entries()) {
    if (n % 2000 === 1999) yield;
    if (!goes(t)) continue;
    const k = t.y * w + t.x, mine = open[k] === OWN && !guards.has(k), solid = isSolidFlora(t.kind);
    if (line.has(k) || shape[k] === WATER || (solid && (mine || placed(flora(t.kind as FloraId), t).blockers.some((b) => open[Math.floor(b.y / TILE) * w + Math.floor(b.x / TILE)] === OWN))) || shown(t)) gone.add(t);
  }

  // ---------- the sides: every tile the squad could step on to from open ground ----------
  // Tiles all round something, corners too, hang together side by side. With something solid in each, there is no gap.
  const middle = new Map<number, Thing>(), standing = near.filter((t) => isFlora(t.kind) && !gone.has(t));
  for (const t of standing) if (isSolidFlora(t.kind) && !flora(t.kind as FloraId).shapes && Math.abs(t.dx ?? 0) <= 3 && !t.dy && !t.turn) middle.set(t.y * w + t.x, t);
  const thick = (k: number) => { if (far[k] <= depth) return true; const x = k % w; if (cornersAt(grid, x, (k - x) / w).includes(DEEP)) return true; let on = false; round(k, 2, (to) => { on ||= blocked.has(to); }); return on; };
  const sides = new Set<number>(); // a path that was there goes on where this forest ends, so nothing is put in it there
  yield* each((k, x, y) => {
    if (open[k] || wet(k) || !thick(k)) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy) && open[k + dy * w + dx] && (far[k] <= depth || open[k + dy * w + dx] === OWN) && !wet(k + dy * w + dx) && reachable(grid, x + dx, y + dy, x, y)) return void sides.add(k);
  });
  const made: Thing[] = [], rocky = flowing(6, seed, 91), sorts = flowing(9, seed, 92), tree = new Set<number>(), dead = new Set<number>(), first = new Set<number>(), snag = new Set<number>();
  const beside = (on: ReadonlySet<number>, k: number, r: number) => { let any = false; round(k, r, (to) => { any ||= to !== k && on.has(to); }); return any; };
  /** One sort of forest for a stretch, then another. */
  const sortOf = (x: number, y: number) => Math.min(2, Math.max(0, Math.floor((sorts(x, y) - 0.2) * 5))), sortAt = (x: number, y: number, roll: number) => { const all = TREES[sortOf(x, y)]; return `twilight-${all[Math.floor(roll * all.length)]}` as FloraId; };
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
    const x = k % w, y = (k - x) / w, roll = (n: number) => dice(x, y, seed, 93 + n), of = (all: readonly string[], n = 0) => `twilight-${all[Math.floor(roll(n) * all.length)]}` as FloraId, flip = roll(4) < 0.5, slim = tight(k) || beside(line, k, 1), dx = slim ? 0 : Math.round(roll(5) * 6) - 3;
    const X = TILE * (x - y) + dx, Y = (TILE * (x + y + 1) + dx) / 2, hard = rocky(x, y), fits = (kind: FloraId) => !before(kind, X, Y, flip, slim ? sight : seen);
    // Mostly trunks. Rocks lie together in a few places, and one log or stump is something to come across, never a row of them.
    let kind: FloraId = slim ? of(THIN) : sortAt(x, y, roll(0));
    if ((!slim && hard < 0.3) || roll(2) < (beside(tree, k, 1) ? 0.18 : 0.05) || !fits(kind)) {
      const lone = !beside(dead, k, 5), rock = !slim || straight(k);
      kind = lone && roll(3) < 0.5 ? (dead.add(k), slim || roll(1) < 0.3 ? 'twilight-stump' : 'twilight-fallen-log') : rock && (hard < 0.42 || beside(snag, k, 1) || roll(3) > 0.75) ? of(ROCKS[sorts(x, y) > 0.5 ? 1 : 0]) : (snag.add(k), of(SNAGS));
    }
    if (flora(kind).canopy) tree.add(k);
    made.push({ kind, x, y, ...(dx ? { dx } : {}), ...(flip ? { flip } : {}), made: id });
  }
  // The first trees, where the squad still walks between them: more of them further in, and never two so close that they shut a way.
  yield* each((k, x, y) => {
    if (!wood[k] || guards.has(k) || dice(x, y, seed, 120) > 0.12 + (0.3 * (far[k] - room)) / soft || beside(tree, k, 1)) return;
    let clear = true;
    round(k, 2, (to) => { clear &&= !first.has(to); }), round(k, 1, (to) => { clear &&= !gaps.has(to) && !line.has(to) && (!open[to] || wood[to] === 1 || far[to] <= room + 3); });
    const kind = sortAt(x, y, dice(x, y, seed, 121)), flip = dice(x, y, seed, 122) < 0.5;
    if (!clear || before(kind, TILE * (x - y), (TILE * (x + y + 1)) / 2, flip, seen)) return;
    first.add(k), tree.add(k), made.push({ kind, x, y, ...(flip ? { flip } : {}), made: id });
  });
  // Whatever else grew in their place goes, also what blocks beside the middle.
  for (const t of standing) if (goes(t) && sides.has(t.y * w + t.x) && middle.get(t.y * w + t.x) !== t) gone.add(t);
  out.things = l.things.filter((t) => !gone.has(t)).concat(made);
  yield;

  // ---------- the ground ----------
  const row = w + 1, lay = (x: number, y: number, m: number) => { if ([[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].every(([a, b]) => !inside(a, b) || !tiles[b * w + a].keep)) soil[y * row + x] = m; };
  const rim = flowing(4, seed, 96), forest: number[] = [], light: number[] = [], hidden: number[] = [], shrubs: number[] = [];
  yield* each((k, x, y) => {
    if (wood[k]) { shrubs.push(k); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (soil[(y + b) * row + x + a] === GRASS) lay(x + a, y + b, DEEP); return; }
    if (open[k]) { if (gaps.has(k) && !line.has(k)) hidden.push(k); else if (open[k] === OWN && far[k] > 0 && far[k] <= room + 3) light.push(k); return; }
    if (far[k] > depth - 3 * rim(x, y) || wet(k)) return;
    if (!sides.has(k) && !coversEdge(grid, x, y)) forest.push(k);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (soil[(y + b) * row + x + a] === GRASS) lay(x + a, y + b, DEEP);
  });
  yield* each((k, x, y) => { if (shape[k] === WATER) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lay(x + a, y + b, DAMP); });
  for (const k of line) if (!wet(k)) { const x = k % w, y = (k - x) / w; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lay(x + a, y + b, TRAIL); }

  // Undergrowth at the foot of the sides, before them and behind them, so no line shows where the forest begins.
  const woods: Thing[] = [], full = new Set(out.things.filter((t) => about[t.y * w + t.x]).map((t) => t.y * w + t.x)), goals = new Set(visited), lush = flowing(4, seed, 97), young = new Set<number>();
  let bush = 0;
  for (const k of [...sides].flatMap((k) => { const all: number[] = []; round(k, 1, (to) => { if (!sides.has(to)) all.push(to); }); return all; })) {
    if (++bush % 1000 === 0) yield;
    const x = k % w, y = (k - x) / w, roll = (i: number) => dice(x, y, seed, 110 + i);
    if (full.has(k) || line.has(k) || gaps.has(k) || guards.has(k) || wet(k) || open[k] === OLD || coversEdge(grid, x, y) || materialOf(grid, x, y).clear || roll(0) > (lush(x, y) - (open[k] && !wood[k] ? 0.42 : 0.15)) * 3) continue; // in patches, with bare ground between
    const up = roll(5) < 0.3 && !beside(young, k, 3), all = up ? YOUNG : FEET[sortOf(x, y)], kind = `twilight-${all[Math.floor(roll(1) * all.length)]}` as FloraId, flip = roll(2) < 0.5, dx = Math.round(roll(3) * 10) - 5, dy = Math.round(roll(4) * 10) - 5;
    if (before(kind, TILE * (x - y) + dx - dy, (TILE * (x + y + 1) + dx + dy) / 2, flip, up ? seen : goals)) continue;
    if (up) young.add(k);
    full.add(k), woods.push({ kind, x, y, ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(flip ? { flip } : {}), made: id });
  }
  // Behind the sides trees stand close, where none of them hides the trail, so it gets dark within a few steps. Fewer further out.
  for (const [n, k] of forest.entries()) {
    if (n % 1000 === 999) yield;
    const x = k % w, y = (k - x) / w, roll = (i: number) => dice(x, y, seed, 100 + i);
    if (roll(0) > 0.72 - (0.45 * far[k]) / depth || full.has(k) || guards.has(k) || FOUR.some(([dx, dy]) => tree.has(k + dy * w + dx)) || materialOf(grid, x, y).clear) continue;
    const kind = sortAt(x, y, roll(1)), flip = roll(2) < 0.5, dx = Math.round(roll(3) * 8) - 4, dy = Math.round(roll(4) * 8) - 4;
    if (before(kind, TILE * (x - y) + dx - dy, (TILE * (x + y + 1) + dx + dy) / 2, flip, seen)) continue;
    tree.add(k), full.add(k), woods.push({ kind, x, y, ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(flip ? { flip } : {}), made: id });
  }
  out.things = out.things.concat(woods);

  // ---------- what grows ----------
  const usual: GroveLook = { ...DEFAULT_GROVE, seed: seed % 10000 }, all = out.things, past = new Set(all), plant = function* (look: Partial<GroveLook>, cells: number[]): Slices<void> { if (cells.length) yield* plantSteps(out, { ...usual, ...look }, cells, undefined, sight); };
  out.things = all.filter((t) => about[t.y * w + t.x]); // the rest is too far away to matter
  yield* plant({ preset: 'Forest edge', density: 260, cluster: 20, solids: true }, forest);
  yield* plant({ preset: 'Sparse clearing', density: 130, shrubs: false }, light);
  yield* plant({ preset: 'Forest edge', density: 170, cluster: 60 }, shrubs);
  yield* plant({ density: 200 }, hidden); // only bushes stand in a hidden way: the squad walks through them, here as everywhere
  // It is all one trail, and no areas of the nature brush.
  const known = new Set(l.groves?.map((g) => g.id));
  for (const t of out.things) if (t.made !== undefined && t.made !== id && !known.has(t.made) && !past.has(t)) t.made = id;
  out.things = all.filter((t) => !about[t.y * w + t.x]).concat(out.things);
  if (l.groves) out.groves = l.groves; else delete out.groves;
  yield;
  // What it changed, so that it can be taken back.
  const dug: [number, string][] = [], ground: [number, number][] = [];
  yield* each((k) => { const a = l.grid.tiles[k], b = tiles[k]; if (a !== b) dug.push([k, b.water ? '~' : a.water ? '.' : b.h > a.h ? BANKS[a.h] : CUTS[b.h]]); });
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) { const k = y * row + x; if (soil[k] !== l.grid.soil![k]) ground.push([k, l.grid.soil![k]]); }
  out.trails = [...(l.trails ?? []), { id, look, line: [...line], gaps: [...gaps], tiles: dug, soil: ground, gone: [...gone] }];
  return out;
}
