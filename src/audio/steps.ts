// What a step sounds like: by the ground under it, on the frame where a foot comes down. No Phaser.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { tileAt, type IsoGrid } from '../world/iso';
import { materialOf } from '../world/painterly/soil';
import type { Sfx } from './sound';

/** For each of the first six grounds, which every other one is like. By the digit in the level file (painterly/materials.ts). */
const SOIL: Sfx[] = ['step-grass', 'step-leaves', 'step-earth', 'step-earth', 'step-stone', 'step-wet'];
const GROUND: Record<string, Sfx> = { bridge: 'step-wood', floor: 'step-wood', stairs: 'step-stone', rock: 'step-stone', path: 'step-earth', sand: 'step-earth' };

/** `at`: the feet, in world px. */
export function stepOn(grid: IsoGrid, at: Vec): Sfx {
  const x = Math.floor(at.x / TILE), y = Math.floor(at.y / TILE), t = tileAt(grid, x, y);
  if (!t) return 'step-grass';
  if (t.ice) return 'step-stone';
  if (t.snow) return 'step-snow';
  return GROUND[t.ground] ?? (t.path ? 'step-earth' : grid.soil ? SOIL[materialOf(grid, x, y).m] : 'step-grass');
}

/** The frames of the walk (6) and the run (8) where a foot takes the weight, from 0. */
const DOWN: Record<number, readonly number[]> = { 6: [2, 5], 8: [1, 5] };
/** Whether a foot came down between two looks at the animation. */
export function footDown(frames: number, was: number, now: number): boolean {
  for (let i = was; i !== now;) if (DOWN[frames]?.includes((i = (i + 1) % frames))) return true;
  return false;
}
