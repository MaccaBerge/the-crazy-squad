// How much snow lies on the land of a Painterly Twilight level: the snow of the whole level, from the height it starts at, and what
// was painted over it. The shader (glsl.ts) goes by the same numbers for every px, with its ragged edges. Here they are for
// whoever walks there. No Phaser.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { isHole, STEP, surfaceZ, tileAt, type IsoGrid } from '../iso';
import type { LevelWeather } from '../levelWeather';

/** How deep painted snow lies: bare, a dusting, snow and deep. Snow lies where the number is above 0, and from about 1 it is deep. */
export const PAINTED = [-1.2, 0.06, 0.6, 1.25] as const;
/** What the tiles that go by the whole level have when that has no snow. */
export const NONE = PAINTED[0];
/** High land gets white first: this much more on the highest there is. */
export const HIGHER = 0.4;
/** Px below and above the line where snow thins out, and how much of it is gone below. */
export const LINE = { below: 26, above: 10, less: 2.4 } as const;

/** The snow of the whole level in the numbers the shader takes: how much on level ground, more for each px of height, and where it starts in px. */
export interface Cover { much: number; higher: number; line: number; /** How high the wind piles it up beside things, and below 0 when it blows to the left. */ drift: number }
type Lies = Pick<LevelWeather, 'snow' | 'line'> & Partial<Pick<LevelWeather, 'drift' | 'blows'>>;
export const coverOf = ({ snow, line, drift = 0, blows }: Lies): Cover => ({ ...(snow > 0 ? { much: -0.38 + 1.55 * (snow / 100), higher: HIGHER / (14 * STEP), line: line * STEP } : { much: NONE, higher: 0, line: 0 }), drift: (drift / 100) * (blows === 'left' ? -1 : 1) });
/** The same while it builds up: from the first flakes at 0 to all of it at 1. What was painted lies there all along. */
export const partOf = (c: Cover, share: number): Cover => (share >= 1 || c.much <= NONE ? c : { ...c, much: share > 0 ? -0.6 + (c.much + 0.6) * share : NONE });
/** s of hard snowfall until all of it lies there, and s it takes to melt again. */
export const BUILDS = { up: 75, down: 400 } as const;

const smooth = (a: number, b: number, n: number) => { const k = Math.max(0, Math.min(1, (n - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Snow of the whole level at a height. */
export const coverAt = (c: Cover, z: number) => c.much + z * c.higher - (c.line > 0 ? LINE.less * (1 - smooth(c.line - LINE.below, c.line + LINE.above, z)) : 0);

/** How deep it lies at a spot of the level, in world px. 0 or less: none. */
export function snowAt(g: IsoGrid, c: Cover, { x, y }: Vec): number {
  const t = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE));
  if (!t || t.water || isHole(t)) return NONE;
  const own = coverAt(c, surfaceZ(g, x, y)), u = x / TILE - 0.5, v = y / TILE - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
  const on = (a: number, b: number) => { const s = tileAt(g, a, b)?.snow; return s === undefined ? own : PAINTED[s]; };
  return (on(i, j) * (1 - fx) + on(i + 1, j) * fx) * (1 - fy) + (on(i, j + 1) * (1 - fx) + on(i + 1, j + 1) * fx) * fy;
}

/** Whether what falls there is snow: where the level's own snow can lie, or in a level where some was painted. `z`: how high it is there. */
export const snowsAt = ({ snow, line }: Pick<LevelWeather, 'snow' | 'line'>, painted: boolean, z: number) => (snow > 0 ? z >= line * STEP - LINE.below / 2 : painted);

/** The sky where snow falls instead of rain: nothing gets wet, and no puddle or river fills. `share`: how much of what falls is snow. */
export function inSnow<S extends { rain: number; wet: number; pool: number; swell: number }>(sky: S, share: number, always: boolean): S {
  const left = 1 - share;
  return { ...sky, rain: sky.rain * left, wet: sky.wet * left, pool: always ? sky.pool : sky.pool * left, swell: sky.swell * left };
}
