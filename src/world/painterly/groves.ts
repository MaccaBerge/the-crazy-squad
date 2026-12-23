// The nature brush of a Painterly Twilight level: scatters plants, stones and dead wood by the ground they stand on, in
// clumps, clear of paths and of ground the builder protects. A patch is saved with its area, its settings and its number, so
// it can be grown again. Rules from Phase 5E. No Phaser.

import { tileAt, type IsoGrid } from '../iso';
import { FLORA, flora, floats, headOf, looksOf, MATERIALS, type FloraId } from './pack';
import { originX, placed, touched, type Planted } from './place';
import { materialOf } from './soil';

export const PRESET_NAMES = ['Balanced', 'Forest edge', 'Damp bank', 'Sparse clearing'] as const;
export type GrovePreset = (typeof PRESET_NAMES)[number];
const PRESETS: Record<GrovePreset, readonly number[]> = { Balanced: [1, 1, 1, 1, 1, 1], 'Forest edge': [1.35, 1.1, 0.3, 0.2, 0.65, 0.7], 'Damp bank': [0.45, 0.35, 0.2, 0.1, 0.65, 1.7], 'Sparse clearing': [0.55, 0.55, 0.5, 0.4, 0.45, 0.55] };

/** By material: how likely a tile grows something, then its details, its shrubs and its solid things. A name twice counts twice. */
const RULES: readonly [number, string, string, string][] = [
  [0.38, 'grass-tuft grass-clump wildflowers herb grass-tuft maple-leaves curled-fern', 'round-shrub young-birch berry-bush fern', 'silver-birch stump'],
  [0.48, 'arching-fern curled-fern pinecone toadstools branch oak-leaf grass-clump', 'young-spruce juniper blueberry fern leaning-pine', 'spruce windswept-pine old-oak fallen-log bare-snag broken-trunk'],
  [0.035, 'pebbles twig oak-leaf', '', ''],
  [0.06, 'pebbles maple-leaves pinecone twig', '', ''],
  [0.26, 'flat-slate moss-stone pebbles pebbles grass-tuft', 'loose-stones', 'moss-boulder slate-outcrop'],
  [0.37, 'reeds reeds moss-stone herb arching-fern curled-fern', 'fern blueberry', ''],
];
const POOLS = RULES.map(([, ...lists]) => lists.map((s) => (s ? s.split(' ').map((n) => `twilight-${n}` as FloraId) : [])));

/** What the asset library adds to the pools: by material, then details, shrubs and solid things, each with how much it weighs. */
function added(): { id: FloraId; weight: number }[][][] {
  const out: { id: FloraId; weight: number }[][][] = MATERIALS.map(() => [[], [], []]);
  for (const a of FLORA.values()) {
    const grows = a.card?.grows;
    if (!grows || a.card!.retired || floats(a.id) || headOf(a.id) !== a.id) continue;
    for (const m of grows.on) out[MATERIALS.indexOf(m)][a.collision.length ? 2 : a.category === 'detail' ? 0 : 1].push({ id: a.id, weight: grows.often / 100 });
  }
  return out;
}
/** One of a pool, by a number from 0 to 1. Those of the library come after the others, so nothing changes without them. */
function choose(own: readonly FloraId[], more: readonly { id: FloraId; weight: number }[], roll: number): FloraId {
  let left = roll * more.reduce((n, m) => n + m.weight, own.length);
  if (left < own.length) return own[Math.floor(left)];
  left -= own.length;
  for (const m of more) if ((left -= m.weight) < 0) return m.id;
  return more[more.length - 1].id;
}

