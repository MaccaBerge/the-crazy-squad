// Snow on the things that stand in it: the game's own pictures with snow painted on whatever faces up. No Phaser.

import { SNOW_COLOURS } from './snowSurface';
import { valleyArt, type ValleyArt } from './valleyNature';

/** What a picture is of, which decides where snow settles on it. */
export const dressOf = (kind: ValleyArt): Dress => ((valleyArt as readonly string[]).includes(kind) ? (kind as Dress) : ['oak', 'pine', 'sapling'].includes(kind) ? 'spruce' : kind === 'young-birch' ? 'birch' : ['boulder', 'stones', 'stump', 'log', 'snag'].includes(kind) ? 'granite' : 'heather');
export type Dress = 'spruce' | 'birch' | 'granite' | 'heather' | 'fern' | 'cabin' | 'ledge' | 'crossing';

// How thick snow lies on what faces up, in art px, for light and heavy snow.
const THICK: Record<Dress, [number, number]> = { spruce: [3, 6], birch: [2, 5], granite: [3, 5], heather: [2, 4], fern: [1, 3], cabin: [0, 0], ledge: [0, 0], crossing: [1, 2] };

const light = (d: ArrayLike<number>, k: number) => 0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2];
const put = (d: Uint8ClampedArray, k: number, c: number) => { const [r, g, b] = SNOW_COLOURS[c]; d[k] = r; d[k + 1] = g; d[k + 2] = b; };
const grain = (x: number, y: number) => { const s = Math.imul(x + 7, 73856093) ^ Math.imul(y + 3, 19349663); return ((Math.imul(s ^ (s >>> 13), 1274126177) >>> 8) % 100) / 100; };

/** Snow on a picture, in place. `heavy`: snow lies deeper than a dusting. */
export function dress(kind: Dress, { data: d, width: w, height: h }: { data: Uint8ClampedArray; width: number; height: number }, heavy: boolean) {
  const old = d.slice(), K = (x: number, y: number) => (y * w + x) * 4, solid = (x: number, y: number) => y >= 0 && old[K(x, y) + 3] > 40;
  if (kind === 'cabin') return roof(d, old, w, heavy);
  if (kind === 'ledge') return ledge(d, old, w, h, heavy);
  const deep = THICK[kind][+heavy];
  for (let x = 0; x < w; x++) {
    let run = 0; // px of snow still to come down this column
    for (let y = 0; y < h; y++) {
      if (!solid(x, y)) { run = 0; continue; }
      if (kind === 'crossing' && y >= 64) break; // falling water
      const k = K(x, y), up = solid(x, y - 1), r = old[k], g = old[k + 1], b = old[k + 2];
      const leaf = g >= r && g >= b * 0.95;
      if ((kind === 'spruce' || kind === 'birch') && !leaf) { run = 0; continue; } // trunks and roots stay bare
      // A branch or a stone begins where nothing, or something much darker, is above it.
      if (!up || light(old, k) - light(old, K(x, y - 1)) > (kind === 'birch' ? 15 : 13)) run = Math.max(run, Math.round(deep * (0.45 + 0.8 * grain(x >> 1, y >> 2))));
      if (run <= 0) continue;
      put(d, k, run === 1 ? 3 : light(old, k) < 45 ? 2 : !up ? 0 : 1);
      run--;
    }
  }
}

/** The slate roof, by its colour; its courses stay visible as faint lines. */
function roof(d: Uint8ClampedArray, old: Uint8ClampedArray, w: number, heavy: boolean) {
  for (let y = 0; y < 124; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4, r = old[k], g = old[k + 1], b = old[k + 2];
    const eaves = x < 116 ? 84 + (x - 22) * 0.46 : 124; // below this is wall
    if (old[k + 3] < 40 || y > eaves || !(b > r * 1.15 && b >= g)) continue;
    const l = light(old, k), patch = grain(x >> 2, y >> 1);
    if (!heavy && patch < 0.35) continue;
    put(d, k, l < 26 ? (heavy ? 3 : 4) : l > 62 ? 0 : patch > 0.85 ? 0 : 1);
  }
  // The chimney's top.
  for (let y = 0; y < 14; y++) for (let x = 56; x < 90; x++) {
    const k = (y * w + x) * 4;
    if (old[k + 3] > 40 && Math.abs(x - 72) / 15 + Math.abs(y - 9) / 6 < 1) put(d, k, (x + y) % 9 ? 1 : 0);
  }
}

/** Frames 0–3 are cliffs, whose mossy lip turns white; 4 and 5 are stairs, with snow on the treads. */
function ledge(d: Uint8ClampedArray, old: Uint8ClampedArray, w: number, h: number, heavy: boolean) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4, r = old[k], g = old[k + 1], b = old[k + 2], l = light(old, k);
    if (old[k + 3] < 40) continue;
    if (x < 256) { if (g > b * 1.25 && g >= r) put(d, k, l > 105 ? 1 : l > 70 ? 2 : l > 45 ? 3 : 4); }
    else if (r > b && l > 120 && (heavy || grain(x >> 1, y >> 1) > 0.4)) put(d, k, l > 200 ? 0 : l > 165 ? 1 : 2);
  }
}
