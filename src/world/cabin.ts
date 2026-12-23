import type { Vec } from '../movement';
import { TILE } from './constants';

// A cabin is three tiles a side. Its corner is the north one, in tiles, and off the grid that is a fraction.
const SIDE = 3 * TILE;
const PIC = { corner: 114, wall: 84, w: 224 }; // the front corner in the picture, how long a wall is there, and how wide it all is

/** The tile in front of its door. */
export const doorTile = (corner: Vec): Vec => ({ x: Math.ceil(corner.x + 3), y: Math.floor(corner.y + 1.5) });

/**
 * What keeps feet and shots out of a cabin off the grid, where closed tiles can't: circles as thick as trunks just inside
 * its walls, too close together to slip between. On the grid there are none.
 */
export function cabinRing(corner: Vec): Vec[] {
  if (Number.isInteger(corner.x) && Number.isInteger(corner.y)) return [];
  const x = corner.x * TILE + 5, y = corner.y * TILE + 5, long = SIDE - 10, n = 6;
  return Array.from({ length: n }, (_, i) => i * long / n).flatMap((d) => [{ x: x + d, y }, { x: x + long, y: y + d }, { x: x + long - d, y: y + long }, { x, y: y + long - d }]);
}

/**
 * The cabin's picture cut into upright slices, one for each tile along the two walls that are seen, so whoever walks beside
 * it sorts right. `from`, `to`: px in the picture. `x`, `y`: the spot it is sorted by, the one furthest back on that tile.
 */
export function cabinSlices(corner: Vec): { from: number; to: number; x: number; y: number }[] {
  const left = corner.x * TILE, back = corner.y * TILE, right = left + SIDE, front = back + SIDE, px = PIC.wall / SIDE;
  const cuts = (a: number, b: number) => { const at = [a]; for (let n = (Math.floor(a / TILE) + 1) * TILE; n < b; n += TILE) at.push(n); return [...at, b]; };
  const pieces = (at: number[]) => at.slice(1).map((b, i) => [at[i], b] as const);
  return [
    ...pieces(cuts(left, right)).map(([a, b]) => ({ from: a === left ? 0 : Math.round(PIC.corner + (a - right) * px), to: Math.round(PIC.corner + (b - right) * px), x: a, y: front - 0.1 })),
    ...pieces(cuts(back, front)).reverse().map(([a, b]) => ({ from: Math.round(PIC.corner + (front - b) * px), to: a === back ? PIC.w : Math.round(PIC.corner + (front - a) * px), x: right - 0.1, y: a })),
  ];
}

// Centre of the east-facing wall, in world coordinates.
export const cabinDoor = (corner: Vec) => ({
  x: (corner.x + 3) * TILE, y: (corner.y + 1.5) * TILE,
});

export function atCabinDoor(door: Vec, feet: Vec) {
  return feet.x >= door.x && feet.x <= door.x + TILE * 1.25 &&
    Math.abs(feet.y - door.y) <= TILE * .8;
}

// Interior coordinates are in the 384×320 room sprite. The back edges
// stop short of the bookcases, hearth and bed. The exit faces down-right.
export const cabinStart = { x: 250, y: 246 };
export const nearExit = (p: Vec) => Math.hypot(p.x-cabinStart.x, (p.y-cabinStart.y)*2) <= 32;

export function moveInCabin(p: Vec, move: Vec, dt: number): Vec {
  const step = 122 * dt / Math.max(1, Math.hypot(move.x, move.y));
  const x = p.x - 192 + move.x * step;
  const y = p.y + move.y * step * .5;
  // Clamp along the two wall directions so a diagonal approach slides.
  const clamp = (n: number, low: number) => Math.max(low, Math.min(285,n));
  const u = clamp(y + x*.5, 150), v = clamp(y - x*.5, 157);
  return { x: 192 + u - v, y: (u + v) / 2 };
}
