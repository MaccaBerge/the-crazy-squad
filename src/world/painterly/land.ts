// The land of a Painterly Twilight level in squares of 32 × 32 tiles, each worked out when it comes near the view. So a
// gigantic level costs a frame no more than a small one. stage.ts draws them. No Phaser.

import { TILE } from '../constants';
import { topsAt } from '../soft';
import { isHole, MAX_HEIGHT, shapeOf, STEP, type IsoGrid, type IsoTile } from '../iso';
import { bridgeRunsNorth, findFalls } from '../tileLook';
import { basinsOf, inPuddle, type Basins } from './puddles';
import { landHigh, slopeHigh } from './ledges';
import { landOf, type Slab } from './slabs';
import { waterWay } from './river';
import { shoresOf } from './shores';
import { setNumber } from './tilesets';
import type { Vec } from '../../movement';

/** Tiles along a side of a square. */
export const SQUARE = 32;
export interface Box { x0: number; y0: number; x1: number; y1: number } // tiles, without the last
interface Rect { left: number; top: number; right: number; bottom: number }

/** Where a square can be on screen, with the highest land there can be on it. */
export function rectOf(sx: number, sy: number): Rect {
  const x0 = sx * SQUARE, y0 = sy * SQUARE, x1 = x0 + SQUARE, y1 = y0 + SQUARE;
  return { left: (x0 - y1) * TILE, right: (x1 - y0) * TILE, top: ((x0 + y0) * TILE) / 2 - (MAX_HEIGHT + 2) * STEP, bottom: ((x1 + y1) * TILE) / 2 + STEP };
}

/** The squares that touch this part of the screen, from the back. `more`: also those that begin less than so many px outside it. */
export function squaresIn(g: { w: number; h: number }, v: { x: number; y: number; w: number; h: number }, more = 0): { sx: number; sy: number }[] {
  const out: { sx: number; sy: number }[] = [], across = Math.ceil(g.w / SQUARE), down = Math.ceil(g.h / SQUARE), px = SQUARE * TILE;
  // x + y and x - y of the corners of the view say which rows of squares can be there at all.
  const lowest = (2 * (v.y - more)) / px - 1, highest = (2 * (v.y + v.h + more + (MAX_HEIGHT + 2) * STEP)) / px, left = (v.x - more) / px, right = (v.x + v.w + more) / px;
  for (let sy = Math.max(0, Math.floor((lowest - right) / 2) - 1); sy <= Math.min(down - 1, Math.ceil((highest - left) / 2) + 1); sy++)
    for (let sx = Math.max(0, Math.floor(left + sy) - 1); sx <= Math.min(across - 1, Math.ceil(right + sy) + 1); sx++) {
      const r = rectOf(sx, sy);
      if (r.left < v.x + v.w + more && r.right > v.x - more && r.top < v.y + v.h + more && r.bottom > v.y - more) out.push({ sx, sy });
    }
  return out;
}

/** Added to the number of a tile of water: what is said of it there is about ice. */
export const WET = 8;

export class Land {
  private readonly marks = new Map<number, number>();
  private readonly lows = new Map<number, { mark: number; basins: Basins }>();
  /** `blocks`: how high a cracked wall or a false cliff on a tile reaches, in levels. */
  constructor(readonly grid: IsoGrid, private readonly blocks: ReadonlyMap<number, number> = new Map()) {}

  /** Another number when anything the square is drawn from is another. */
  mark(sx: number, sy: number): number { return this.marks.get(sy * 65536 + sx) ?? 0; }
  /** Something changed on this tile. */
  changed(tx: number, ty: number) {
    for (let y = Math.floor(ty / SQUARE) - 1; y <= Math.floor(ty / SQUARE) + 1; y++) for (let x = Math.floor(tx / SQUARE) - 1; x <= Math.floor(tx / SQUARE) + 1; x++) this.marks.set(y * 65536 + x, this.mark(x, y) + 1);
  }

  box(sx: number, sy: number): Box { return { x0: sx * SQUARE, y0: sy * SQUARE, x1: Math.min(this.grid.w, (sx + 1) * SQUARE), y1: Math.min(this.grid.h, (sy + 1) * SQUARE) }; }
  slabs(sx: number, sy: number): Slab[] { const box = this.box(sx, sy); return landOf(this.grid, findFalls(this.grid, box), this.blocks, box); }
  /** The heights of these tiles for the shader: 0 where there is no land, and 16 more for each step from 16 up. What lies between is a slope. After each, the snow that was painted there: 0 for none, 1 for bare, and up to 4. */
  heights({ x0, y0, x1, y1 }: Box): Uint8Array {
    const out = new Uint8Array(2 * (x1 - x0) * (y1 - y0)), { tiles, w } = this.grid;
    // The whole of a gigantic level goes through here when it opens, so nothing is looked up twice.
    if (!this.blocks.size) { for (let y = y0, n = 0; y < y1; y++) for (let k = y * w + x0; k < y * w + x1; k++) (out[n++] = isHole(tiles[k]) ? 0 : 16 * (tiles[k].h + 1) + (tiles[k].slope || tiles[k].soft ? slopeHigh(tiles[k], topsAt(this.grid, k - y * w, y)) : 0)), (out[n++] = (tiles[k].snow ?? -1) + 1 + (tiles[k].water ? WET : 0)); return out; }
    for (let y = y0, n = 0; y < y1; y++) for (let x = x0; x < x1; x++) (out[n++] = 16 * (landHigh(this.grid, this.blocks, x, y) + 1) + slopeHigh(tiles[y * w + x], topsAt(this.grid, x, y))), (out[n++] = (tiles[y * w + x].snow ?? -1) + 1 + (tiles[y * w + x].water ? WET : 0));
    return out;
  }
  /** How low the ground lies there, for puddles. */
  low(sx: number, sy: number): Basins {
    const key = sy * 65536 + sx, mark = this.mark(sx, sy), had = this.lows.get(key);
    if (had?.mark === mark) return had.basins;
    if (this.lows.size > 256) this.lows.clear();
    const basins = basinsOf(this.grid, this.blocks, this.box(sx, sy));
    this.lows.set(key, { mark, basins });
    return basins;
  }
  /** How deep our own water is there. Undefined where there is none. */
  shores(sx: number, sy: number): Uint8Array | undefined { return waterWay() !== 'codex' ? shoresOf(this.grid, this.box(sx, sy)) : undefined; }
  /** Whether a spot of the level is in a puddle. */
  wet(pos: Vec, pool: number): boolean {
    const sx = Math.floor(pos.x / TILE / SQUARE), sy = Math.floor(pos.y / TILE / SQUARE);
    return pool > 0 && sx >= 0 && sy >= 0 && pos.x < this.grid.w * TILE && pos.y < this.grid.h * TILE && inPuddle(this.low(sx, sy), pos, pool);
  }
}

