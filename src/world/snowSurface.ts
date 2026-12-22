// The snow lying on the ground, as pixels: drifts with soft, uneven edges, and the tracks trodden into them. The game and the
// level editor both draw with this, so snow looks the same in both. Works on plain arrays. No Phaser.

import { tileAt, type IsoGrid, type IsoTile } from './iso';
import { TILE } from './constants';
import { holdsSnow } from './snow';

/** One tile's picture, in art px (two per world px), like the ground art. */
export const TILE_ART = { w: 64, h: 32 };

// Light to dark, cool enough to stay apart from the squad's whites and the pale stone.
export const SNOW_COLOURS = [[250, 252, 255], [232, 240, 250], [212, 225, 242], [181, 200, 227], [141, 164, 202]] as const;
const LIE = 0.7; // depth where the ground stops showing
const THICK = 60; // height units per step of depth, out of 255
const LINE = TILE_ART.w + 2; // a tile's heights reach one pixel past it
const PRINT = 60; // trodden this much, it shows as a footprint; less is a furrow
const RIM = 26; // height a drift's edge has at once, so it reads as a thing lying on the grass

// The unevenness of the snow, once for every pixel of a patch that repeats without a seam. Worked out when first needed.
const PATCH_W = 1024, PATCH_H = 512;
let patch: Float32Array | undefined;
const uneven = () => (patch ??= Float32Array.from({ length: PATCH_W * PATCH_H }, (_, k) => {
  const x = (k % PATCH_W) / PATCH_W, y = Math.floor(k / PATCH_W) / PATCH_H;
  const drift = noise(x, y, 22, 22) * 0.65 + noise(x, y, 68, 64) * 0.35, grain = noise(x, y, 205, 197);
  return (drift - 0.5) * 1.15 + (grain - 0.5) * 0.35;
}));

