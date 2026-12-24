// Where a plant or a stone stands and what of it is solid. All in world px, before the isometric projection. From Phase 5D.

import type { Vec } from '../../movement';
import { eachTile, shapeOf, type Body } from '../blocks';
import { TILE } from '../constants';
import { surfaceZ, type IsoGrid, type Trunk } from '../iso';
import { blocks, flora, type Flora, type FloraId } from './pack';
import { solidOf } from './turn';

/** A plant on tile (x, y), `dx`, `dy` px from the middle, turned so many degrees round its foot. */
export interface Planted { x: number; y: number; dx?: number; dy?: number; flip?: boolean; turn?: number }

/** Its foot, and what of it nobody walks through. Mirrored on screen, world x and y change places. */
export function placed(a: Flora, t: Planted): Vec & { blockers: Body[] } {
  const x = TILE * t.x + TILE / 2 + (t.dx ?? 0), y = TILE * t.y + TILE / 2 + (t.dy ?? 0);
  return { x, y, blockers: a.shapes?.map((s) => ({ x, y, shape: shapeOf(s, t.flip, t.turn) })) ?? solidOf(a.collision, t.flip, t.turn).map(([p, q]) => ({ x: x + p, y: y + q })) };
}
/** The foot's px from the left of the picture, as it is drawn. */
export const originX = (a: Flora, flip?: boolean) => (flip ? a.w - a.anchor[0] : a.anchor[0]);

/** The tiles they are on. */
export function touched(blockers: readonly Body[]): Vec[] {
  const cells = new Map<string, Vec>();
  for (const b of blockers) eachTile(b, 0, (x, y) => cells.set(`${x},${y}`, { x, y }));
  return [...cells.values()];
}

/** What it blocks in the game, on the height of the ground its foot stands on. */
export function trunksOf(grid: IsoGrid, id: FloraId, t: Planted): Trunk[] {
  const a = flora(id), p = placed(a, t), z = surfaceZ(grid, p.x, p.y);
  return p.blockers.map((b) => ({ ...b, z, height: a.height }));
}

/** How far from the middle of its tile a level of format 12 could have it. */
export const roam = (a: Flora) => (blocks(a) ? 4 : a.category === 'detail' ? 7 : 6);
