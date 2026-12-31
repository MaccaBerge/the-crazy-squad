// Snow as level data: how deep it lies on each tile, painted in the level editor. snowSurface.ts turns it into pixels. No Phaser.

import { isHole, type IsoGrid, type IsoTile } from './iso';

/** How deep snow lies on a tile. None: undefined. */
export type SnowDepth = 1 | 2 | 3;
export const SNOW_DEPTHS: readonly SnowDepth[] = [1, 2, 3];

/** What the brush paints on water: this, and 0 for open, 1 for thin ice and 2 for firm ice. */
export const ICE = 10;
export type FrozenAs = 10 | 11 | 12;

/** Snow lies on anything dry: grass, paths, stairs and bridges. */
export const holdsSnow = (t: IsoTile | undefined): t is IsoTile => !!t && !t.water && !isHole(t);

export const hasSnow = (g: IsoGrid) => g.tiles.some((t) => t.snow && !t.water);

/** The level file's `snow` key: a digit per tile, 0 where it stays bare, or nothing when nobody painted any. */
export function writeSnow(g: IsoGrid): string[] | undefined {
  if (!g.tiles.some((t) => t.snow !== undefined)) return;
  return Array.from({ length: g.h }, (_, y) => g.tiles.slice(y * g.w, (y + 1) * g.w).map((t) => t.snow ?? '.').join(''));
}

/** Lays the snow of a level file on its tiles. Anything unreadable is left bare, so a level never fails to open over snow. */
export function readSnow(g: IsoGrid, rows: unknown) {
  if (!Array.isArray(rows)) return;
  g.tiles.forEach((t, i) => {
    const row = rows[Math.floor(i / g.w)], depth = typeof row === 'string' ? '0123'.indexOf(row[i % g.w] || '-') : -1;
    if (depth >= 0 && ((!!t.water && !!g.soil) || holdsSnow(t)) && (depth || g.soil)) t.snow = depth as SnowDepth | 0;
  });
}

/** Paints snow. Without a depth the tile goes by the snow of the whole level again. Depth 0 keeps it bare, and in the older looks, which have no such snow, only clears it. Water takes ice only, and land takes snow only: ICE and what ice.ts says about it, 0 open, 1 thin, 2 firm. */
export function paintSnow(g: IsoGrid, cells: readonly { x: number; y: number }[], depth: SnowDepth | 0 | undefined | FrozenAs) {
  for (const { x, y } of cells) {
    const t = g.tiles[y * g.w + x];
    if (depth !== undefined && (depth >= ICE) !== !!t.water) continue;
    if (depth !== undefined && depth >= ICE) { if (g.soil) t.snow = (depth - ICE) as 0 | 1 | 2; }
    else if (depth !== undefined && holdsSnow(t) && (depth || g.soil)) t.snow = depth as SnowDepth | 0;
    else delete t.snow;
  }
}

/** Every tile of the level, for "Cover everything" and "Melt it all". */
export const everywhere = (g: IsoGrid) => g.tiles.map((_, i) => ({ x: i % g.w, y: Math.floor(i / g.w) }));
