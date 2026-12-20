// Ground patches: big, soft-looking areas of darker and lighter green over grass tiles, so a large field reads as one
// meadow with moss and sun patches instead of a grid of the same tile. Only on Ground tiles whose tile has the
// `patches` property, and only on their green pixels, so a patch follows the grass edge instead of the tile square.
// Pure maths in patchAt(); the drawing is one canvas texture under the decor.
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

export type Patch = 'dark' | 'light' | 'none';

/** Which patch covers world pixel (x, y): large blobs (about 6 tiles across) with ragged 2 px edges. */
export function patchAt(x: number, y: number, seed = 1): Patch {
  const bx = x - (x % 2), by = y - (y % 2); // 2 px blocks keep the edges chunky, like the art
  const n = noise(bx, by, 96, seed) * 0.8 + noise(bx, by, 14, seed + 7) * 0.2;
  return n < 0.36 ? 'dark' : n > 0.66 ? 'light' : 'none';
}

/** The leaf, fern and moss ramps of art/palette.mjs: the colours grass is drawn in. */
const GREENS = new Set([
  0x2c4632, 0x3e6a38, 0x5e9640, 0x8ebe48, 0xc8e46c, 0x1d5217, 0x3f7a2e, 0x629f54, 0xa1b875, 0x4f4a1c, 0x6b6324, 0x818634, 0xb3b85a,
]);

const COLOR: Record<Exclude<Patch, 'none'>, string> = {
  dark: 'rgba(44,70,50,0.38)', // leaf #2c4632
  light: 'rgba(200,228,108,0.16)', // leaf #c8e46c
};

/** Draws the patches over every Ground tile that has `patches`, just above the ground. Returns nothing to update. */
export function addGroundPatches(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap, ground?: Phaser.Tilemaps.TilemapLayer) {
  if (!ground) return;
  const cells: Phaser.Tilemaps.Tile[] = [];
  ground.forEachTile((t) => {
    if ((t.properties as { patches?: boolean } | undefined)?.patches) cells.push(t);
  });
  if (!cells.length) return;
  const pixels = new Map<string, ImageData>(); // each tileset image, read once
  const read = (ts: Phaser.Tilemaps.Tileset) => {
    if (!pixels.has(ts.name)) {
      const img = ts.image!.getSourceImage() as HTMLImageElement;
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!;
      c.drawImage(img, 0, 0);
      pixels.set(ts.name, c.getImageData(0, 0, img.width, img.height));
    }
    return pixels.get(ts.name)!;
  };
  const key = 'ground-patches';
  if (scene.textures.exists(key)) scene.textures.remove(key); // left over from before a level restart
  const tex = scene.textures.createCanvas(key, map.widthInPixels, map.heightInPixels)!;
  const ctx = tex.getContext();
  for (const tile of cells) {
    const ts = tile.tileset!;
    const src = read(ts), at = ts.getTileTextureCoordinates(tile.index) as { x: number; y: number };
    for (let dy = 0; dy < TILE; dy++)
      for (let dx = 0; dx < TILE; dx++) {
        const x = tile.x * TILE + dx, y = tile.y * TILE + dy;
        const p = patchAt(x, y);
        if (p === 'none') continue;
        const i = ((at.y + dy) * src.width + at.x + dx) * 4;
        if (!GREENS.has((src.data[i] << 16) | (src.data[i + 1] << 8) | src.data[i + 2])) continue; // grass only, not dirt, water or cliff
        ctx.fillStyle = COLOR[p];
        ctx.fillRect(x, y, 1, 1);
      }
  }
  tex.refresh();
  scene.add.image(0, 0, key).setOrigin(0).setDepth(DEPTH.Ground + 1);
}