export interface GroveLook {
  preset: GrovePreset;
  seed: number;
  density: number; // per cent
  cluster: number; // per cent: 0 even, 100 in clumps
  solids: boolean; // trees, boulders and logs too
  shrubs: boolean;
  details: boolean;
  keepClear: boolean; // nothing on trails and packed earth
}
export interface Grove extends GroveLook {
  id: number;
  version: 1; // of the rules it was grown with
  cells: number[]; // the tiles it covers, y * w + x, in order
}
export const DEFAULT_GROVE: Readonly<GroveLook> = { preset: 'Balanced', seed: 57, density: 100, cluster: 62, solids: false, shrubs: true, details: true, keepClear: true };
export const GROVE_RANGES = { density: [10, 300], cluster: [0, 100], seed: [0, 9999] } as const;

export interface GroveFile extends Partial<GroveLook> { id: number; version: 1; x: number; y: number; rows: string[] }
/** Its area as rows of characters, cut to where it is. */
export function writeGrove(g: Grove, w: number): GroveFile {
  const xs = g.cells.map((c) => c % w), ys = g.cells.map((c) => Math.floor(c / w)), x = Math.min(...xs), y = Math.min(...ys), on = new Set(g.cells);
  const rows = Array.from({ length: Math.max(...ys) - y + 1 }, (_, j) => Array.from({ length: Math.max(...xs) - x + 1 }, (_, i) => (on.has((y + j) * w + x + i) ? '#' : '.')).join(''));
  const { preset, seed, density, cluster, solids, shrubs, details, keepClear } = g;
  return { id: g.id, version: 1, preset, seed, density, cluster, solids, shrubs, details, keepClear, x, y, rows };
}
const within = (n: unknown, [lo, hi]: readonly [number, number], usual: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : usual);
export function readGrove(f: GroveFile, grid: IsoGrid): Grove | undefined {
  if (!f || !Number.isInteger(f.id) || f.version !== 1 || !Array.isArray(f.rows)) throw new Error('A planted area of this level can\'t be read, or it comes from a newer editor.');
  const cells = f.rows.flatMap((r, j) => [...String(r)].flatMap((c, i) => (c === '#' && tileAt(grid, f.x + i, f.y + j) ? [(f.y + j) * grid.w + f.x + i] : [])));
  const yes = (v: unknown, usual: boolean) => (typeof v === 'boolean' ? v : usual), d = DEFAULT_GROVE;
  return cells.length ? {
    id: f.id, version: 1, preset: PRESET_NAMES.includes(f.preset!) ? f.preset! : 'Balanced', seed: within(f.seed, GROVE_RANGES.seed, d.seed), density: within(f.density, GROVE_RANGES.density, 100), cluster: within(f.cluster, GROVE_RANGES.cluster, d.cluster),
    solids: yes(f.solids, false), shrubs: yes(f.shrubs, true), details: yes(f.details, true), keepClear: yes(f.keepClear, true), cells,
  } : undefined;
}

function random(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1597334677);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Sprout extends Planted { kind: FloraId; dx: number; dy: number; flip: boolean; says?: string }
export interface Around {
  standing: readonly (Planted & { kind: FloraId })[]; // plants that stay
  taken: ReadonlySet<number>; // tiles with anything else on them, water, stairs
  guarded: ReadonlySet<number>; // tiles nothing may grow on or hide
}

