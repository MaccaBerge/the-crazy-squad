// What the light and the air are at one moment, put together from a level's settings. For the game and the level editor.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project, surfaceZ, type IsoGrid } from '../iso';
import { flicker, glowShares, lampNumbers, lampPower, type Lamp, type LevelLight } from '../lighting';
import { skyAt } from '../valleyClock';
import { fliesAt, type AirKind, type AirLook, type AirSpot } from './air';
import { SQUAD_64 } from './pack';
import type { Air } from './sky';
import type { Dot, PoolOfLight } from './stage';

/** Where air placed on a tile is on screen. */
export function airSpot(g: IsoGrid, t: { kind: AirKind; tx: number; ty: number; dx?: number; dy?: number }, look: AirLook, origin: Vec = { x: 0, y: 0 }): AirSpot {
  const x = (t.tx + 0.5) * TILE + (t.dx ?? 0), y = (t.ty + 0.5) * TILE + (t.dy ?? 0), z = surfaceZ(g, x, y), p = project(x, y, z);
  return { ...look, kind: t.kind, x: Math.round(p.x + origin.x), y: Math.round(p.y + origin.y), z };
}

/** The light lamps throw on the ground. `own`: the number of a lamp, which its flicker goes by. */
export function poolsOf(lamps: readonly Lamp[], light: LevelLight, phase: number, t: number, own: (l: Lamp, i: number) => number = (_, i) => i): PoolOfLight[] {
  const sky = skyAt(phase), power = lampPower(sky, light), day = light.lamps === 'off' ? 0 : lampPower(sky, { ...light, lamps: 'always' }), all = lamps.map(lampNumbers), shares = glowShares([...lamps], (n) => all[n].reach, true);
  return lamps.map((l, i) => {
    const { reach, height, bright, steady, on } = all[i];
    return { x: l.x, y: l.y, z: l.z, reach, height, colour: on, power: (l.own?.always ? day : power) * bright * (0.4 + 0.6 * shares[i]) * (steady ? 1 : flicker(t, own(l, i) * 2.3)) };
  });
}

/** Light that changes nothing: the art as it was painted. */
export const PLAIN_AIR: Air = { gain: [1, 1, 1], lift: [0, 0, 0], tint: [0, 0, 0], shade: 0, rays: 0, fog: 0, flies: 0, slope: 0, skies: [[0, 0, 0], [0, 0, 0]], sun: { angle: 0, length: 0, strength: 0, moon: false } };

const RGB = SQUAD_64.map((c) => parseInt(c.replace('#', ''), 16)).map((n) => [n >> 16, (n >> 8) & 255, n & 255]);
/** The number of the Squad 64 colour nearest to 0xrrggbb. */
export function nearest(colour: number): number {
  const [r, g, b] = [colour >> 16, (colour >> 8) & 255, colour & 255];
  let best = 0, most = Infinity;
  RGB.forEach((c, i) => { const d = (c[0] - r) ** 2 + 1.4 * (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < most) (most = d), (best = i); });
  return best;
}
const HALO = nearest(0xfcc549), SPARK = nearest(0xfeee80);
/** The fireflies of a spot, each a spark with a soft square of light round it. */
export const glowAt = (z: AirSpot, t: number, share: number): Dot[] => fliesAt(z, t, share).flatMap((f) => [{ x: f.x - 2, y: f.y - 2, w: 5, h: 5, c: HALO, a: f.f * 0.26 }, { x: f.x, y: f.y, w: 2, h: 2, c: SPARK, a: f.f }]);
