// The Painterly Twilight look: six kinds of ground that meet in soft edges, plants of its own, and the older terrain art
// in its colours. The game (isoView.ts) and the level editor (editor/art.ts) both draw from here. No Phaser.

import { tileAt, type IsoGrid } from './iso';
import { dirtAt } from './tileLook';

// ---------- the ground ----------

/** Kinds of ground that lie on a tile's north corner, like a path does. Only this look draws them; the others show earth as path. */
export const FLOORS = ['deep', 'earth', 'rock', 'wet'] as const;
export type Floor = (typeof FLOORS)[number];
export const isFloor = (k: unknown): k is Floor => (FLOORS as readonly unknown[]).includes(k);

const GRASS = 0, TRAIL = 3;
const NUMBER: Record<Floor, number> = { deep: 1, earth: 2, rock: 4, wet: 5 }; // the order in the picture, art/twilight.mjs
const LETTER: Record<Floor, string> = { deep: 'd', earth: 'e', rock: 'r', wet: 'w' };
type Corners = readonly [number, number, number, number];

/** The material on each corner of a tile: north, east, south, west. The ground runs on past the level's edge. */
export function cornersOf(g: IsoGrid, x: number, y: number): Corners {
  const piece = tileAt(g, x, y)?.piece;
  if (piece?.[0] === 'p') return [1, 2, 4, 8].map((bit) => (+piece.slice(1) & bit ? TRAIL : GRASS)) as unknown as Corners;
  const at = (i: number, j: number) => {
    const a = Math.min(i, g.w - 1), b = Math.min(j, g.h - 1), floor = tileAt(g, a, b)?.floor;
    return floor ? NUMBER[floor] : dirtAt(g, a, b) ? TRAIL : GRASS;
  };
  return [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)];
}

/** Which corners of a tile are path or bare ground: 1 or 0 for north, east, south, west. */
export const bareCorners = (g: IsoGrid, x: number, y: number) => cornersOf(g, x, y).map((m) => +(m > NUMBER.deep));
/** Is most of this tile bare, so no small plants grow on it? */
export const isBare = (g: IsoGrid, x: number, y: number) => bareCorners(g, x, y).filter(Boolean).length > 1;

/** The level file's `floor` key: a letter where one of these kinds lies on a tile's north corner, or nothing when there is none. */
export function writeFloors(g: IsoGrid): string[] | undefined {
  if (!g.tiles.some((t) => t.floor)) return;
  return Array.from({ length: g.h }, (_, y) => g.tiles.slice(y * g.w, (y + 1) * g.w).map((t) => (t.floor ? LETTER[t.floor] : '.')).join(''));
}
/** Anything unreadable is left out. */
export function readFloors(g: IsoGrid, rows: unknown) {
  if (!Array.isArray(rows)) return;
  g.tiles.forEach((t, i) => {
    const row = rows[Math.floor(i / g.w)], floor = typeof row === 'string' ? FLOORS.find((f) => LETTER[f] === row[i % g.w]) : undefined;
    if (floor) layFloor(t, floor);
  });
}
/** Puts a kind of ground on a corner. Earth is also a path, so everything that keeps off paths keeps off it. */
export function layFloor(t: IsoGrid['tiles'][number], floor: Floor) {
  t.floor = floor;
  if (floor === 'earth') t.path = true;
  else delete t.path;
}

/** The picture of the ground: each material is a square of this many px that repeats, under each other. */
export const FIELD = 256;
export const PIECE = { w: 64, h: 32 };
const W = 32, H = 16; // a tile in this look's own px, which are two art px each

// Where the edge between two materials runs: it wanders, but starts and ends the same on both sides of every tile edge.
const { sin, cos, PI } = Math, SHAPES = 16;
const shapes = Array.from({ length: SHAPES }, (_, seed) => Array.from({ length: 1024 }, (_, n) => {
  const x = n & 31, y = n >> 5, a = (x * 2 * PI) / 31, b = (y * 2 * PI) / 31, shift = sin(a / 2) * sin(b / 2) * ((seed % 7) - 3) * 1.22;
  const u = x / 31 + sin(a / 2) * (0.067 * sin(2 * b + a + shift) + 0.033 * cos(5 * b - a - shift) + 0.026 * sin(11 * b + a));
  const v = y / 31 + sin(b / 2) * (0.065 * cos(2 * a - b + shift) + 0.036 * sin(4 * a + b - shift) + 0.028 * cos(10 * a - b));
  return { near: [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], ruff: sin(a * 6 + b * 3) + cos(a * 3 - b * 5) };
}));

