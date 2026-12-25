// The level drawn small: the pictures on saved areas, and the map for finding your way.

import { TILE } from '../world/constants';
import { STEP, tileAt } from '../world/iso';
import type { Level } from '../world/levelFile';
import { asLevel, take } from './area';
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

const SEEN = 32; // tiles across
/** The ground where a level starts, to know it by in a list. However big the level is, only what is near is drawn. */
export function glimpse(c: HTMLCanvasElement, l: Level, art: Art) {
  const { width: w, height: h } = c, g = l.grid, wide = Math.min(SEEN, g.w), high = Math.min(SEEN, g.h), at = l.things.find((t) => t.kind === 'start') ?? { x: g.w / 2, y: g.h / 2 };
  const corner = (n: number, size: number, all: number) => Math.max(0, Math.min(all - size, Math.round(n - size / 2))), a = { x: corner(at.x, wide, g.w), y: corner(at.y, high, g.h), w: wide, h: high };
  const part = asLevel(take(l, a)), scale = (w + 2 * h) / (2 * Math.min(wide, high) * TILE), mid = { x: (wide - high) / 2 * TILE, y: (wide + high) / 4 * TILE - (tileAt(g, a.x + (wide >> 1), a.y + (high >> 1))?.h ?? 0) * STEP };
  const big = document.createElement('canvas'), more = 2; // drawn larger first, so it shrinks smoothly
  (big.width = w * more), (big.height = h * more);
  drawItems(big.getContext('2d')!, picture(part, art, 'small'), { x: (w / 2 - mid.x * scale) * more, y: (h / 2 - mid.y * scale) * more }, scale * more, 0, () => 1);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high', ctx.clearRect(0, 0, w, h), ctx.drawImage(big, 0, 0, w, h);
}
