// Meadow ground (Nostra-style grass): instead of showing the grass tile, code paints one continuous field of dense,
// sun-lit grass tufts over the grass pixels of every Ground tile that has the `meadow` property. It's drawn in world
// space, so it never repeats or shows tile seams. Large light and shade bands (value noise) pick each tuft's colours.
// Pure maths in meadowPixels(); the drawing is one canvas texture just above the ground.
import * as Phaser from 'phaser';
import { DEPTH, TILE } from './constants';

const hash = (x: number, y: number, seed: number) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise in 0..1, smooth between grid points `cell` px apart. */
export function noise(x: number, y: number, cell: number, seed: number) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = smooth(x / cell - gx), fy = smooth(y / cell - gy);
  const a = hash(gx, gy, seed), b = hash(gx + 1, gy, seed), c = hash(gx, gy + 1, seed), d = hash(gx + 1, gy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Light bands from shade to full sun, each [ground between tufts, blade root, blade body, blade tip], from the leaf and fern ramps. */
export const BANDS = [
  [0x2c4632, 0x2c4632, 0x3e6a38, 0x5e9640],
  [0x2c4632, 0x3e6a38, 0x5e9640, 0x8ebe48],
  [0x3e6a38, 0x3f7a2e, 0x629f54, 0x8ebe48],
  [0x3e6a38, 0x5e9640, 0x8ebe48, 0xc8e46c],
] as const;

/** Which light band (0 shade .. 3 sun) world pixel (x, y) sits in: blobs about 4 tiles across. */
export const bandAt = (x: number, y: number, seed = 1) =>
  Math.max(0, Math.min(3, Math.floor((noise(x, y, 56, seed) * 0.75 + noise(x, y, 12, seed + 3) * 0.25) * 4.4 - 0.6)));

/**
 * The meadow over a w×h px area, as 0xRRGGBB per pixel: a band-coloured floor, then tufts of 3–5 blades (1 px wide,
 * 2–6 px tall, outer blades shorter and bending out) scattered about one per 14 px², drawn back to front.
 */
export function meadowPixels(w: number, h: number, seed = 1): Uint32Array {
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = BANDS[bandAt(x, y, seed)][0];
  const count = Math.floor((w * h) / 14);
  const tufts: [number, number, number][] = [];
  for (let i = 0; i < count; i++) tufts.push([Math.floor(hash(i, 1, seed) * w), Math.floor(hash(i, 2, seed) * h), i]);
  tufts.sort((a, b) => a[1] - b[1]);
  for (const [tx, ty, i] of tufts) {
    const [, root, body, tip] = BANDS[bandAt(tx, ty, seed)];
    const blades = 3 + Math.floor(hash(i, 3, seed) * 3);
    for (let k = 0; k < blades; k++) {
      const dx = k - (blades >> 1);
      const len = Math.max(2, 3 + Math.floor(hash(i, 10 + k, seed) * 4) - Math.abs(dx));
      for (let j = 0; j < len; j++) {
        const x = tx + dx + (dx && j >= len - 2 ? Math.sign(dx) : 0), y = ty - j;
        if (x < 0 || y < 0 || x >= w) continue;
        out[y * w + x] = j === 0 ? root : j === len - 1 ? tip : body;
      }
    }
  }
  return out;
}

/** The leaf, fern and moss ramps of art/palette.mjs: the colours grass is drawn in. */
const GREENS = new Set([
  0x2c4632, 0x3e6a38, 0x5e9640, 0x8ebe48, 0xc8e46c, 0x1d5217, 0x3f7a2e, 0x629f54, 0xa1b875, 0x4f4a1c, 0x6b6324, 0x818634, 0xb3b85a,
]);

/** Paints the meadow over the grass pixels of every Ground tile with `meadow`, just above the ground. */
export function addMeadow(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap, ground?: Phaser.Tilemaps.TilemapLayer) {
  if (!ground) return;
  const cells: Phaser.Tilemaps.Tile[] = [];
  ground.forEachTile((t) => {
    if ((t.properties as { meadow?: boolean } | undefined)?.meadow) cells.push(t);
  });
  if (!cells.length) return;
  const reads = new Map<string, ImageData>(); // each tileset image, read once
  const read = (ts: Phaser.Tilemaps.Tileset) => {
    if (!reads.has(ts.name)) {
      const img = ts.image!.getSourceImage() as HTMLImageElement;
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!;
      c.drawImage(img, 0, 0);
      reads.set(ts.name, c.getImageData(0, 0, img.width, img.height));
    }
    return reads.get(ts.name)!;
  };
  const W = map.widthInPixels, H = map.heightInPixels;
  const field = meadowPixels(W, H);
  const key = 'meadow';
  if (scene.textures.exists(key)) scene.textures.remove(key); // left over from before a level restart
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(W, H);
  for (const tile of cells) {
    const ts = tile.tileset!;
    const src = read(ts), at = ts.getTileTextureCoordinates(tile.index) as { x: number; y: number };
    for (let dy = 0; dy < TILE; dy++)
      for (let dx = 0; dx < TILE; dx++) {
        const i = ((at.y + dy) * src.width + at.x + dx) * 4;
        if (!GREENS.has((src.data[i] << 16) | (src.data[i + 1] << 8) | src.data[i + 2])) continue; // grass only, not dirt, water or cliff
        const x = tile.x * TILE + dx, y = tile.y * TILE + dy, c = field[y * W + x], o = (y * W + x) * 4;
        img.data[o] = c >> 16, img.data[o + 1] = (c >> 8) & 255, img.data[o + 2] = c & 255, img.data[o + 3] = 255;
      }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  scene.add.image(0, 0, key).setOrigin(0).setDepth(DEPTH.Ground + 1);
}
