// Ponds and rivers that are frozen over in a Painterly Twilight level: where the ice carries, and how it breaks. What the builder
// says about a tile of water is kept where snow is kept on land (IsoTile.snow): 0 open, 1 thin, 2 firm. No Phaser.

import type { Vec } from '../movement';
import { TILE } from './constants';
import { tileAt, type IsoGrid, type IsoTile } from './iso';

/** s that thin ice carries one who stands on it. It never mends, so it breaks sooner the next time. */
export const HOLDS = 0.9;

/** How the water of a tile is frozen: 0 not at all, 1 thin, 2 firm. `all`: the level's own water is frozen. */
export const iceOf = (t: IsoTile, all: boolean): 0 | 1 | 2 => (!t.water ? 0 : t.snow === undefined ? (all ? 2 : 0) : t.snow > 1 ? 2 : (t.snow as 0 | 1));

/** Freezes the water of a level that is about to be walked in. */
export function freezeOver(g: IsoGrid, all: boolean) {
  for (const t of g.tiles) if (t.water) { const ice = iceOf(t, all); if (ice) t.ice = ice; }
}

/** What happens to the ice of a tile: its first cracks, more of them, and that it breaks. */
export interface Crack { tx: number; ty: number; how: 1 | 2 | 'breaks' }

export class ThinIce {
  private readonly worn = new Map<number, number>();
  private readonly broken: Vec[] = [];
  constructor(private readonly grid: IsoGrid) {}

  /** Someone stands here for `dt` seconds. */
  bear({ x, y }: Vec, dt: number): Crack | undefined {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), t = tileAt(this.grid, tx, ty);
    if (t?.ice !== 1) return;
    const k = ty * this.grid.w + tx, was = this.worn.get(k) ?? 0, now = was + dt / HOLDS;
    this.worn.set(k, now);
    if (now >= 1) {
      delete t.ice, (t.snow = 0), this.worn.delete(k), this.broken.push({ x: tx, y: ty });
      return { tx, ty, how: 'breaks' };
    }
    if (!was) return { tx, ty, how: 1 };
    if (was < 0.5 && now >= 0.5) return { tx, ty, how: 2 };
  }

  /** Jonas' deep freeze: what broke within `r` px is ice again, and firm. Returns those tiles. */
  mend(p: Vec, r: number): Vec[] {
    const back = this.broken.filter(({ x, y }) => Math.hypot((x + 0.5) * TILE - p.x, (y + 0.5) * TILE - p.y) <= r + TILE / 2);
    for (const { x, y } of back) { const t = tileAt(this.grid, x, y)!; (t.ice = 2), (t.snow = 2), this.broken.splice(this.broken.findIndex((b) => b.x === x && b.y === y), 1); }
    return back;
  }
}
/** Whether someone would fall into the water here. */
export const openWater = (g: IsoGrid, { x, y }: Vec) => { const t = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE)); return !!t?.water && !t.ice; };
