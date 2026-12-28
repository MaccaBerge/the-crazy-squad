// The tilesets of the Painterly Twilight: cliff walls, grounds and stairs, each a picture and a description in a folder of its own
// (docs/tilesets.md). Any wall goes under any ground, and every ground meets every other. All of them lie in one sheet,
// below the first pictures of `twilight-pass`, so a level with many costs a frame no more than one with none.
// tilesetArt.ts paints that sheet. No Phaser.

import { MATERIALS } from './materials';

export type SetKind = 'wall' | 'ground' | 'stairs';
export interface Tileset {
  id: string;
  name: string;
  kind: SetKind;
  size: readonly [number, number]; // px of its picture
  file: string;
  /** A wall: rows of 16 px from its top edge, rows between that repeat, rows at its foot, and whether a last row is for walls of one step. */
  top: number;
  middle: number;
  foot: number;
  single: boolean;
  /** A ground: the first ground it is most like. What grows there, how it sounds and how it holds puddles go by that. */
  like: number;
  /** A ground: px that hang over the edge of a cliff, drawn below the rest of its picture. 0 for none. */
  lip: number;
  /** Where it lies in the sheet, in px. */
  x: number;
  y: number;
}

/** What a picture has to measure up to. The same words for whoever draws it. */
export function readTileset(d: unknown, file: string): { set?: Tileset; faults: string[] } {
  const c = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>, faults: string[] = [], no = (why: string) => void faults.push(why);
  const whole = (k: string, least: number, most: number, usual: number) => { const v = c[k] ?? usual; if (Number.isInteger(v) && (v as number) >= least && (v as number) <= most) return v as number; no(`"${k}" must be a whole number from ${least} to ${most}.`); return usual; };
  if (typeof c.id !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(c.id)) no('"id" must be small letters, numbers and dashes, such as "grey-rock".');
  else if ((MATERIALS as readonly string[]).includes(c.id)) no(`"${c.id}" is the name of a ground that is in the game already.`);
  if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 40) no('"name" must be 1 to 40 letters.');
  if (c.kind !== 'wall' && c.kind !== 'ground' && c.kind !== 'stairs') return no('"kind" must be "wall", "ground" or "stairs".'), { faults };
  const size = Array.isArray(c.size) && c.size.length === 2 && c.size.every((n) => Number.isInteger(n) && n > 0 && n <= 512) ? (c.size as [number, number]) : undefined;
  if (!size) return no('"size" must be the width and height of the picture in px, such as [128, 64].'), { faults };
  const [w, h] = size, wall = c.kind === 'wall', ground = c.kind === 'ground';
  const top = whole('top', 1, 4, 1), middle = whole('middle', 1, 8, 1), foot = whole('foot', 0, 4, 1), single = c.single === true, lip = ground ? whole('lip', 0, 12, 0) : 0;
  if (wall && (w % 16 || w > 256 || h !== 16 * (top + middle + foot + (single ? 1 : 0)))) no(`A wall is a number of tiles wide, 16 px each and at most 16 of them, and has 16 px for each of its rows: ${16 * (top + middle + foot + (single ? 1 : 0))} px high here.`);
  if (ground && (w % 32 || (h - lip) % 16 || w > 128 || h - lip > 64)) no('A ground is 32, 64, 96 or 128 px wide and 16, 32, 48 or 64 px high, and its lip comes below that.');
  if (c.kind === 'stairs' && (h !== 32 || w % 32 || w > 256)) no('Stairs are 32 × 32 px, or several of those side by side.');
  const like = ground ? MATERIALS.indexOf(c.like as never) : 0;
  if (like < 0) no(`"like" must be one of ${MATERIALS.join(', ')}.`);
  return faults.length ? { faults } : { faults, set: { id: c.id as string, name: (c.name as string).trim(), kind: c.kind, size, file, top, middle, foot, single, like, lip, x: 0, y: 0 } };
}

// ---------- what there is ----------

const SETS = new Map<string, Tileset>();
/** Every ground by its number in `grid.soil`: the six of Phase 5I, then those of the tilesets. The numbers are only good while the game runs. */
const grounds: string[] = [...MATERIALS];
const alike: number[] = MATERIALS.map((_, i) => i);
/** How wide the sheet is, and how high the pictures are that were there first. */
export const WIDE = 1024, FIRST = 32;
const PIECE = 32; // px: a piece of wall as both sides of the land, and stairs
/** Where the next one goes: side by side while there is room, then in a new row below the highest. */
let left = 0, top = FIRST, under = FIRST;
/** Room in the sheet. A ground has a rim of itself on two sides, so that no tile of it is cut in two, and its lip below that. */
const roomFor = ({ kind, size: [w, h], lip }: Tileset): [number, number] => (kind === 'wall' ? [2 * w, 2 * h] : kind === 'stairs' ? [w, h] : [Math.max(w + 16, lip ? 2 * w : 0), h - lip + 8 + (lip ? PIECE : 0)]);

/** Takes a tileset into use. */
export function addTileset(set: Tileset) {
  const had = SETS.get(set.id), [w, h] = roomFor(set);
  if (had && had.kind === set.kind && String(roomFor(had)) === String([w, h])) (set.x = had.x), (set.y = had.y);
  else {
    if (left + w > WIDE) (left = 0), (top = under);
    (set.x = left), (set.y = top), (left += w), (under = Math.max(under, top + h));
  }
  SETS.set(set.id, set);
  if (set.kind === 'ground') alike[groundNumber(set.id)] = set.like;
  return set;
}
export const tilesets = (kind: SetKind): Tileset[] => [...SETS.values()].filter((s) => s.kind === kind);
export const tileset = (id: string | undefined, kind: SetKind): Tileset | undefined => { const s = id === undefined ? undefined : SETS.get(id); return s?.kind === kind ? s : undefined; };
/** How high the sheet is with all of them in it. */
export const sheetHigh = () => under;

