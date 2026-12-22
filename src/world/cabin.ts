import type { Vec } from '../movement';
import { TILE } from './constants';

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
