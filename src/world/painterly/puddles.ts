// Where rain gathers on the ground of a Painterly Twilight level. Every spot of the land has a number for how low it lies:
// puddles start in the lowest and spread out from there as they fill (stage.ts and glsl.ts draw them). No Phaser.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { tileAt, type IsoGrid } from '../iso';
import { soilAt } from './soil';

/** World px between two numbers. The shader smooths between them. */
const GAP = 4, PER_TILE = TILE / GAP;
/** Puddles keep this many px away from cliffs, stairs, water and the edge of the level. */
const CLEAR = 7;
/** How well each of MATERIALS holds water: trodden earth does, leaf litter drinks it. */
const HOLDS = [-0.07, -0.1, 0.05, 0.05, 0, 0.05] as const;

export interface Basins { w: number; h: number; low: Uint8Array }

/** Ground lower than this is under water. `pool`: 0 dry, 1 as full as puddles get. */
export const waterLine = (pool: number) => 1.02 - 0.42 * pool;

function hash(a: number, b: number) {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), ease = (f: number) => f * f * (3 - 2 * f), u = ease(x - i), v = ease(y - j);
  const top = hash(i, j) * (1 - u) + hash(i + 1, j) * u, low = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
  return top * (1 - v) + low * v;
}

/** `blocks`: how high a cracked wall or a false cliff on a tile reaches, as in slabs.ts. */
export function basinsOf(g: IsoGrid, blocks: ReadonlyMap<number, number> = new Map()): Basins {
  const w = g.w * PER_TILE, h = g.h * PER_TILE, low = new Uint8Array(w * h);
  const high = (x: number, y: number) => { const t = tileAt(g, x, y); return !t || t.water || t.ramp || t.ground === 'bridge' ? -1 : Math.max(t.h, blocks.get(y * g.w + x) ?? 0); };
  for (let ty = 0; ty < g.h; ty++) for (let tx = 0; tx < g.w; tx++) {
    const own = high(tx, ty);
    if (own < 0) continue;
    const [a, b, c, d] = [soilAt(g, tx, ty), soilAt(g, tx + 1, ty), soilAt(g, tx, ty + 1), soilAt(g, tx + 1, ty + 1)].map((m) => HOLDS[m]);
    const off: Vec[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && high(tx + i, ty + j) !== own) off.push({ x: i, y: j });
    for (let j = 0; j < PER_TILE; j++) for (let i = 0; i < PER_TILE; i++) {
      const u = (i + 0.5) / PER_TILE, v = (j + 0.5) / PER_TILE, x = tx + u, y = ty + v;
      let near = CLEAR;
      for (const o of off) near = Math.min(near, TILE * Math.hypot(o.x < 0 ? u : o.x ? 1 - u : 0, o.y < 0 ? v : o.y ? 1 - v : 0));
      const n = 0.74 * noise(x / 1.7 + 7, y / 1.7) + 0.26 * noise(x * 1.4, y * 1.4 + 31) + (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      low[(ty * PER_TILE + j) * w + tx * PER_TILE + i] = Math.round(255 * Math.max(0, Math.min(1, n - 0.6 * (1 - near / CLEAR))));
    }
  }
  return { w, h, low };
}

/** Whether a spot of the level is in a puddle. The shader frays the edge by a px or two. */
export function inPuddle(b: Basins, pos: Vec, pool: number): boolean {
  const x = Math.floor(pos.x / GAP), y = Math.floor(pos.y / GAP);
  return pool > 0 && x >= 0 && y >= 0 && x < b.w && y < b.h && b.low[y * b.w + x] / 255 > waterLine(pool);
}
