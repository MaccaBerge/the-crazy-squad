// Where a plant or a stone stands and what of it is solid. All in world px, before the isometric projection. From Phase 5D.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { surfaceZ, type IsoGrid, type Trunk } from '../iso';
import { flora, type Flora, type FloraId } from './pack';

/** A plant on tile (x, y), `dx`, `dy` px from the middle. */
export interface Planted { x: number; y: number; dx?: number; dy?: number; flip?: boolean }

/** Its foot, and the middles of the circles nobody walks through. Mirrored on screen, world x and y change places. */
export function placed(a: Flora, t: Planted): Vec & { blockers: Vec[] } {
  const x = TILE * t.x + TILE / 2 + (t.dx ?? 0), y = TILE * t.y + TILE / 2 + (t.dy ?? 0);
  return { x, y, blockers: a.collision.map(([p, q]) => ({ x: x + (t.flip ? q : p), y: y + (t.flip ? p : q) })) };
}
/** The foot's px from the left of the picture, as it is drawn. */
export const originX = (a: Flora, flip?: boolean) => (flip ? a.size - a.anchor[0] : a.anchor[0]);

const R = 5;
/** The tiles those circles touch. */
export function touched(blockers: readonly Vec[]): Vec[] {
  const cells = new Map<string, Vec>();
  for (const b of blockers)
    for (let x = Math.floor((b.x - R) / TILE); x <= Math.floor((b.x + R) / TILE); x++)
      for (let y = Math.floor((b.y - R) / TILE); y <= Math.floor((b.y + R) / TILE); y++) {
        const dx = Math.max(TILE * x - b.x, 0, b.x - TILE * x - TILE), dy = Math.max(TILE * y - b.y, 0, b.y - TILE * y - TILE);
        if (dx * dx + dy * dy < R * R) cells.set(`${x},${y}`, { x, y });
      }
  return [...cells.values()];
}

/** What it blocks in the game, on the height of the ground its foot stands on. */
export function trunksOf(grid: IsoGrid, id: FloraId, t: Planted): Trunk[] {
  const a = flora(id), p = placed(a, t), z = surfaceZ(grid, p.x, p.y);
  return p.blockers.map((b) => ({ ...b, z, height: a.height }));
}

/** How far from the middle of its tile it may stand: solid things stay near it, so their tile is the one that is blocked. */
export const roam = (a: Flora) => (a.collision.length ? 4 : a.category === 'detail' ? 7 : 6);
export function nudge(id: FloraId, off: Vec): { dx: number; dy: number } {
  const most = roam(flora(id)), keep = (n: number) => Math.max(-most, Math.min(most, Math.round(n))) || 0;
  return { dx: keep(off.x), dy: keep(off.y) };
}
