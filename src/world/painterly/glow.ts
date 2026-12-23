// The light of what comes from the asset library: where it stands in the level, and the glow round it. No Phaser.

import type { Glow } from '../../library/extras';
import { LAMP_COLOURS, type Lamp } from '../lighting';
import type { Flora } from './pack';
import { turned } from './turn';
import { nearest } from './moment';
import type { Dot, PoolOfLight } from './stage';

/** A light as it is on the picture, on something whose foot is at (x, y) on screen, on ground of height z. */
export function lampOn(a: Flora, g: Glow, at: { x: number; y: number; z: number }, flip = false, turn = 0): Lamp {
  const side = g.at[0] - a.anchor[0], [along, down] = turned([flip ? -side : side, g.at[1] - a.anchor[1]], turn), up = -down;
  return { x: at.x + along, y: at.y + Math.max(0, -up), z: at.z, kind: 'lantern', own: { height: Math.max(4, up), reach: g.reach, bright: g.bright / 100, steady: g.steady, always: g.always, ...LAMP_COLOURS[g.colour] } };
}
export const lampsOn = (a: Flora, at: { x: number; y: number; z: number }, flip = false, turn = 0): Lamp[] => (a.card?.lights ?? []).map((g) => lampOn(a, g, at, flip, turn));

/** The glow in the air right round it: two soft discs, in rows so they never lie over themselves. */
export function haloOf(l: Lamp, pool: PoolOfLight): Dot[] {
  if (!l.own || pool.power < 0.02) return [];
  const c = nearest(l.own.air), x = Math.round(l.x), y = Math.round(l.y - l.own.height), out: Dot[] = [], most = Math.max(3, Math.min(14, Math.round(l.own.reach / 9)));
  for (const [r, a] of [[most, 0.13], [Math.max(2, Math.round(most * 0.5)), 0.2]]) for (let j = -r; j <= r; j++) {
    const half = Math.floor(Math.sqrt((r + 0.5) ** 2 - j * j));
    out.push({ x: x - half, y: y + j, w: 2 * half + 1, h: 1, c, a: Math.min(0.5, a * pool.power) });
  }
  return out;
}
