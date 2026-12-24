// The level drawn small: the pictures on saved areas, and the map for finding your way.

import { TILE } from '../world/constants';
import { STEP } from '../world/iso';
import type { Level } from '../world/levelFile';
import type { Art } from './art';
import { drawItems, picture, type Item } from './picture';

/** How a small picture lies over the level: a projected point p is drawn at (x + p.x * scale, y + p.y * scale). */
export interface Frame { x: number; y: number; scale: number }

/** Fits a whole level, trees and cliffs too, into `w` by `h` px. */
export function frameOf({ grid: g }: Level, w: number, h: number): Frame {
  const top = g.tiles.reduce((n, t) => Math.max(n, t.h), 0) * STEP + 44, wide = (g.w + g.h) * TILE, high = wide / 2 + top + 8;
  const scale = Math.min(w / wide, h / high);
  return { x: w / 2 - (g.w - g.h) * TILE / 2 * scale, y: (h - high * scale) / 2 + top * scale, scale };
}

/** Draws a level into a canvas of `w` by `h` px. Drawn larger first, so it shrinks smoothly. `items`: its pictures, if they are at hand. */
export function miniature(c: HTMLCanvasElement, l: Level, art: Art, w: number, h: number, items: Item[] = picture(l, art, 'small')): Frame {
  const frame = frameOf(l, w, h), more = Math.max(1, Math.min(4, 2 ** Math.floor(Math.log2(1 / frame.scale))));
  const big = document.createElement('canvas');
  (big.width = w * more), (big.height = h * more);
  drawItems(big.getContext('2d')!, items, { x: frame.x * more, y: frame.y * more }, frame.scale * more, 0, () => 1);
  (c.width = w), (c.height = h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(big, 0, 0, w, h);
  return frame;
}
