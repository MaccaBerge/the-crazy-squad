// Edges that nobody would see: land that drops away up the screen, to the north or the west, has its wall on the far side. The
// ground looks the same at every height, so a Painterly level shows such an edge itself: a thin light rim on top, and shade on
// the lower ground behind it. The shade doesn't follow the sun. A real shadow would fall towards the viewer, or lie hidden
// behind the ledge at every hour of the clock. glsl.ts draws both, from the map of heights that stage.ts keeps. No Phaser.

import { TILE } from '../constants';
import { topsAt, type Tops } from '../soft';
import { isHole, MAX_HEIGHT, passable, slopes, tileAt, type IsoGrid, type IsoTile } from '../iso';

/** World px that the shade reaches past what the ledge hides, along each side of a tile: the dark part, and all of it. */
export const SHADE = { near: 10, far: 29 } as const;
/** World px between two looks towards the viewer. */
export const LOOK = 4;
/** What `kind` of a slab gets more for each step (slabs.ts), so the shader leaves all other ground alone. With shade from MAX_HEIGHT steps up it is still under a half, where another kind would begin. */
export const MARK = 0.03;

/** How high the land is with a cracked wall or a false cliff on it, in levels. -1 where there is none. */
export function landHigh(g: IsoGrid, blocks: ReadonlyMap<number, number>, x: number, y: number): number {
  const t = tileAt(g, x, y);
  return !t || isHole(t) ? -1 : Math.max(t.h, blocks.get(y * g.w + x) ?? 0);
}

/** What a slope gets more in the map of heights: it reaches almost as high as the land it leads to, so no edge is seen between them. */
export const slopeHigh = (t: IsoTile | undefined, tops?: Tops) => (tops ? softHigh(t!.h, tops) : (slopes(t) ? (t.slope === 'low' ? 7 : 15) : 0));
/** Soft land that isn't level counts as high as its highest corner, and never as a whole step, which would be level land. */
const softHigh = (h: number, tops: Tops) => { const n = 16 * (Math.max(...tops) - h); return n % 16 ? n : n - 1; };

/** True for the top of an edge that faces away: the ground up the screen from it is lower. `h`: another height than the tile's own. */
export const isRim = (g: IsoGrid, blocks: ReadonlyMap<number, number>, x: number, y: number, h = landHigh(g, blocks, x, y)) =>
  [[x - 1, y], [x, y - 1]].some(([i, j]) => { const own = tileAt(g, x, y), by = tileAt(g, i, j); if (own?.soft || by?.soft) return !!by && !isHole(by) && !passable(g, x, y, i, j) && by.h < h; const n = landHigh(g, blocks, i, j); return n >= 0 && n + (slopeHigh(tileAt(g, i, j)) > 7 ? 1 : 0) < h; });

/** How many steps higher the land is whose shade can reach this tile. 0 for none. `top`: how high the land is that can be near, if that is known: it saves most of the looking. */
export function shadeOn(g: IsoGrid, blocks: ReadonlyMap<number, number>, x: number, y: number, h = landHigh(g, blocks, x, y), top = MAX_HEIGHT): number {
  let most = 0;
  if (!blocks.size) { // the same, without a look at each of the tiles for a wall on it: this is asked for every tile that is drawn anew
    const { w, h: high, tiles } = g;
    for (let d = 0; d <= top - h + 1; d++) for (let n = 0; n < 3; n++) {
      const i = x + d + (n === 1 ? 1 : 0), j = y + d + (n === 2 ? 1 : 0);
      if (i < 0 || j < 0 || i >= w || j >= high) continue;
      const t = tiles[j * w + i], drop = t.h - h;
      if (drop > most && d * TILE < drop * TILE + SHADE.far && !isHole(t)) most = drop;
    }
    return most;
  }
  // Straight towards the viewer. A step hides as much ground behind it as it is high, one tile.
  for (let d = 0; d <= top - h + 1; d++) for (const [i, j] of [[d, d], [d + 1, d], [d, d + 1]]) {
    const drop = landHigh(g, blocks, x + i, y + j) - h;
    if (drop > most && d * TILE < drop * TILE + SHADE.far) most = drop;
  }
  return most;
}

/** The highest land from which shade can reach any of these tiles. */
export function topNear({ w, h, tiles }: IsoGrid, blocks: ReadonlyMap<number, number>, { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }): number {
  if (blocks.size) return MAX_HEIGHT;
  let top = 0;
  for (let y = y0; y < Math.min(h, y1 + MAX_HEIGHT + 2); y++) for (let k = y * w + x0; k < y * w + Math.min(w, x1 + MAX_HEIGHT + 2); k++) if (tiles[k].h > top) top = tiles[k].h;
  return top;
}

/** The part of `kind` that says so: 0 for ground with no such edge near it. */
export function ledgeMark(g: IsoGrid, blocks: ReadonlyMap<number, number>, x: number, y: number, h?: number, top?: number): number {
  const shade = shadeOn(g, blocks, x, y, h, top);
  return shade || isRim(g, blocks, x, y, h) ? MARK * (shade + 1) : 0;
}

/** Where a plant would cover the edge: on its rim, and right behind it. */
export const coversEdge = (g: IsoGrid, x: number, y: number): boolean => {
  const h = tileAt(g, x, y)?.h ?? 0, high = (i: number, j: number) => tileAt(g, x + i, y + j)?.h ?? h;
  return [[-1, 0], [0, -1], [-1, -1]].some(([i, j]) => high(i, j) < h) || [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]].some(([i, j]) => high(i, j) > h);
};
