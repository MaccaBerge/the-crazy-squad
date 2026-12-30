// What each water of a Painterly Twilight level is like. Nobody sets it: a water knows it from its size, how high it lies, what
// stands round it, the ground of its banks and where in the level it is, so that no two are quite the same. flow.ts finds the
// waters and glsl.ts draws them. The same for everybody who opens the level. No Phaser.

import type { Slices } from '../../slices';
import type { IsoGrid } from '../iso';
import type { Box } from './land';
import { noise } from './puddles';
import { likeOf } from './tilesets';

/** A stretch of water about as wide all along. `from`: what it begins at: the edge of the level, land, still water it leaves, or itself a lake. `at`: the cut where it begins (flow.ts). `long`: how many cuts, `sum` how wide they are together and `most` the widest. `drop`: the steps of its highest fall. `brings`: how much water, in tiles it is wide where it begins. */
export interface Arm { from: 'edge' | 'land' | 'outlet' | 'lake'; at: number; long: number; sum: number; most: number; drop: number; brings: number }
const FASTEST = 1.5;
const between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** Whether water comes in where an arm begins. It has to be longer than it is wide, and the less it has to come from and to go to, the more so. `out`: the water leaves the level. */
export function springs({ from, long, sum, drop }: Arm, ends: 'joins' | 'ends', out: boolean): boolean {
  const slim = (long * long) / sum;
  if (from === 'edge') return long >= 4 && slim > 1.5;
  if (from === 'outlet') return (out || drop > 0) && long >= 3 && slim > 1.2;
  if (drop > 0) return long >= 4 && slim > 1.2;
  return ends === 'joins' ? long >= 10 && slim > 4 : long >= 16 && slim > 10;
}
/** How fast it runs, 1 for a lively river. `long`: steps from where the water comes in to where it goes out. `drop`: steps it falls on the way. `open`: it goes somewhere. */
export const paceOf = ({ wide, long, drop, open }: { wide: number; long: number; drop: number; open: boolean }): number => between((open ? 0.65 : 0.35) + Math.min(0.55, (8 * drop) / long), 0, 1.2) * between((3 / wide) ** 0.4, 0.8, 1.25);

/** What the shader gets of a water, all 0 to 1. `pace`: how fast it runs, of FASTEST. `open`: how much the wind gets hold of it. `deep`. `cold`: from a dark forest tarn to a clear mountain lake. */
export interface Water { pace: number; open: number; deep: number; cold: number }
/** `reach`: tiles from the shore to its middle, there. `high`: steps up. `walls`: steps that the land round it stands above it. `rock`, `woods`: how much of its banks is that. `own`: a number of its own, 0 to 1. */
export function likeOfWater({ reach, high, walls, rock, woods, own }: { reach: number; high: number; walls: number; rock: number; woods: number; own: number }): Omit<Water, 'pace'> {
  const size = Math.min(1, (reach - 1) / 8), up = Math.min(1, high / 6), shut = Math.min(1, walls);
  return {
    open: between(0.1 + 0.8 * size + 0.3 * up - 0.4 * shut, 0, 1),
    deep: between(0.15 + 0.4 * size + 0.4 * shut + 0.15 * rock + 0.5 * (own - 0.5), 0, 1),
    cold: between(0.5 + 0.4 * up + 0.35 * rock - 0.4 * woods + 0.5 * (own - 0.5), 0, 1),
  };
}

/** Whether these tiles have their water where it was when `flow` was worked out. `open` is odd on water and even beside it. */
export function sameWater({ w, h, tiles }: IsoGrid, flow: Uint8Array | undefined, { x0, y0, x1, y1 }: Box): boolean {
  for (let y = y0; y < y1; y++) for (let k = y * w + x0; k < y * w + x1; k++) if ((!!tiles[k].water || tiles[k].ground === 'bridge' || tiles[k].ground === 'water') !== !!(flow && flow[4 * (w * h + k) + 1] & 1)) return false;
  return true;
}

/** Puts four numbers for every tile of water into `out`, and for the land beside it. `wide`: how far each is from the shore. One water is all that is joined at one height, but a river takes its depth from its own width, and changes little by little where it meets a lake. */
export function* watersOf(g: IsoGrid, list: readonly number[], wide: Uint8Array, pace: Float32Array, out: Uint8Array): Slices<void> {
  const { w, h, tiles, soil } = g, known = new Uint8Array(w * h), size = new Float32Array(w * h);
  let n = 0;
  // How large the water is round a tile: as at its middle all over a lake, and less with every tile up a river.
  for (const by of [1, -1]) for (let i = by > 0 ? 0 : list.length - 1; i >= 0 && i < list.length; i += by) {
    const k = list[i], x = k % w, side = by > 0 ? x > 0 : x < w - 1, row = by > 0 ? k >= w : k < w * (h - 1);
    size[k] = Math.max(size[k], 1.5 * wide[k], side ? size[k - by] - 0.5 : 0, row ? size[k - by * w] - 0.5 : 0);
    if (++n % 2048 === 0) yield;
  }
  for (const first of list) {
    if (known[first]) continue;
    const all = [first], high = tiles[first].h;
    known[first] = 1;
    let x = 0, y = 0, banks = 0, walls = 0, rock = 0, woods = 0;
    for (let i = 0; i < all.length; i++) {
      const k = all[i], cx = k % w, cy = (k - cx) / w;
      (x += cx), (y += cy);
      for (let side = 0; side < 4; side++) {
        const nx = cx + (side === 0 ? 1 : side === 1 ? -1 : 0), ny = cy + (side === 2 ? 1 : side === 3 ? -1 : 0), to = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (wide[to]) { if (!known[to] && tiles[to].h === high) (known[to] = 1), all.push(to); continue; }
        banks++, (walls += Math.max(0, Math.min(2, tiles[to].h - high)));
        if (soil) { const m = likeOf(soil[ny * (w + 1) + nx]); if (m === 4) rock++; else if (m === 1 || m === 5) woods++; }
      }
      if (++n % 1024 === 0) yield;
    }
    // Where it lies gives it its own character: a little more water hardly moves its middle, so it stays the same while someone paints.
    const own = noise(x / all.length / 9 + 31, y / all.length / 9 + 17), of = Math.max(1, banks);
    const lies = { high, walls: walls / of, rock: rock / of, woods: woods / of, own };
    for (const k of all) {
      const { open, deep, cold } = likeOfWater({ reach: Math.max(1, size[k]), ...lies }), b = Math.round(255 * open) | 1, c = Math.round(255 * deep), d = Math.round(255 * cold), cx = k % w, a = Math.round((255 * pace[k]) / FASTEST);
      for (let j = -w; j <= w; j += w) for (let i = -1; i <= 1; i++) {
        const to = k + i + j;
        if (cx + i < 0 || cx + i >= w || to < 0 || to >= w * h || (to !== k && (wide[to] || out[4 * to + 1]))) continue;
        (out[4 * to] = a), (out[4 * to + 1] = to === k ? b : Math.max(2, b - 1)), (out[4 * to + 2] = c), (out[4 * to + 3] = d);
      }
      if (++n % 1024 === 0) yield;
    }
  }
}
