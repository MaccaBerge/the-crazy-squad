// Water in a Painterly Twilight level: which sides of a tile have a bank, and the pictures for that. Phase 5I draws one river,
// running south with a bank to its west and east. Those pictures are used as they are. A river running east takes them
// mirrored, and a tile with banks on two sides or more takes each part from the picture of the nearest one. No Phaser.

import { isHole, tileAt, type IsoGrid } from '../iso';
import { PASS } from './pack';

const W = 1, E = 2, N = 4, S = 8;
const wet = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return !t || !!t.water || t.ground === 'bridge' || isHole(t); }; // a river runs on past the edge of the map, and of the ground

/** Which sides have a bank: 1 west, 2 east, 4 north, 8 south. */
export const banksAt = (g: IsoGrid, x: number, y: number) => (wet(g, x - 1, y) ? 0 : W) | (wet(g, x + 1, y) ? 0 : E) | (wet(g, x, y - 1) ? 0 : N) | (wet(g, x, y + 1) ? 0 : S);
/** Does the water run east rather than south here? Towards the side where it is longer. */
export function runsEast(g: IsoGrid, x: number, y: number): boolean {
  const run = (dx: number, dy: number) => { let n = 0; while (n < 8 && wet(g, x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
  return run(1, 0) + run(-1, 0) > run(0, 1) + run(0, -1);
}
/** The row of the water sheet for a tile, and the step it starts on. */
export function waterAt(g: IsoGrid, x: number, y: number) {
  const east = runsEast(g, x, y);
  return { row: banksAt(g, x, y) + (east ? 16 : 0), phase: Math.floor((east ? x : y) / 3) * 3 % PASS.steps };
}
/** Banks that Phase 5I has its own picture for. */
export const drawnBank = (row: number) => row === 0 || row === W || row === E;
/** Banks in one of its pictures, mirrored. */
export const mirroredBank = (row: number) => row === 16 || (row & 15) === N || (row & 15) === S;

export const WATER = { w: 32 * PASS.steps, h: 16 * 32 } as const;
/** The water sheet: a row for every set of banks, a column for every step. `from`: the pixels of `twilight-pass`. */
export function paintWater(from: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint32Array(WATER.w * WATER.h), src = new Uint32Array(from.buffer, from.byteOffset, from.length / 4), wide = 32 * 32;
  for (let row = 0; row < 32; row++) for (let step = 0; step < PASS.steps; step++) for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
    const u = y + x / 2 - 7.5, v = y - x / 2 + 8; // how far the pixel is from the west and the north side, 0 to 16
    let lane = 1, mirror = row >= 16, near = Infinity;
    for (const [side, far, l, m] of [[W, u, 0, false], [E, 16 - u, 2, false], [N, v, 0, true], [S, 16 - v, 2, true]] as const)
      if (row & side && far < near) (near = far), (lane = l), (mirror = m);
    out[(row * 16 + y) * WATER.w + step * 32 + x] = src[y * wide + (3 * step + lane) * 32 + (mirror ? 31 - x : x)];
  }
  return new Uint8ClampedArray(out.buffer);
}
