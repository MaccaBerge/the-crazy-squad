// How deep the lakes and rivers of a Painterly Twilight level are, as far as the eye goes: px from the shore, at the same spots as
// the puddles have (puddles.ts), so that both lie in one map and one shader draws them. Shores bend: they don't follow the tiles. No Phaser.

import type { IsoGrid } from '../iso';
import type { Box } from './land';
import { GAP, noise, PER_TILE } from './puddles';
import { wet } from './river';

/** A number of the map is (px + DRY) / (DEEPEST + DRY). */
export const DEEPEST = 48, DRY = 8;
const PAD = 4 * PER_TILE; // numbers round the box that its own go by
const ROUGH = 16; // px from the shore where it is no longer rough

/** Undefined where there is no water. Ground gets a number too, so that the shader can smooth across the edge of a tile. */
export function shoresOf(g: IsoGrid, { x0, y0, x1, y1 }: Box): Uint8Array | undefined {
  const own = (k: number) => { const t = g.tiles[k]; return t.water || t.ground === 'bridge'; };
  let any = false;
  for (let y = y0; y < y1 && !any; y++) for (let x = x0; x < x1 && !any; x++) any = !!own(y * g.w + x);
  if (!any) return;
  const w = (x1 - x0) * PER_TILE + 2 * PAD, h = (y1 - y0) * PER_TILE + 2 * PAD, is = new Uint8Array(w * h);
  for (let y = 0; y < h; y += PER_TILE) for (let x = 0; x < w; x += PER_TILE)
    if (wet(g, x0 + (x - PAD) / PER_TILE, y0 + (y - PAD) / PER_TILE)) for (let j = 0; j < PER_TILE; j++) is.fill(1, (y + j) * w + x, (y + j) * w + x + PER_TILE);
  const brook = (x: number, y: number) => wet(g, x, y) && ((!wet(g, x - 1, y) && !wet(g, x + 1, y)) || (!wet(g, x, y - 1) && !wet(g, x, y + 1)));
  // px to the other side of the shore, more than 0 on water. Two walks over the map, there and back. It runs while someone paints, so it is written to be quick.
  const n = w * h, far = new Float32Array(n).fill(DEEPEST + 2 * GAP), SLANT = GAP * Math.SQRT2;
  for (const way of [1, -1]) for (let r = 0; r < h; r++) {
    const row = (way > 0 ? r : h - 1 - r) * w, first = way > 0 ? 0 : w - 1, up = -way * w;
    for (let c = 0, k = row + first; c < w; c++, k += way) {
      const own = is[k];
      let d = far[k], to = k - way, e = 0;
      if (c && (e = is[to] === own ? far[to] + GAP : GAP) < d) d = e;
      if (r) {
        if (((to = k + up), (e = is[to] === own ? far[to] + GAP : GAP) < d)) d = e;
        if (c && ((to = k + up - way), (e = is[to] === own ? far[to] + SLANT : SLANT) < d)) d = e;
        if (c < w - 1 && ((to = k + up + way), (e = is[to] === own ? far[to] + SLANT : SLANT) < d)) d = e;
      }
      far[k] = d;
    }
  }
  for (let k = 0; k < n; k++) far[k] = is[k] ? far[k] - GAP / 2 : GAP / 2 - far[k];
  const soft = new Float32Array(far), wide = w - 2 * PAD, out = new Uint8Array(wide * (h - 2 * PAD));
  smooth(soft, w, h), smooth(soft, w, h);
  for (let y = PAD; y < h - PAD; y++) for (let x = PAD; x < w - PAD; x++) {
    const k = y * w + x, u = x0 * PER_TILE + x - PAD, v = y0 * PER_TILE + y - PAD;
    let px = soft[k];
    if (px < -DRY && !is[k]) continue;
    if (px < ROUGH) {
      const rough = noise(u / 8.7, v / 8.7 + 50) * (1 - Math.max(0, px) / ROUGH);
      // Softening would close a brook one tile wide, so there the shore is where the tile has it.
      px = brook(Math.floor(u / PER_TILE), Math.floor(v / PER_TILE)) ? Math.max(px, far[k] + 1.2) - 1.6 * rough : px - 4 * rough;
    }
    out[(y - PAD) * wide + x - PAD] = Math.max(0, Math.min(255, Math.round((255 * (px + DRY)) / (DEEPEST + DRY))));
  }
  return out;
}

/** Makes each number the mean of the five by five round it. */
function smooth(a: Float32Array, w: number, h: number) {
  const line = new Float32Array(Math.max(w, h));
  const pass = (from: number, step: number, count: number) => {
    let sum = 0;
    for (let i = 0; i < count; i++) line[i] = a[from + i * step];
    for (let i = 0; i < 2; i++) sum += line[i];
    for (let i = 0; i < count; i++) {
      if (i + 2 < count) sum += line[i + 2];
      if (i > 2) sum -= line[i - 3];
      a[from + i * step] = sum / (Math.min(i, 2) + Math.min(count - 1 - i, 2) + 1);
    }
  };
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  for (let x = 0; x < w; x++) pass(x, w, h);
}
