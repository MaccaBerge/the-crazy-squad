// What the light and the air are at one moment, put together from a level's settings. For the game and the level editor.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project, surfaceZ, type IsoGrid } from '../iso';
import { flicker, glowShares, lampNumbers, type Lamp, type LevelLight } from '../lighting';
import type { Rect } from '../near';
import { fliesAt, type AirKind, type AirLook, type AirSpot } from './air';
import { SQUAD_64 } from './pack';
import { darkAt, type Air } from './sky';
import type { Dot, PoolOfLight } from './stage';

/** Where air placed on a tile is on screen. */
export function airSpot(g: IsoGrid, t: { kind: AirKind; tx: number; ty: number; dx?: number; dy?: number }, look: AirLook, origin: Vec = { x: 0, y: 0 }): AirSpot {
  const x = (t.tx + 0.5) * TILE + (t.dx ?? 0), y = (t.ty + 0.5) * TILE + (t.dy ?? 0), z = surfaceZ(g, x, y), p = project(x, y, z);
  return { ...look, kind: t.kind, x: Math.round(p.x + origin.x), y: Math.round(p.y + origin.y), z };
}

/** How brightly lamps and windows shine at a phase of the clock, 0 to 1. A level that is made darker lights them earlier. */
export const glowPower = (light: Pick<LevelLight, 'lamps' | 'brightness'>, phase: number) => (light.lamps === 'off' ? 0 : Math.min(1, Math.max(darkAt(phase) + 0.6 * Math.max(0, -light.brightness / 100), light.lamps === 'always' ? 0.8 : 0)));

/** Where a lamp can stand and still change what this view shows: what it lights may be taller than the screen is far, and lamps close together share their light. */
export const lampsRound = (v: { x: number; y: number; w: number; h: number }): Rect => ({ left: v.x - 500, top: v.y - 500, right: v.x + v.w + 500, bottom: v.y + v.h + 800 });

/** The light lamps throw on the ground. `own`: the number of a lamp, which its flicker goes by. */
export function poolsOf(lamps: readonly Lamp[], light: LevelLight, phase: number, t: number, own: (l: Lamp, i: number) => number = (_, i) => i): PoolOfLight[] {
  const power = glowPower(light, phase), day = light.lamps === 'off' ? 0 : glowPower({ ...light, lamps: 'always' }, phase), all = lamps.map(lampNumbers), shares = glowShares(lamps, (n) => all[n].reach, true);
  return lamps.map((l, i) => {
    const { reach, height, bright, steady, on } = all[i];
    return { x: l.x, y: l.y, z: l.z, reach, melts: light.lamps === 'off' ? 0 : reach * 0.42, height, colour: on, power: (l.own?.always ? day : power) * bright * (0.4 + 0.6 * shares[i]) * (steady ? 1 : flicker(t, own(l, i) * 2.3)) };
  });
}

/** Light that changes nothing: the art as it was painted. */
export const PLAIN_AIR: Air = { open: 0, stand: [1, 1, 1], raise: [0, 0, 0], sunlit: [0, 0, 0], dark: 0, gain: [1, 1, 1], lift: [0, 0, 0], tint: [0, 0, 0], shade: 0, rays: 0, fog: 0, flies: 0, slope: 0, skies: [[0, 0, 0], [0, 0, 0]], cover: 0, sun: { angle: 0, length: 0, strength: 0, moon: false } };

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
/** The sparks alone, for what water mirrors: a dot, and the row of the ground right under it. */
export const sparksAt = (z: AirSpot, t: number, share: number) => fliesAt(z, t, share).map((f) => ({ dot: { x: f.x, y: f.y, w: 2, h: 2, c: SPARK, a: 1 }, foot: f.y + 12, z: z.z }));

/** The light on someone who stands there, as the colour their picture is multiplied by: what `standing` in glsl.ts does, for sprites that are not drawn by it. */
export function tintOn(air: Air, lamps: readonly PoolOfLight[], at: Vec & { z: number }): number {
  const most = Math.max(...air.stand), c = air.stand.map((v) => Math.min(1, (v * 0.75 + most * 0.25) * 0.85 + 0.15));
  for (const l of lamps) {
    const x = at.x - l.x, y = 2 * (at.y + at.z - l.y - l.z);
    if (Math.abs(x) >= l.reach || Math.abs(y) >= l.reach) continue; // most of them: this is asked for everyone in view, every frame
    const near = 1 - Math.sqrt(x * x + y * y) / l.reach;
    if (near > 0) [16, 8, 0].forEach((shift, i) => { c[i] += l.power * near * near * (3 - 2 * near) * (((l.colour >> shift) & 255) / 255) * 0.95; });
  }
  const over = Math.max(1, ...c); // a tint can't brighten, so the strongest colour is full and the others follow
  return c.reduce((n, v) => (n << 8) | Math.round((255 * v) / over), 0);
}
