// The Painterly Twilight art, Phase 5I: every sheet, frame and plant there is, under names that stay the same. The game and
// the level editor both take their pictures from here, so neither can draw something the other doesn't know. No Phaser.

import { isLib, libId, readCard, toFlora, type Card, type LibId } from '../../library/card';
import type { Solid } from '../../library/shapes';
import squad from './squad-64.json';
import vegetation from './vegetation.json';

/** The pictures, as files in public/assets/iso/painterly. */
export const SHEETS = { 'terrain-0': [1728, 1536], 'terrain-1': [1728, 1536], trees: [384, 96], props: [384, 96], details: [128, 32], 'twilight-pass': [1024, 32], water: [2592, 256] } as const;
export type SheetName = keyof typeof SHEETS;
export const sheetFile = (name: SheetName) => `assets/iso/painterly/${name}.png`;

// ---------- the ground ----------

export { isMaterial, MATERIALS, type Material } from './materials';

/** One of eight finished pictures for a tile, always the same one for the same place. */
export function variation(x: number, y: number) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return h >>> 29;
}
/** Where a ground diamond is: its material at the north, east, south and west corner, and which of the eight pictures. */
export function groundCut(n: number, e: number, s: number, w: number, v: number) {
  const frame = n + 6 * e + 36 * s + 216 * w + 1296 * (v & 3);
  return { sheet: v >> 2 ? 'terrain-1' : 'terrain-0', x: 32 * (frame % 54), y: 16 * Math.floor(frame / 54) } as const;
}

// ---------- the river pass ----------

/** The frames of `twilight-pass`, 32 × 32 each. The first 24 are Phase 5I's river, which `water` has taken over from. */
export const PASS = { size: 32, deck: 24, face: 25, stairs: 26, fall: 27, falls: 3, nearRail: 30, farRail: 31 } as const;

// ---------- plants, stones and dead wood ----------

export const FLORA_IDS = [
  'twilight-spruce', 'twilight-windswept-pine', 'twilight-silver-birch', 'twilight-old-oak',
  'twilight-round-shrub', 'twilight-blueberry', 'twilight-young-spruce', 'twilight-young-birch', 'twilight-moss-boulder', 'twilight-slate-outcrop', 'twilight-stump', 'twilight-fallen-log',
  'twilight-bare-snag', 'twilight-exposed-roots', 'twilight-fern', 'twilight-berry-bush', 'twilight-juniper', 'twilight-broken-trunk', 'twilight-leaning-pine', 'twilight-loose-stones',
  'twilight-grass-tuft', 'twilight-grass-clump', 'twilight-reeds', 'twilight-arching-fern', 'twilight-curled-fern', 'twilight-maple-leaves', 'twilight-oak-leaf', 'twilight-pebbles',
  'twilight-flat-slate', 'twilight-moss-stone', 'twilight-twig', 'twilight-toadstools', 'twilight-wildflowers', 'twilight-herb', 'twilight-pinecone', 'twilight-branch',
] as const;
/** One of these, or something from the asset library (src/library). */
export type FloraId = (typeof FLORA_IDS)[number] | LibId;
export type FloraCategory = 'tree' | 'understory' | 'sapling' | 'stone' | 'deadwood' | 'detail' | 'prop' | 'building';
export interface Flora {
  id: FloraId;
  category: FloraCategory;
  sheet: 'trees' | 'props' | 'details' | 'library'; // library: a file of its own
  w: number; // px of the picture
  h: number;
  sx: number;
  sy: number;
  anchor: number[]; // the foot, in the picture
  bounds: number[]; // left, top, right, bottom of what shows
  layer: string; // 'ground': always under whoever walks there (layers.ts)
  collision: number[][]; // the middles of 5 px circles nobody walks through, in world px from the foot
  shapes?: readonly Solid[]; // or its solid ground as it was drawn, in tiles, for what is in the asset library
  wide?: boolean; // takes up ground of its own, more than a trunk does
  height: number; // how high it blocks sight and shots
  fade: boolean; // turns see-through when the squad's active member is behind it
  canopy: boolean; // has a crown: casts a long shadow
  wind: boolean;
  card?: Card; // what the asset library knows of it
}
type Own = Omit<Flora, 'w' | 'h' | 'card'> & { size: number };
export const FLORA = new Map((vegetation.assets as Own[]).map(({ size, ...a }): [FloraId, Flora] => [a.id, { ...a, w: size, h: size }]));

