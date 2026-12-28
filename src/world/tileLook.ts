// What each tile of an isometric level is drawn with. The game (isoView.ts) and the level editor both ask here, so a
// level looks the same in both. No Phaser.

import { tileAt, type IsoGrid } from './iso';
import { groundFrame } from './isoGround';
import { riverFrame } from './river';

/** A hand-picked tile look: 'p0'–'p15' a grass and path piece, 's0'–'s511' a shore piece. Unset: worked out from the neighbours. */
export type Piece = `p${number}` | `s${number}`;

export type TileTop =
  | { sheet: 'valley'; frame: number; flipX: boolean; flipY: boolean } // grass and path
  | { sheet: 'banks'; frame: number } // water and its shores
  | { sheet: 'plain' }; // a placeholder `top:<ground>`

/** Does dirt lie on the corner (north) of tile (x, y)? Paths are painted on corners, so they run on across tile edges. */
export function dirtAt(grid: IsoGrid, x: number, y: number): boolean {
  const t = tileAt(grid, x, y);
  // Carry dirt across both ends of the full stair and bridge width.
  const joins = (i: number, j: number) => { const n = tileAt(grid, i, j); return n?.ground === 'bridge' || !!n?.ramp; };
  return t?.ground === 'path' || !!t?.path || joins(x, y) || joins(x - 1, y) || joins(x, y - 1) || joins(x - 1, y - 1);
}

/** The grass and path frame: which corners are dirt (0–15), plus bits that vary the solid tiles. */
export const pathFrame = (grid: IsoGrid, x: number, y: number) => groundFrame(x, y, (i, j) => dirtAt(grid, i, j));

export function tileTop(grid: IsoGrid, x: number, y: number): TileTop {
  const t = tileAt(grid, x, y)!, piece = t.piece, wet = t.water || t.ground === 'bridge';
  if (piece?.[0] === 's') return { sheet: 'banks', frame: +piece.slice(1) };
  const auto = pathFrame(grid, x, y), frame = piece ? (auto & ~15) | +piece.slice(1) : auto, corners = frame & 15;
  const bank = piece ? 0 : riverFrame(grid, x, y);
  if (bank && (wet || t.ground === 'sand' || (t.ground === 'grass' && !corners))) return { sheet: 'banks', frame: bank };
  if (t.ground !== 'grass' && t.ground !== 'path') return { sheet: 'plain' };
  const solid = corners === 0 || corners === 15;
  return { sheet: 'valley', frame: corners, flipX: solid && !!(frame & 16), flipY: solid && !!(frame & 32) };
}

/** The look a tile has now, as a piece to keep when its neighbours change. */
export function pieceNow(grid: IsoGrid, x: number, y: number): Piece | undefined {
  const top = tileTop(grid, x, y);
  return top.sheet === 'plain' ? undefined : `${top.sheet === 'banks' ? 's' : 'p'}${top.frame}`;
}

/** Does the bridge on this tile run north to south? By default it runs west to east. */
export function bridgeRunsNorth(grid: IsoGrid, x: number, y: number): boolean {
  const reach = (dx: number, dy: number) => { // tiles of bridge until land, or Infinity if it ends in water
    for (let i = 1; ; i++) { const t = tileAt(grid, x + dx * i, y + dy * i); if (!t || t.water) return Infinity; if (t.ground !== 'bridge') return i; }
  };
  return reach(0, -1) + reach(0, 1) < reach(-1, 0) + reach(1, 0);
}

export interface Fall { x: number; y: number; k?: number; east?: boolean } // k: the height level it lands on, 0 if unset

/** Waterfalls: wherever water meets lower water to the south or east, one piece per height level. `box`: only from these tiles. */
/** Whether water goes over the edge of a tile here, past step `k` of the cliff. */
export function fallsAt(grid: IsoGrid, x: number, y: number, k: number, east: boolean): boolean {
  const t = tileAt(grid, x, y), n = tileAt(grid, x + +east, y + +!east);
  return !!t?.water && t.h > k && !!n && (!!n.water || n.ground === 'bridge') && n.h <= k;
}
export function findFalls(grid: IsoGrid, { x0, y0, x1, y1 } = { x0: 0, y0: 0, x1: grid.w, y1: grid.h }): Fall[] {
  const falls: Fall[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const t = tileAt(grid, x, y)!;
    if (!t.water) continue;
    for (const east of [false, true]) {
      const n = tileAt(grid, x + +east, y + +!east);
      if (n?.water || n?.ground === 'bridge') for (let k = n.h; k < t.h; k++) falls.push({ x, y, k, east });
    }
  }
  return falls;
}