/** The number of a ground. One this version has not got gets one too, so the level keeps it. */
export function groundNumber(id: string): number {
  const n = grounds.indexOf(id);
  return n >= 0 ? n : (alike.push(0), grounds.push(id) - 1);
}
export const groundId = (n: number) => grounds[n];
/** The one of the first six that a ground is most like. */
export const likeOf = (n: number) => alike[n];
/** How many grounds there are by now. */
export const groundCount = () => grounds.length;
export const isGround = (id: unknown): boolean => typeof id === 'string' && ((MATERIALS as readonly string[]).includes(id) || SETS.get(id)?.kind === 'ground');

// A level file names the tilesets it uses once, and has a letter for each of them in its rows.
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ...Array.from({ length: 200 }, (_, i) => String.fromCharCode(0x100 + i))];
/** The letter of a tileset. It joins the names when it isn't there yet. */
export function letterOf(id: string, names: string[]): string { const n = names.indexOf(id); return LETTERS[n >= 0 ? n : names.push(id) - 1]; }
export const namedBy = (letter: string, names: readonly string[]): string | undefined => names[LETTERS.indexOf(letter)];
/** The names in a level file. One this version hasn't got stays, and is drawn as the first of its kind. */
export function readNames(names: unknown): string[] {
  if (names === undefined) return [];
  if (!Array.isArray(names) || names.length > LETTERS.length || !names.every((n) => typeof n === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(n))) throw new Error('The tilesets of this level can\'t be read.');
  return names;
}
/** A ground as one character: a digit for the first six. */
export const soilMark = (n: number, names: string[]) => (n < MATERIALS.length ? String(n) : letterOf(grounds[n], names));
export function soilFrom(c: string, names: readonly string[]): number | undefined {
  if (c >= '0' && c <= '5') return +c;
  const id = namedBy(c, names);
  return id === undefined ? undefined : groundNumber(id);
}

const named = new Map<string, number>();
/** A number for the name of a tileset, 0 for none. */
export function setNumber(id: string | undefined): number { if (id === undefined) return 0; let n = named.get(id); if (n === undefined) named.set(id, (n = named.size + 1)), ids.push(id); return n; }
const ids: string[] = [];
export const setNamed = (n: number): string | undefined => ids[n - 1];

const mod = (a: number, b: number) => ((a % b) + b) % b;
/** A place in the sheet. */
export interface Place { sx: number; sy: number }
/** Where a piece of wall is: `along` the wall in tiles, `down` steps from its top edge and `up` from its foot. */
export function wallAt(s: Tileset, along: number, down: number, up: number): Place {
  const rows = s.top + s.middle + s.foot, row = !down && !up && s.single ? rows : down < s.top ? down : up < s.foot ? rows - 1 - up : s.top + ((down - s.top) % s.middle);
  return { sx: s.x + mod(along, s.size[0] / 16) * PIECE, sy: s.y + row * PIECE };
}
export const stairsAt = (s: Tileset, v: number): Place => ({ sx: s.x + (v % (s.size[0] / 32)) * PIECE, sy: s.y });
/** What hangs over the edge along a wall. */
export const lipAt = (s: Tileset, along: number): Place => ({ sx: s.x + mod(along, s.size[0] / 16) * PIECE, sy: s.y + s.size[1] - s.lip + 8 });
/** What a ground has on this tile. It is one picture that runs on over the level. */
export const groundAt = (s: Tileset, x: number, y: number): Place => ({ sx: s.x + 16 * mod(x - y, s.size[0] / 16), sy: s.y + 8 * mod(x + y, (s.size[1] - s.lip) / 8) });

/** `mask`: the corners it lies on. 1 north, 2 east, 4 south, 8 west. The shader frays its edge between them (glsl.ts). */
export interface Layer extends Place { mask: number }
/** The four corners as the first six grounds have them, and what lies over that, from the lowest. */
export function layersAt(corners: readonly number[], x: number, y: number): { base: readonly number[]; over: Layer[] } {
  if (corners.every((c) => c < MATERIALS.length)) return { base: corners, over: [] };
  const over: Layer[] = [], first = corners.some((c) => c < MATERIALS.length);
  for (const n of [...new Set(corners)].sort((a, b) => a - b)) {
    const s = n < MATERIALS.length ? undefined : tileset(grounds[n], 'ground');
    // The lowest of them lies under all the others, so nothing shines through between two that meet.
    if (s) over.push({ ...groundAt(s, x, y), mask: !first && !over.length ? 15 : corners.reduce((m, c, i) => m | (c === n ? 1 << i : 0), 0) });
  }
  // Under a new ground lies what is beside it, so that its edge is the only one there.
  return { base: corners.map((c, i) => (c < MATERIALS.length ? c : [corners[(i + 1) % 4], corners[(i + 3) % 4], corners[(i + 2) % 4]].find((o) => o < MATERIALS.length) ?? alike[c])), over };
}

// ---------- those that come with the game ----------

const shipped = (files: Record<string, unknown>) => { for (const [path, d] of Object.entries(files)) { const { set, faults } = readTileset(d, path.replace(/^\/public\//, '').replace(/\.json$/, '.png')); if (set) addTileset(set); else console.warn(`Tileset ${path}: ${faults.join(' ')}`); } };
shipped(import.meta.glob('/public/assets/iso/tilesets/*/*.json', { eager: true, import: 'default' }));
