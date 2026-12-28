// Paints the sheet that tilesets.ts lays out. A wall is drawn straight from the front and leans to both sides here, by whole px,
// so no px of it is stretched. A ground goes in as it is: where it ends, the shader frays its edge. No Phaser.

import { CELL, MARGIN, SET_KINDS, sheetHigh, tilesets, type Tileset } from './tilesets';

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;
/** How bright the side of the land that faces down and to the right is, next to the other. */
const EAST = 0.78;

/** Paints one tileset into the sheet. */
export function paintSet(out: Pixels, s: Tileset, from: Pixels) {
  const [w, h] = s.size, { data } = from, high = h - s.lip;
  const put = (x: number, y: number, k: number, lit = 1) => { const to = (y * out.width + x) * 4; if (data[k + 3] < 128) return; for (let c = 0; c < 3; c++) out.data[to + c] = data[k + c] * lit; out.data[to + 3] = 255; };
  /** Both sides of the land, side by side: south on the left and east on the right. `more`: the last row there is to take. */
  const lean = (sx: number, sy: number, left: number, top: number, rows: number, more: number) => {
    for (let y = 0; y <= rows; y++) for (let x = 0; x < 16; x++) {
      const k = (Math.min(top + y, more) * w + left + x) * 4; // a row more than it is high, or the ground at its foot shows gaps
      put(sx + x, sy + 8 + (x >> 1) + y, k), put(sx + 16 + x, sy + 15 - (x >> 1) + y, k, EAST);
    }
  };
  if (s.kind === 'wall') { const foot = (s.top + s.middle + s.foot) * 16; for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) lean(s.x + 2 * x, s.y + 2 * y, x, y, 16, y < foot ? foot - 1 : h - 1); return; }
  // A piece of a cliff is drawn as it stands on the south side, and turned for the east side. A corner has both sides already.
  if (s.kind === 'cliff') {
    for (const { y: top, high, pieces } of s.rows) pieces.forEach((p, n) => {
      const corner = p === 'outside' || p === 'inside', wide = p === 'narrow' ? 16 : 32;
      for (let y = top; y < top + high; y++) for (let x = 0; x < wide; x++) {
        const k = (y * w + n * CELL + MARGIN + x) * 4;
        put(s.x + 64 * n + x, s.y + y, k, corner && (p === 'outside') === x > 15 ? EAST : 1);
        if (!corner) put(s.x + 64 * n + 32 + wide - 1 - x, s.y + y, k, EAST);
      }
    });
    return;
  }
  if (s.kind === 'stairs') { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(s.x + x, s.y + y, (y * w + x) * 4); return; }
  for (let y = 0; y < high + 8; y++) for (let x = 0; x < w + 16; x++) put(s.x + x, s.y + y, ((y % high) * w + (x % w)) * 4);
  if (s.lip) for (let x = 0; x < w; x += 16) lean(s.x + 2 * x, s.y + high + 8, x, high, s.lip - 1, h - 1);
}

type Picture = HTMLImageElement | HTMLCanvasElement;
/** `twilight-pass` with every tileset below it. `art`: the picture of each, by its id; one that is missing leaves its place empty. Without any it is the picture itself. */
export function withTilesets(pass: Picture, art: (s: Tileset) => CanvasImageSource | undefined): Picture {
  const all = SET_KINDS.flatMap(tilesets);
  if (!all.length) return pass;
  const paper = (w: number, h: number) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h); return c.getContext('2d', { willReadFrequently: true })!; };
  const ctx = paper(pass.width, sheetHigh());
  ctx.drawImage(pass, 0, 0);
  const out = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const s of all) {
    const img = art(s), [w, h] = s.size;
    if (!img) continue;
    const own = paper(w, h);
    own.drawImage(img, 0, 0), paintSet(out, s, own.getImageData(0, 0, w, h));
  }
  ctx.putImageData(out, 0, 0);
  return ctx.canvas;
}
