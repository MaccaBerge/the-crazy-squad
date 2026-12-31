// The Random tab of Land: a whole landscape in one click, with hills, water, trails and plants. Four ideas at a time, to pick
// from. What the builder has placed stays where it is, on dry and level ground, and so does ground that is protected. The same
// wishes and number always give the same land. The shape of it is terrain.ts, stairs and bridges are links.ts. No screen.

import { finish, type Slices } from '../slices';
import { isHole, passable, tileAt, type IsoGrid, type IsoTile } from '../world/iso';
import { footprint, makeTile, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { isAir } from '../world/painterly/air';
import { DEFAULT_GROVE, type GroveLook } from '../world/painterly/groves';
import { flora, floats, isFlora, isUnknown } from '../world/painterly/pack';
import { coversEdge } from '../world/painterly/ledges';
import { newSoil } from '../world/painterly/soil';
import { isBlock } from '../world/secrets';
import { unrounded } from '../world/soft';
import { joinUp, places } from './links';
import { plantSteps } from './nature';
import { dice, flow, flowing, FOUR, route, shapeLand, spread } from './terrain';

/** What each kind of landscape is made of. The three first are the sliders, 0 to 100. */
export const KINDS = {
  'River valley': { hills: 45, water: 45, trees: 55, open: 50, river: true, lakes: 0.4, rock: 0.25 },
  Highlands: { hills: 90, water: 35, trees: 40, open: 40, river: true, lakes: 0.3, rock: 0.6 },
  'Deep forest': { hills: 30, water: 20, trees: 90, open: 35, river: false, lakes: 0.7, rock: 0.15 },
  'Lake land': { hills: 25, water: 70, trees: 50, open: 45, river: false, lakes: 2.6, rock: 0.2 },
  'Open meadow': { hills: 15, water: 25, trees: 18, open: 90, river: true, lakes: 0.3, rock: 0.1 },
  'Rocky hills': { hills: 75, water: 0, trees: 25, open: 55, river: false, lakes: 0.5, rock: 0.95 },
} as const;
export type LandKind = keyof typeof KINDS;
export const LAND_KINDS = Object.keys(KINDS) as LandKind[];

export interface LandLook {
  kind: LandKind;
  hills: number;
  water: number;
  trees: number;
  open: number; // glades, with room to fight
  trails: boolean;
  ends: boolean; // the start and the exit move, far from each other. Only for a whole level
  seed: number;
}
export const lookFor = (kind: LandKind, seed: number, trails = true, ends = false): LandLook => { const { hills, water, trees, open } = KINDS[kind]; return { kind, hills, water, trees, open, trails, ends, seed }; };

/** Everything it can change: not what lies outside the area, not protected ground, and not round what only works where it stands. */
function freeOf(l: Level, cells?: ReadonlySet<number>): Uint8Array {
  const { w, h, tiles } = l.grid, free = new Uint8Array(w * h);
  for (let k = 0; k < free.length; k++) free[k] = (!cells || cells.has(k)) && !tiles[k].keep ? 1 : 0;
  for (const t of l.things) if (tied(t)) for (const [x, y] of footprint(t)) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (tileAt(l.grid, x + i, y + j)) free[(y + j) * w + x + i] = 0;
  return free;
}
/** A gate stands in its gap and a boat on its water, so the land round them stays. */
const tied = (t: Thing) => t.kind === 'gate' || t.kind === 'crossing' || isBlock(t) || t.kind === 'hidden' || floats(t.kind);
/** What grew there, which makes room for what grows on the new land. Props, buildings and locked plants were placed on purpose. */
export const goes = (t: Thing) => isFlora(t.kind) && !t.locked && !isUnknown(t.kind) && !floats(t.kind) && !['prop', 'building'].includes(flora(t.kind).category);

/** True when nothing can come of it: too little land that may change. */
export const LEAST = 48;
export const roomIn = (l: Level, cells?: ReadonlySet<number>) => freeOf(l, cells).reduce((n, f) => n + f, 0);

export interface Made { level: Level; /** What grows where: thick, in the open, and by the water. */ groves: { cells: number[]; look: GroveLook }[] }

/** The land without its plants. The level itself is left alone. */
export const makeLand = (l: Level, look: LandLook, cells?: ReadonlySet<number>): Level => finish(landSteps(l, look, cells)).level;
export function* landSteps(l: Level, look: LandLook, cells?: ReadonlySet<number>): Slices<Made> {
  const { w, h } = l.grid, size = w * h, free = freeOf(l, cells), { seed } = look, kind = KINDS[look.kind], ends = look.ends && !cells;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  let things = l.things.filter((t) => !(goes(t) && free[t.y * w + t.x]));
  if (ends) things = things.filter((t) => t.kind !== 'exit');

  // ---------- what stands there needs level ground, with some room round it ----------
  const stood = new Uint8Array(size), busy = new Uint8Array(size), pads = new Uint16Array(size);
  const put = (x: number, y: number, room: number) => { if (!inside(x, y)) return; busy[y * w + x] = 1; for (let j = -room; j <= room; j++) for (let i = -room; i <= room; i++) if (inside(x + i, y + j)) stood[(y + j) * w + x + i] = 1; };
  for (const t of things) {
    if (isAir(t.kind) || isSound(t.kind) || t.kind === 'sunbeam' || (ends && t.kind === 'start')) continue;
    for (const [x, y] of footprint(t)) put(x, y, 1);
    put(t.x, t.y, 1);
    t.dog?.walk?.forEach(([x, y]) => put(x, y, 0));
    if (t.group?.from) put(t.group.from.x, t.group.from.y, 1);
  }
  let count = 0;
  for (let i = 0; i < size; i++) {
    if (!stood[i] || pads[i]) continue;
    const all = [i];
    pads[i] = ++count;
    for (const k of all) { const x = k % w, y = (k - x) / w; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const to = (y + b) * w + x + a; if (inside(x + a, y + b) && stood[to] && !pads[to]) (pads[to] = count), all.push(to); } }
  }
  yield;

  // ---------- the land ----------
  const was = l.grid.tiles, height = new Uint8Array(size), water = new Uint8Array(size);
  for (let k = 0; k < size; k++) (height[k] = was[k].h), (water[k] = was[k].water || was[k].ground === 'bridge' ? 1 : 0);
  const land = yield* shapeLand({ w, h, free, height, water, pads, relief: { hills: look.hills, water: look.water, river: kind.river, lakes: kind.lakes, seed } });
  const tiles = was.map((t, k): IsoTile => (free[k] ? makeTile(land.height[k], land.water[k] ? '~' : '.')! : { ...t }));
  const grid: IsoGrid = { w, h, tiles, soil: [...(l.grid.soil ?? newSoil(w, h))] };
  // Without ends of its own it begins where the squad does. Otherwise in the largest place there is.
  const spawn = things.find((t) => t.kind === 'start'), biggest = function* (): Slices<number> { const { of, size: n } = yield* places(grid); let best = 1; for (let i = 1; i < n.length; i++) if (n[i] > n[best]) best = i; return Math.max(0, of.indexOf(best)); };
  const begin = ends || !spawn ? yield* biggest() : spawn.y * w + spawn.x;
  yield* joinUp({ grid, free, busy, start: begin, seed });

  // ---------- where the squad goes ----------
  const { of } = yield* places(grid), main = of[begin], plain = (k: number) => of[k] === main && !tiles[k].ramp && tiles[k].ground !== 'bridge';
  const margin = (k: number, n: number) => { const x = k % w, y = (k - x) / w; return x >= n && y >= n && x < w - n && y < h - n; };
  /** Level, dry land all round, and nothing on it. */
  const roomy = (k: number, r: number) => { const x = k % w, y = (k - x) / w; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const n = (y + j) * w + x + i; if (!inside(x + i, y + j) || !plain(n) || tiles[n].h !== tiles[k].h || busy[n]) return false; } return true; };
  const walked = function* (from: number): Slices<Int32Array> {
    const far = new Int32Array(size).fill(-1), line = [from];
    far[from] = 0;
    for (let n = 0; n < line.length; n++) { if (n % 6000 === 5999) yield; const k = line[n], x = k % w, y = (k - x) / w; for (const [dx, dy] of FOUR) { const a = x + dx, b = y + dy, to = b * w + a; if (inside(a, b) && far[to] < 0 && of[to] === main && passable(grid, x, y, a, b)) (far[to] = far[k] + 1), line.push(to); } }
    return far;
  };
  if (ends) {
    /** One of the places furthest from here by foot. */
    const furthest = function* (from: number, what: number): Slices<number> {
      const far = yield* walked(from), spots: number[] = [];
      for (const r of [1, 0]) { for (let k = 0; k < size; k++) if (far[k] > 0 && margin(k, Math.min(3, Math.floor(Math.min(w, h) / 8))) && roomy(k, r)) spots.push(k); if (spots.length) break; }
      // Far to walk, but not just across the river either.
      const score = (k: number) => far[k] + 2 * Math.hypot((k % w) - (from % w), Math.floor(k / w) - Math.floor(from / w));
      if (!spots.length) return from;
      // The one at this place in a line from the best score to the least, without putting a hundred thousand of them in line.
      const place = Math.floor(dice(what, 1, seed, 60) * Math.min(spots.length, Math.max(1, spots.length * 0.04))), scores = Float64Array.from(spots, score), is = scores.slice().sort()[spots.length - 1 - place];
      let before = place - scores.reduce((n, s) => n + (s > is ? 1 : 0), 0);
      return spots.find((_, i) => scores[i] === is && before-- === 0)!;
    };
    const a = yield* furthest(begin, 1), b = yield* furthest(a, 2), low = tiles[a].h < tiles[b].h || (tiles[a].h === tiles[b].h && a > b), [from, to] = low ? [a, b] : [b, a]; // up the hill, as a story goes
    const { dx: _, dy: __, ...start } = spawn ?? { kind: 'start' as const, x: 0, y: 0 };
    things = [...things.filter((t) => t.kind !== 'start'), { ...start, x: from % w, y: Math.floor(from / w) }];
    if (to !== from) things.push({ kind: 'exit', x: to % w, y: Math.floor(to / w) });
    for (const k of [from, to]) busy[k] = 1;
  }

  // ---------- glades ----------
  const glade = new Uint8Array(size), glades: number[] = [], area = free.reduce((n, f) => n + f, 0);
  const clear = (k: number, r: number, n: number) => { const x = k % w, y = (k - x) / w, m = Math.ceil(r * 1.25); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const to = (y + j) * w + x + i; if (inside(x + i, y + j) && free[to] && Math.hypot(i, j) <= r * (0.75 + 0.5 * flow(x + i, y + j, 4, seed, 62 + n))) glade[to] = 1; } };
  const goals = things.filter((t) => t.kind === 'exit' || t.kind === 'checkpoint').map((t) => t.y * w + t.x), started = things.find((t) => t.kind === 'start'), first = started ? started.y * w + started.x : begin;
  for (const k of [first, ...goals]) if (of[k] === main) clear(k, 2.4, 0);
  const most = Math.round((area * look.open) / 100 / 170), gap = 9 + (100 - look.open) / 12;
  for (let i = 0; i < most * 14 && glades.length < most; i++) {
    if (i % 200 === 199) yield;
    const k = Math.floor(dice(i, 1, seed, 61) * size);
    if (!free[k] || !plain(k) || !roomy(k, 2) || [first, ...goals, ...glades].some((g) => Math.hypot(g % w - k % w, Math.floor(g / w) - Math.floor(k / w)) < gap)) continue;
    glades.push(k), clear(k, 2.6 + 2 * dice(i, 2, seed, 61), i + 1);
  }

  // ---------- trails ----------
  const trail = new Uint8Array(size);
  if (look.trails && of[first] === main) {
    const cliff = (k: number) => { const x = k % w, y = (k - x) / w; return FOUR.some(([dx, dy]) => { const n = tileAt(grid, x + dx, y + dy); return !n || n.water || n.h !== tiles[k].h; }); };
    const wind = flowing(5, seed, 70), costs = new Float64Array(size); // of each tile, worked out when someone comes by
    const costOf = (n: number) => (costs[n] ||= 1 + 9 * wind(n % w, Math.floor(n / w)) ** 2 + (tiles[n].ramp || tiles[n].ground === 'bridge' ? 0 : cliff(n) ? 2.5 : 0));
    const lead = function* (from: number, to: (k: number) => boolean): Slices<void> {
      for (const k of yield* route(w, h, from, to, (n, k) => { const x = k % w, y = (k - x) / w, a = n % w, b = (n - a) / w; if (of[n] !== main || !passable(grid, x, y, a, b)) return -1; return trail[n] ? 0.25 : costOf(n); })) trail[k] = 1;
    };
    for (const g of goals) if (of[g] === main) yield* lead(first, (k) => k === g);
    trail[first] = 1;
    // From some of the glades a path leads to the nearest trail, so there is something to find.
    for (const [i, g] of glades.entries()) if (dice(i, 3, seed, 61) < Math.min(0.6, 0.08 + 6 / glades.length) || (!goals.length && i < 3)) yield* lead(g, (k) => trail[k] === 1);
  }
  yield;

  // ---------- what the ground is ----------
  const soil = grid.soil!, row = w + 1, lay = (x: number, y: number, m: number) => { soil[y * row + x] = m; };
  const cliffs: number[] = [], wet: number[] = [], marks: number[] = [];
  for (let k = 0; k < size; k++) {
    const t = tiles[k], x = k % w, y = (k - x) / w;
    if (t.water || t.ground === 'bridge') wet.push(k);
    else if ((x + 1 < w && tiles[k + 1].h !== t.h) || (y + 1 < h && tiles[k + w].h !== t.h) || (x && tiles[k - 1].h !== t.h) || (y && tiles[k - w].h !== t.h)) cliffs.push(k);
    if (trail[k]) marks.push(k);
  }
  const toCliff = (yield* spread(w, h, cliffs, 4)).far, toWater = (yield* spread(w, h, wet, 4)).far, peak = tiles.reduce((n, t) => Math.max(n, t.h), 0);
  const deep = 0.72 - look.trees * 0.0042, forests = flowing(8, seed, 80), stones = flowing(5, seed, 81), damps = flowing(4, seed, 82);
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
    // A corner belongs to the four tiles round it. One that stays keeps its corners.
    let far = 9, water = 9, up = 0, open = 0, n = 0, ours = true;
    for (const [a, b] of [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]]) { if (!inside(a, b)) continue; const k = b * w + a; if (!free[k]) ours = false; (far = Math.min(far, toCliff[k])), (water = Math.min(water, toWater[k])), (up = Math.max(up, tiles[k].h)), (open += glade[k]), n++; }
    if (!ours) continue;
    const forest = forests(x, y), stony = stones(x, y), damp = damps(x, y);
    lay(x, y, water === 0 || (water === 1 && damp > 0.42) || (water === 2 && damp > 0.62) ? 5 : (far <= 1 && stony > 0.78 - 0.5 * kind.rock) || (peak > 1 && up === peak && stony > 0.8 - 0.35 * kind.rock) || stony > 0.98 - 0.36 * kind.rock ? 4 : open * 2 > n ? 0 : forest > deep ? 1 : 0);
  }
  yield;
  /** Lays a trail or bare earth, but never on ground that stays. */
  const over = (x: number, y: number, m: number) => { if (x >= 0 && y >= 0 && x <= w && y <= h && [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].every(([a, b]) => !inside(a, b) || free[b * w + a])) lay(x, y, m); };
  for (const [i, g] of [first, ...goals, ...glades].entries()) if (free[g] && dice(i, 4, seed, 61) < 0.55) { const x = g % w, y = Math.floor(g / w); for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const k = clampTo(y + b, h) * w + clampTo(x + a, w); if (Math.hypot(a, b) < 1 + 2.2 * flow(x + a, y + b, 3, seed, 83) && glade[k] && toWater[k] > 1) over(x + a, y + b, 2); } }
  for (const k of marks) { const x = k % w, y = (k - x) / w; if (tiles[k].ramp || tiles[k].ground === 'bridge') { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) over(x + a, y + b, 3); } else { const broad = flow(x, y, 6, seed, 86); over(x, y, 3); if (broad > 0.42) over(x + 1, y, 3); if (broad > 0.56) over(x, y + 1, 3), over(x + 1, y + 1, 3); } }

  // ---------- hills, where it goes up one step at a time ----------
  for (const k of unrounded(grid, (k) => !free[k] || !!pads[k])) tiles[k].soft = true;
  yield;

  // ---------- what grows ----------
  const beside = marks.length ? (yield* spread(w, h, marks, 2)).far : undefined, thick: number[] = [], light: number[] = [], bank: number[] = [];
  for (let k = 0; k < size; k++) {
    const t = tiles[k];
    if (!free[k] || t.water || t.ramp || t.ground === 'bridge' || isHole(t) || coversEdge(grid, k % w, Math.floor(k / w))) continue; // nothing grows over an edge that is hard to see as it is
    if (glade[k] || (beside && beside[k] <= 1)) light.push(k); else if (toWater[k] <= 2) bank.push(k); else thick.push(k);
  }
  const usual: GroveLook = { ...DEFAULT_GROVE, seed: seed % 10000 }, dense = (much: number) => Math.max(10, Math.min(300, Math.round(much / 5) * 5));
  const groves = look.trees ? [
    { cells: thick, look: { ...usual, preset: look.trees > 65 ? 'Forest edge' as const : 'Balanced' as const, density: dense(60 + look.trees * 2.4), cluster: 70 - Math.round(look.trees / 3), solids: true } },
    { cells: bank, look: { ...usual, preset: 'Damp bank' as const, density: dense(70 + look.trees * 1.2), solids: false } },
    { cells: light, look: { ...usual, preset: 'Sparse clearing' as const, density: dense(60 + look.trees), solids: false } },
  ].filter((g) => g.cells.length) : [];
  // Areas that were planted before lose what is not theirs any more.
  const old = (l.groves ?? []).map((g) => ({ ...g, cells: g.cells.filter((c) => !free[c]) })).filter((g) => g.cells.length);
  const trails = l.trails?.filter((t) => ![...t.line, ...t.gaps, ...t.tiles.map(([k]) => k)].some((k) => free[k])); // nor is a trail that was there one any more
  return { level: { ...l, grid, things, groves: old, ...(trails ? { trails } : {}) }, groves };
}
const clampTo = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));

/** The whole landscape, plants and all. */
export const landscape = (l: Level, look: LandLook, cells?: ReadonlySet<number>): Level => finish(landscapeSteps(l, look, cells));
export function* landscapeSteps(l: Level, look: LandLook, cells?: ReadonlySet<number>): Slices<Level> {
  const { level, groves } = yield* landSteps(l, look, cells);
  for (const g of groves) yield* plantSteps(level, g.look, g.cells);
  return level;
}
/** Puts it in the level. */
export function settleIn(l: Level, made: Level) { (l.grid = made.grid), (l.things = made.things), (l.groves = made.groves); if (made.trails) l.trails = made.trails; else delete l.trails; if (made.limits) l.limits = made.limits; else delete l.limits; }