/** Smooth noise at (x, y), 0 to 1 across the patch, with `nx` by `ny` bumps in it. */
function noise(px: number, py: number, nx: number, ny: number) {
  const x = px * nx, y = py * ny, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const value = (i: number, j: number) => {
    let n = Math.imul(i % nx, 374761393) + Math.imul(j % ny, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (1 - t) * ((1 - s) * value(a, b) + s * value(a + 1, b)) + t * ((1 - s) * value(a, b + 1) + s * value(a + 1, b + 1));
}

/** Is this pixel of the shore art water? Snow stops there. */
export const isWater = (r: number, g: number, b: number) => b >= g * 0.74 && b >= r;

export class SnowSurface {
  // Heights live on one flat plane for the whole level, so a drift or a track runs on from tile to tile.
  private readonly width: number;
  // Only made once something happens to the snow, so the editor never pays for them.
  private trodden?: Uint8Array;
  private fresh?: Uint8Array; // laid while playing (Jonas' ice)
  private readonly untrodden = new Map<number, Uint8Array>(); // each painted tile's heights before tracks, so a footprint costs little

  constructor(private readonly grid: IsoGrid) {
    this.width = (grid.w + grid.h) * 32;
  }

  private plane = () => new Uint8Array(this.width * (this.grid.w + this.grid.h) * 16);

  /** The plane position of a tile's picture. */
  private left = (i: number, j: number) => 32 * (this.grid.h + i - j) - 32;
  private top = (i: number, j: number) => 16 * (i + j);

  /** Can snow run on from one tile to another? Not over a cliff or into water. */
  private joined = (a: IsoTile, b: IsoTile | undefined) => holdsSnow(b) && b.h === a.h;

  /** Does any snow reach this tile, from itself or a neighbour? */
  reaches(i: number, j: number): boolean {
    const t = tileAt(this.grid, i, j);
    if (!holdsSnow(t) || t.ramp) return false;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const n = tileAt(this.grid, i + x, j + y);
      if (n?.snow && this.joined(t, n)) return true;
    }
    return false;
  }

  /** How deep snow lies on the 5 × 5 tiles round one, with its own depth where theirs can't run on to it. */
  private round(t: IsoTile, i: number, j: number) {
    return Array.from({ length: 25 }, (_, k) => { const n = tileAt(this.grid, i + (k % 5) - 2, j + Math.floor(k / 5) - 2); return (this.joined(t, n) ? n!.snow : t.snow) ?? 0; });
  }

  /** Snow height at a plane pixel before anyone trod on it, as seen from tile (i, j). 0: bare ground. */
  private height(near: number[], i: number, j: number, X: number, Y: number): number {
    const a = (X + 0.5) / 32 - this.grid.h, b = (Y + 0.5) / 16;
    const u = (b + a) / 2 - 0.5, v = (b - a) / 2 - 0.5, x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y;
    const at = (y - j + 2) * 5 + x - i + 2;
    let d = (1 - fy) * ((1 - fx) * near[at] + fx * near[at + 1]) + fy * ((1 - fx) * near[at + 5] + fx * near[at + 6]);
    const k = X >= 0 && X < this.width ? Y * this.width + X : -1;
    d += (this.fresh?.[k] ?? 0) / 100;
    if (!d) return 0;
    d += uneven()[(Y & (PATCH_H - 1)) * PATCH_W + (X & (PATCH_W - 1))] * (1 + Math.max(0, d - 2) * 1.4); // deep snow drifts higher
    return d < LIE ? 0 : Math.min(255, RIM + (d - LIE) * THICK);
  }

  /** What is left of snow `high` after treading: thin snow goes, thicker snow is packed flat. */
  private packed(high: number, X: number, Y: number) {
    const down = this.trodden && X >= 0 && X < this.width ? this.trodden[Y * this.width + X] : 0;
    return down && high ? Math.max(high > RIM + (1.3 - LIE) * THICK ? 6 : 0, high - down) : high;
  }

  private base(t: IsoTile, i: number, j: number): Uint8Array {
    const key = j * this.grid.w + i, { w, h } = TILE_ART, left = this.left(i, j), top = this.top(i, j);
    let H = this.untrodden.get(key);
    if (H) return H;
    const near = this.round(t, i, j);
    H = new Uint8Array(LINE * (h + 3)); // one pixel more on every side, two below
    for (let y = -1; y < h + 2; y++) for (let x = -1; x <= w; x++)
      if (Math.abs(x - 31.5) + 2 * Math.abs(y - 15.5) <= 38) H[(y + 1) * LINE + x + 1] = this.height(near, i, j, left + x, top + y);
    this.untrodden.set(key, H);
    return H;
  }

  /**
   * Paints tile (i, j) into RGBA data at `at` (the index of its first pixel's red), `stride` pixels per row.
   * `water(px, py)`: pixels of the ground art that snow must leave open.
   */
  paint(i: number, j: number, data: Uint8Array | Uint8ClampedArray, at: number, stride: number, water?: (px: number, py: number) => boolean) {
    const { w, h } = TILE_ART, t = tileAt(this.grid, i, j)!, left = this.left(i, j), top = this.top(i, j);
    const line = LINE, H = this.base(t, i, j).slice();
    for (let k = 0; k < H.length; k++) if (H[k]) H[k] = this.packed(H[k], left + (k % line) - 1, top + Math.floor(k / line) - 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = at + (y * stride + x) * 4, p = (y + 1) * line + x + 1, high = H[p];
      const inside = Math.abs(x - 31.5) + 2 * Math.abs(y - 15.5) <= 32;
      if (!high || !inside || water?.(x, y)) { data[k] = data[k + 1] = data[k + 2] = data[k + 3] = 0; continue; }
      const below = H[p + line], deep = high > 70 && !H[p + 2 * line];
      // Lit from the upper left: ground falling away towards the viewer is in shade, ground facing up the screen is bright.
      const slope = (H[p - line] + H[p - 1] - below - H[p + 1]) / 2;
      let c = slope < -5 ? 0 : slope > 14 ? 3 : slope > 5 ? 2 : 1;
      // Trodden: blue, darkest under the far wall, with the near rim catching the light.
      const n = (top + y) * this.width + left + x, behind = !!this.trodden && this.trodden[n - this.width] > PRINT;
      if (this.trodden && this.trodden[n] > PRINT) c = behind ? 3 : 4;
      else if (behind) c = 0;
      if (!below) c = high > 45 ? 4 : 3;
      else if (deep) c = 3;
      // A few sparkles, and a soft grain so wide fields don't look flat.
      const seed = Math.imul(left + x, 73856093) ^ Math.imul(top + y, 19349663), chance = (Math.imul(seed ^ (seed >>> 13), 1274126177) >>> 8) % 97;
      if (c === 1 && chance < 3) c = chance ? 0 : 2;
      const [r, g, b] = SNOW_COLOURS[c];
      data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = 255;
    }
  }

  /** Treads an oval into the snow, `r` art px wide each way, `amount` deep. Returns the tiles whose picture changed. */
  tread(x: number, y: number, r: number, amount: number) { return this.stamp((this.trodden ??= this.plane()), x, y, r, () => amount); }

  /** Lays fresh snow round a point, thickest in the middle, and fills the tracks there. `r` in world px on the ground. */
  lay(x: number, y: number, r: number, depth: number) {
    const filled = this.stamp((this.trodden ??= this.plane()), x, y, r * 2, () => 0, true), tiles = this.stamp((this.fresh ??= this.plane()), x, y, r * 2, (far) => depth * 100 * (1 - far * far));
    for (const [i, j] of tiles) this.untrodden.delete(j * this.grid.w + i);
    return [...filled, ...tiles];
  }

  private stamp(on: Uint8Array, x: number, y: number, r: number, amount: (far: number) => number, clear = false): [number, number][] {
    const cx = Math.round((x - y) / TILE * 32 + this.grid.h * 32), cy = Math.round((x + y) / TILE * 16), rows = on.length / this.width;
    const touched = new Map<number, [number, number]>();
    for (let Y = Math.max(0, Math.floor(cy - r / 2)); Y <= Math.min(rows - 1, cy + r / 2); Y++) for (let X = Math.max(0, cx - r); X <= Math.min(this.width - 1, cx + r); X++) {
      const far = Math.hypot((X - cx) / r, (Y - cy) * 2 / r);
      if (far > 1) continue;
      const k = Y * this.width + X, v = clear ? 0 : Math.max(on[k], Math.min(200, amount(far)));
      if (v === on[k]) continue;
      on[k] = v;
      const a = (X + 0.5) / 32 - this.grid.h, b = (Y + 0.5) / 16, i = Math.floor((b + a) / 2), j = Math.floor((b - a) / 2);
      touched.set(j * this.grid.w + i, [i, j]);
    }
    // A pixel's shade depends on the pixels beside it, so the tiles next to an edge change too.
    for (const [i, j] of [...touched.values()]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (tileAt(this.grid, i + dx, j + dy)) touched.set((j + dy) * this.grid.w + i + dx, [i + dx, j + dy]);
    return [...touched.values()].filter(([i, j]) => tileAt(this.grid, i, j));
  }

  /** Is there snow under a world point? 0 for bare ground, more the deeper it lies. */
  at(x: number, y: number): number {
    const i = Math.floor(x / TILE), j = Math.floor(y / TILE), t = tileAt(this.grid, i, j);
    if (!holdsSnow(t) || t.ramp) return 0;
    const X = Math.round((x - y) / TILE * 32 + this.grid.h * 32), Y = Math.round((x + y) / TILE * 16);
    return this.packed(this.height(this.round(t, i, j), i, j, X, Y), X, Y);
  }
}
