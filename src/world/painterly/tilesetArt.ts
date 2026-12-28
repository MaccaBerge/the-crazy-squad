// Paints the sheet that tilesets.ts lays out. A wall is drawn straight from the front and leans to both sides here, by whole px,
// so no px of it is stretched. A ground is one picture that runs on, cut into tiles and into every way it can meet another. No Phaser.

import { cellAt, groundCell, sheetHigh, spotsOf, tileset, tilesets, type Tileset } from './tilesets';

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;
/** How bright the side of the land that faces down and to the right is, next to the other. */
const EAST = 0.78;

function noise(x: number, y: number, w: number, h: number) { // smooth, and the same again after w by h
  const at = (i: number, j: number) => { let n = Math.imul(((i % w) + w) % w, 0x27d4eb2d) ^ Math.imul(((j % h) + h) % h, 0x165667b1); n = Math.imul(n ^ (n >>> 15), 0x85ebca6b); return ((n ^ (n >>> 13)) >>> 0) / 2 ** 32; };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
/** Whether a px of a tile belongs to the corners in `mask`. `x`, `y`: the px in the picture of the ground, `u`, `v`: in the tile. */
export function covered(mask: number, u: number, v: number, x: number, y: number, w: number, h: number): boolean {
  if (mask === 15) return true;
  const a = Math.max(0, Math.min(1, (v + 0.5 + (u - 15.5) / 2) / 16)), b = Math.max(0, Math.min(1, (v + 0.5 - (u - 15.5) / 2) / 16));
  const on = (bit: number) => (mask & bit ? 1 : 0), much = (on(1) * (1 - a) + on(2) * a) * (1 - b) + (on(8) * (1 - a) + on(4) * a) * b;
  return much + 0.42 * (noise(x / 4, y / 2, w / 4, h / 2) - 0.5) + 0.2 * (noise(x, y, w, h) - 0.5) > 0.5;
}
/** Px of a diamond of 32 × 16, the way the first grounds are cut. */
export const inDiamond = (u: number, v: number) => { const n = v < 8 ? v : 15 - v; return u >= 15 - 2 * n && u <= 16 + 2 * n; };

/** Paints one tileset into the sheet. */
export function paintSet(out: Pixels, s: Tileset, from: Pixels) {
  const [w, h] = s.size, { data } = from;
  const put = (x: number, y: number, k: number, lit = 1) => { const to = (y * out.width + x) * 4; if (data[k + 3] < 128) return; for (let c = 0; c < 3; c++) out.data[to + c] = data[k + c] * lit; out.data[to + 3] = 255; };
  /** Both sides of the land, side by side in one cell: south on the left and east on the right. */
  const lean = (cell: number, left: number, top: number, high: number, more = high) => {
    const { sx, sy } = cellAt(cell);
    for (let y = 0; y <= high; y++) for (let x = 0; x < 16; x++) {
      const k = ((top + Math.min(y, more)) * w + left + x) * 4; // a row more than it is high, or the ground at its foot shows gaps
      put(sx + x, sy + 8 + (x >> 1) + y, k), put(sx + 16 + x, sy + 15 - (x >> 1) + y, k, EAST);
    }
  };
  if (s.kind === 'wall') { for (let r = 0; r < h / 16; r++) for (let c = 0; c < w / 16; c++) lean(s.at + (r * w) / 16 + c, c * 16, r * 16, 16, r < s.top + s.middle + s.foot - 1 ? 16 : 15); return; }
  if (s.kind === 'stairs') { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const { sx, sy } = cellAt(s.at + (x >> 5)); put(sx + (x & 31), sy + y, (y * w + x) * 4); } return; }
  const high = h - s.lip, wide = w / 32, spots = spotsOf(s);
  for (let n = 0; n < spots; n++) for (let mask = 1; mask < 16; mask++) {
    const row = Math.floor(n / wide), left = 32 * (n % wide) + 16 * (row & 1), { sx, sy } = groundCell(s, n, mask);
    for (let v = 0; v < 16; v++) for (let u = 0; u < 32; u++) {
      const x = (left + u) % w, y = (row * 8 + v) % high;
      if (inDiamond(u, v) && covered(mask, u, v, x, y, w, high)) put(sx + u, sy + v, (y * w + x) * 4);
    }
  }
  if (s.lip) for (let c = 0; c < w / 16; c++) lean(s.at + spots * 8 + c, c * 16, high, s.lip - 1);
}

type Picture = HTMLImageElement | HTMLCanvasElement;
/** `twilight-pass` with every tileset below it. `load`: a picture by its file; one that is missing leaves its place empty. Without any it is the picture itself. */
export async function withTilesets(pass: Picture, load: (file: string) => Promise<CanvasImageSource | undefined>): Promise<Picture> {
  const all = (['wall', 'ground', 'stairs'] as const).flatMap(tilesets);
  return all.length ? sheetOf(pass, all, new Map(await Promise.all(all.map(async (s) => [s.id, await load(s.file).catch(() => undefined)] as const)))) : pass;
}
/** The same with pictures that are there already. */
export function sheetOf(pass: Picture, all: readonly Tileset[], art: ReadonlyMap<string, CanvasImageSource | undefined>): Picture {
  const paper = (w: number, h: number) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h); return c.getContext('2d', { willReadFrequently: true })!; };
  const ctx = paper(pass.width, sheetHigh());
  ctx.drawImage(pass, 0, 0);
  const out = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const s of all) {
    const img = art.get(s.id);
    if (!img || tileset(s.id, s.kind) !== s) continue;
    const own = paper(...(s.size as [number, number]));
    own.drawImage(img, 0, 0), paintSet(out, s, own.getImageData(0, 0, ...(s.size as [number, number])));
  }
  ctx.putImageData(out, 0, 0);
  return ctx.canvas;
}