/** Takes an asset into use, or the newer one of the same name. */
export function shelve(card: Card) { const a = toFlora(card); FLORA.set(a.id, a); return a; }
for (const c of Object.values(import.meta.glob('/public/assets/library/*/*.json', { eager: true, import: 'default' }))) { const { card } = readCard(c); if (card) shelve(card); }

/** Something of the library that this version has not got: a box with a question mark, so the level still opens and keeps it. */
const unknown = new Map<FloraId, Flora>();
function standIn(id: FloraId): Flora {
  let a = unknown.get(id);
  if (!a) unknown.set(id, (a = { id, category: 'prop', sheet: 'library', w: 24, h: 28, sx: 0, sy: 0, anchor: [12, 21], bounds: [0, 0, 24, 28], layer: 'standing', collision: [[0, 0]], height: 0, fade: false, canopy: false, wind: false }));
  return a;
}
export const isFlora = (k: unknown): k is FloraId => FLORA.has(k as FloraId) || isLib(k);
export const flora = (id: FloraId): Flora => FLORA.get(id) ?? standIn(id);
/** In the library, but not in this version of the game. */
export const isUnknown = (k: unknown): boolean => isLib(k) && !FLORA.has(k);
/** Something can have a second drawing that shows it from behind. With both flipped, that is all four directions. This is the first one. */
export const frontOf = (k: FloraId): FloraId => { const of = FLORA.get(k)?.card?.back, front = of ? FLORA.get(libId(of)) : undefined; return front && !front.card?.back ? front.id : k; };
/** The drawing from behind, if there is one. */
export function backOf(k: FloraId): FloraId | undefined { for (const a of FLORA.values()) if (a.card?.back && !a.card.retired && a.id !== k && frontOf(a.id) === k) return a.id; }
/** May be flipped. */
export const mirrors = (k: FloraId): boolean => flora(k).card?.mirror !== false;
/** Which drawing shows it turned one step on, and whether that is flipped: a quarter round each time, when it has all four. */
export function nextWay(kind: FloraId, flip = false): { kind: FloraId; flip: boolean } {
  const front = frontOf(kind), back = backOf(front), ways = [front, ...(back ? [back] : [])].flatMap((k) => (mirrors(k) ? [false, true] : [false]).map((f) => ({ kind: k, flip: f })));
  return ways[(ways.findIndex((w) => w.kind === kind && w.flip === flip) + 1) % ways.length];
}
/** Several drawings can be one thing with several looks: each names the one it belongs to. This is that one. */
export const headOf = (id: FloraId): FloraId => { const k = frontOf(id), of = FLORA.get(k)?.card?.of; return of && FLORA.has(libId(of)) ? libId(of) : k; };
/** All the looks of what this is one of, always in the same order. The first is the one the others belong to. */
export function looksOf(k: FloraId): FloraId[] {
  const head = headOf(k);
  return isLib(head) ? [head, ...[...FLORA.values()].filter((a) => a.card?.of && a.id !== head && headOf(a.id) === head && !a.card.retired).map((a) => a.id).sort()] : [head];
}
/** The looks that face the way this one does. */
export const looksFacing = (k: FloraId): FloraId[] => (frontOf(k) === k ? looksOf(k) : looksOf(k).flatMap((l) => backOf(l) ?? []));
/** These, and all that they can turn into when the squad breaks, opens or picks them up. Only what this version has. */
export function andLater(ids: Iterable<FloraId>): Set<FloraId> {
  const all = new Set(ids);
  for (const k of all) { const then = FLORA.get(k)?.card?.action?.then; if (then && FLORA.has(libId(then))) all.add(libId(then)); }
  return all;
}
/** Stands on water. */
export const floats = (k: unknown): boolean => isLib(k) && FLORA.get(k)?.card?.on === 'water';
/** Nobody walks through it. */
export const blocks = (a: Flora): boolean => a.collision.length > 0 || !!a.shapes?.length;
export const isSolidFlora = (k: unknown): k is FloraId => isFlora(k) && blocks(flora(k));
/** So small that something else may stand on its tile. */
export const isDetail = (k: unknown): k is FloraId => isFlora(k) && flora(k).category === 'detail';

// ---------- the palette ----------

export const SQUAD_64: readonly string[] = Object.values(squad).flat();
/** What lies outside the level. */
export const INK = 0x050219;

/** What an editor level can hold that Phase 5I has no picture for. Shown to whoever builds; never drawn with older art. */
export const MISSING = {
  cabin: 'Cabins have no Painterly Twilight art yet.',
  tall: 'Tall grass has no Painterly Twilight art yet. Grass clumps bend for the squad too.',
  snow: 'Snow has no Painterly Twilight art yet.',
} as const;