/** What grows on a grid with these settings: the same for the same number. One thing a tile, trees first. */
export function scatter(g: IsoGrid, look: GroveLook, cells: Iterable<number>, around: Around): Sprout[] {
  const { w, h } = g, { seed, solids, shrubs, details, keepClear } = look, density = look.density / 100, cluster = look.cluster / 100, weight = PRESETS[look.preset];
  const occupied = new Set([...around.taken, ...around.guarded]), selected = new Set(cells), items: Sprout[] = [], roots: { X: number; Y: number; r: number; tree: boolean; of: FloraId; at: Planted }[] = [], more = added();
  const size = (id: FloraId) => { const a = flora(id); return a.category === 'detail' ? 4 : a.canopy ? 24 : 13; };
  const reserve = (t: Planted & { kind: FloraId }) => {
    const a = flora(t.kind), p = placed(a, t);
    occupied.add(t.y * w + t.x);
    for (const b of touched(p.blockers)) occupied.add(b.y * w + b.x);
    roots.push({ X: p.x - p.y, Y: (p.x + p.y) / 2, r: size(t.kind), tree: a.canopy, of: headOf(t.kind), at: t });
  };
  around.standing.forEach(reserve);
  const trees = roots.filter((p) => p.tree), candidates: { k: number; priority: number; t: Sprout }[] = [];
  for (const c of [...selected].sort((a, b) => a - b)) {
    const x = c % w, y = Math.floor(c / w), { m, edge, clear } = materialOf(g, x, y);
    if (clear && keepClear) continue;
    const roll = (k: number) => random(x, y, seed * 31 + k), X = 16 * (x - y), Y = 8 * (x + y + 1);
    const near = trees.some((p) => Math.hypot(p.X - X, p.Y - Y) < 32);
    const noise = random(x >> 2, y >> 2, seed) + random((x + 2) >> 2, (y + 1) >> 2, seed + 11) - 1;
    if (roll(0) >= RULES[m][0] * weight[m] * density * Math.max(0.12, 1 + cluster * noise * 1.6) * (edge ? 1.3 : 1) * (near ? 1.35 : 1)) continue;
    const k = solids && !clear && !edge && !near && POOLS[m][2].length + more[m][2].length && roll(1) < 0.15 ? 2 : shrubs && !clear && !near && POOLS[m][1].length + more[m][1].length && roll(2) < 0.28 ? 1 : 0;
    if (!k && !details) continue;
    if (!POOLS[m][k].length && !more[m][k].length) continue;
    const kind = choose(POOLS[m][k], more[m][k], roll(3)), looks = looksOf(kind), off = (n: number) => (k ? 0 : 2 * Math.floor(roll(n) * 5) - 4);
    candidates.push({ k, priority: roll(6), t: { kind: looks[Math.floor(roll(8) * looks.length)], x, y, dx: off(4), dy: off(5), flip: roll(7) < 0.5 && flora(kind).card?.mirror !== false } });
  }
  const guards = [...around.guarded].map((c) => ({ x: 16 * (c % w - Math.floor(c / w)), y: 8 * (c % w + Math.floor(c / w) + 1) }));
  for (const { t } of candidates.sort((a, b) => b.k - a.k || b.priority - a.priority)) {
    const a = FLORA.get(t.kind)!, p = placed(a, t), X = p.x - p.y, Y = (p.x + p.y) / 2, r = size(t.kind), high = tileAt(g, t.x, t.y)!.h;
    if (roots.some((q) => Math.hypot(q.X - X, q.Y - Y) < (q.r + r) * (q.r === 4 || r === 4 ? 0.65 : 1))) continue;
    const of = headOf(t.kind), apart = flora(of).card?.grows?.apart ?? 0;
    if (apart && roots.some((q) => q.of === of && Math.hypot(q.at.x - t.x, q.at.y - t.y) < apart)) continue;
    if ([t, ...touched(p.blockers)].some(({ x, y }) => x < 0 || y < 0 || x >= w || y >= h || occupied.has(y * w + x) || !selected.has(y * w + x) || tileAt(g, x, y)!.h !== high || (p.blockers.length > 0 && materialOf(g, x, y).clear))) continue;
    if (a.category !== 'detail') { // nothing that would hide protected ground or whoever stands on it
      const [left, top, right, bottom] = a.bounds, ox = originX(a, t.flip), from = X + (t.flip ? a.w - right : left) - ox, to = X + (t.flip ? a.w - left : right) - ox;
      if (guards.some((q) => q.x + 9 > from && q.x - 9 < to && q.y > Y + top - a.anchor[1] && q.y - 24 < Y + bottom - a.anchor[1])) continue;
    }
    items.push(t), reserve(t);
  }
  return items;
}