/** What a tile is drawn from, in one number, but for which way a bridge runs. */
export const tileNumber = (t: IsoTile) => t.h + (t.snow === undefined ? 0 : (t.snow + 1) * 524288) + (t.water ? 16 : 0) + (isHole(t) ? 32 : t.ground === 'bridge' ? 64 : 0) + 128 * shapeOf(t) + (t.wall || t.steps ? 4096 * (setNumber(t.wall) + 97 * setNumber(t.steps)) : 0);
/** The same for the ground on its corners. `c`: the first of them, `row`: corners in a row. */
export const soilNumber = (s: readonly number[], c: number, row: number) => s[c] + 97 * (s[c + 1] + 97 * (s[c + row] + 97 * s[c + row + 1]));

/** A tile's picture goes by the tiles round it too: how far a river runs, and the shade of a ledge (river.ts, ledges.ts). */
const BLOCK = 8, RING = 2; // tiles along a side of what gets a number, and how many of those round a square count: 16 tiles, and none needs more than MAX_HEIGHT + 2
/** The land of a level that is being changed: which squares are other than before shows in the level itself. */
export class LiveLand extends Land {
  private readonly across: number;
  private readonly own: Int32Array; // a number for each block, 0 until it is asked for
  private readonly whole = new Map<number, number>();
  private readonly bridges: Set<number>; // blocks with one: which way it runs goes by land far away
  /** `was`: the same land before all of it in `part` could change (both ends of the part are in it). */
  constructor(grid: IsoGrid, was?: LiveLand, part?: Box) {
    super(grid);
    this.across = Math.ceil(grid.w / BLOCK);
    const go = was && part && was.grid === grid && was.across === this.across && was.own.length === this.across * Math.ceil(grid.h / BLOCK) ? was : undefined;
    (this.own = go?.own.slice() ?? new Int32Array(this.across * Math.ceil(grid.h / BLOCK))), (this.bridges = new Set(go?.bridges));
    if (!go || !part) return;
    for (const k of this.bridges) this.own[k] = 0;
    for (let y = Math.max(0, Math.floor(part.y0 / BLOCK)); y * BLOCK <= Math.min(part.y1, grid.h - 1); y++) for (let x = Math.max(0, Math.floor(part.x0 / BLOCK)); x * BLOCK <= Math.min(part.x1, grid.w - 1); x++) this.own[y * this.across + x] = 0;
  }
  mark(sx: number, sy: number): number {
    const key = sy * 65536 + sx, had = this.whole.get(key), side = SQUARE / BLOCK;
    if (had !== undefined) return had;
    let n = waterWay() !== 'codex' ? 1 : 0;
    for (let y = sy * side - RING; y < (sy + 1) * side + RING; y++) for (let x = sx * side - RING; x < (sx + 1) * side + RING; x++) n = Math.imul(n ^ this.at(x, y), 16777619), (n ^= n >>> 15);
    this.whole.set(key, n);
    return n;
  }
  private at(bx: number, by: number): number {
    const { grid: g, own } = this, k = by * this.across + bx, s = g.soil;
    if (bx < 0 || by < 0 || bx >= this.across || by * BLOCK >= g.h) return 5381;
    if (own[k]) return own[k];
    let n = 5381;
    for (let y = by * BLOCK; y < Math.min(g.h, (by + 1) * BLOCK); y++) for (let x = bx * BLOCK; x < Math.min(g.w, (bx + 1) * BLOCK); x++) {
      const t = g.tiles[y * g.w + x], c = y * (g.w + 1) + x;
      if (t.ground === 'bridge') this.bridges.add(k);
      n = Math.imul(n ^ (tileNumber(t) + (t.ground === 'bridge' && bridgeRunsNorth(g, x, y) ? 32 : 0)), 16777619);
      if (s) n = Math.imul(n ^ soilNumber(s, c, g.w + 1), 16777619);
      n ^= n >>> 15;
    }
    return (own[k] = n || 1);
  }
}