/** The line drawn where material `k` meets `s`, `d` from the edge, or undefined where `k` shows as it is. */
function rim(k: number, s: number, d: number, ruff: number): number | undefined {
  const turf = k <= 1, other = s <= 1;
  if (turf && !other) return d < 0.055 + 0.025 * ruff ? 0x255c5e : d < 0.18 && ruff > 0.54 ? 0x1e5053 : undefined;
  if (other && !turf) return d < 0.09 ? (k === 5 ? 0x0b2530 : 0x414054) : d < 0.19 + 0.04 * ruff ? 0x554b68 : d < 0.31 + 0.04 * ruff && k !== 5 ? 0x696078 : undefined;
  if (k === 3) return d < 0.17 + 0.04 * ruff ? 0x82758e : undefined;
  if (k === 2 && s === 3) return d < 0.08 && ruff > 0.45 ? 0x9889a6 : undefined;
  if (k === 4) return d < 0.095 ? 0x414054 : undefined;
  if (s === 5) return d < 0.25 + 0.06 * ruff ? 0x565067 : undefined;
  return k === 0 && s === 1 && d < 0.23 && ruff < 0 ? 0x0b2530 : undefined;
}

/**
 * Paints one tile's top, 64 × 32 art px, into `out` from byte `start`. The texture belongs to the place in the level and
 * not to the tile, so it runs on from tile to tile. `ground`: the pixels of assets/iso/twilight/ground.png.
 */
export function paintGround(ground: ArrayLike<number>, corners: Corners, x: number, y: number, out: Uint8ClampedArray, start: number, width: number) {
  const shape = shapes[((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 8) % SHAPES], kinds = [...new Set(corners)].sort(), left = (x - y) * W / 2 - W / 2, top = (x + y) * H / 2;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = px - W / 2 + 0.5, j = py + 0.5, u = Math.floor(2 * j + i), v = Math.floor(2 * j - i);
    if (u < 0 || v < 0 || u > 31 || v > 31) continue;
    const { near, ruff } = shape[v * 32 + u];
    let k = kinds[0], s = -1, most = -9, next = -9;
    for (const m of kinds) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (corners[c] === m) w += near[c];
      if (w > most) (s = most > -9 ? k : -1), (next = most), (k = m), (most = w);
      else if (w > next) (s = m), (next = w);
    }
    const line = s < 0 ? undefined : rim(k, s, most - next, ruff), p = 4 * ((k * FIELD + ((top + py) & (FIELD - 1))) * FIELD + ((left + px) & (FIELD - 1)));
    const r = line === undefined ? ground[p] : line >> 16, g = line === undefined ? ground[p + 1] : (line >> 8) & 255, b = line === undefined ? ground[p + 2] : line & 255;
    for (let n = 0; n < 4; n++) {
      const o = start + 4 * ((2 * py + (n >> 1)) * width + 2 * px + (n & 1));
      (out[o] = r), (out[o + 1] = g), (out[o + 2] = b), (out[o + 3] = 255);
    }
  }
}
/** A tile of one material, or of grass with a path (0 to 15, as on the other looks). For buttons and false cliffs. */
export const sampleCorners = (kind: Floor | number): Corners => (typeof kind === 'number' ? ([1, 2, 4, 8].map((bit) => (kind & bit ? TRAIL : GRASS)) as unknown as Corners) : [NUMBER[kind], NUMBER[kind], NUMBER[kind], NUMBER[kind]]);

// ---------- the older art in these colours ----------

type RGB = [number, number, number];
const ramp = (...hex: number[]): RGB[] => hex.map((c) => [c >> 16, (c >> 8) & 255, c & 255]);
const LEAF = ramp(0x061b2a, 0x0b2530, 0x0e3135, 0x184448, 0x1e5053, 0x255c5e, 0x228baa), STONE = ramp(0x20162f, 0x414054, 0x565067, 0x696078, 0x82758e, 0x9889a6, 0x9dacd2), WOOD = ramp(0x20162f, 0x49304a, 0x754451, 0xaa6760, 0xce6f5f, 0xed9872);
/** Recolours terrain art of the valley in place: cliffs, stairs, shores, bridges and falls. */
export function toTwilight(d: Uint8ClampedArray, wood: boolean) {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], light = (0.3 * r + 0.6 * g + 0.1 * b) / 255;
    if (b > r + 12 && g > r) { (d[i] = r * 0.5), (d[i + 1] = g * 0.68), (d[i + 2] = b * 0.92 + 8); continue; } // water
    const green = g > r && g > b, brown = r > g && r > b * 1.25;
    const to = green ? LEAF : brown && wood ? WOOD : STONE, at = Math.min(to.length - 1.001, Math.max(0, light * (green ? 1.15 : 1.35) * (to.length - 1))), n = Math.floor(at), f = at - n > 0.5 ? 1 : 0;
    [d[i], d[i + 1], d[i + 2]] = to[n + f];
  }
}
export const TALL_COLOURS = ['#0b2530', '#184448', '#1e5053', '#255c5e', '#228baa'] as const;
