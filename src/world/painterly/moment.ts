// What the light and the air are at one moment, put together from a level's settings. For the game and the level editor.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project, surfaceZ, type IsoGrid } from '../iso';
import { flicker, glowShares, lampNumbers, lampPower, type Lamp, type LevelLight } from '../lighting';
import { skyAt } from '../valleyClock';
import type { AirKind, AirLook, AirSpot } from './air';
import type { Air } from './sky';
import type { PoolOfLight } from './stage';

/** Where air placed on a tile is on screen. */
export function airSpot(g: IsoGrid, t: { kind: AirKind; tx: number; ty: number; dx?: number; dy?: number }, look: AirLook, origin: Vec = { x: 0, y: 0 }): AirSpot {
  const x = (t.tx + 0.5) * TILE + (t.dx ?? 0), y = (t.ty + 0.5) * TILE + (t.dy ?? 0), z = surfaceZ(g, x, y), p = project(x, y, z);
  return { ...look, kind: t.kind, x: Math.round(p.x + origin.x), y: Math.round(p.y + origin.y), z };
}

/** The light lamps throw on the ground. */
export function poolsOf(lamps: readonly Lamp[], light: LevelLight, phase: number, t: number): PoolOfLight[] {
  const power = lampPower(skyAt(phase), light), all = lamps.map(lampNumbers), shares = glowShares([...lamps], (n) => all[n].reach, true);
  return lamps.map((l, i) => {
    const { reach, height, bright, steady, on } = all[i];
    return { x: l.x, y: l.y, z: l.z, reach, height, colour: on, power: power * bright * (0.4 + 0.6 * shares[i]) * (steady ? 1 : flicker(t, i * 2.3)) };
  });
}

/** Light that changes nothing: the art as it was painted. */
export const PLAIN_AIR: Air = { gain: [1, 1, 1], lift: [0, 0, 0], tint: [0, 0, 0], shade: 0, rays: 0, fog: 0, flies: 0, slope: 0, sun: { angle: 0, length: 0, strength: 0, moon: false } };
