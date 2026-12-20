// The isometric core (docs/isometric-blueprint.md). The game simulates a flat world, x and y on the ground in world
// px (TILE per tile, as before) and z its height, and only drawing goes through the projection. Pure maths, no Phaser.

import type { Vec } from '../movement';
import { TILE } from './constants';

/** Screen px one height level lifts a tile: half a person. */
export const STEP = 16;
/** A tile's diamond on screen: 2:1 pixel isometric. */
export const TILE_W = TILE * 2;
export const TILE_H = TILE;

/** World (x, y, z) → screen px, before the level's own offset. */
export function project(x: number, y: number, z = 0): Vec {
  return { x: x - y, y: (x + y) / 2 - z };
}

/** Screen px on the ground plane at height z → world (x, y). */
export function unproject(sx: number, sy: number, z = 0): Vec {
  const s = 2 * (sy + z);
  return { x: (s + sx) / 2, y: (s - sx) / 2 };
}

/**
 * A screen-relative move (keys, d-pad, stick) → a world direction: the input turned 45°. Up still moves straight up the
 * screen and right straight right, and the keyboard diagonals (up-right ...) run exactly along tile edges, so lining up
 * with walls, stairs and bridges is easy. A pure turn keeps the length: a half push stays half.
 */
export function screenToWorldDir(move: Vec): Vec {
  const k = Math.SQRT1_2;
  return { x: (move.x + move.y) * k + 0, y: (move.y - move.x) * k + 0 };
}

/** A world velocity → how it looks on screen, to pick the sprite's facing. */
export const worldToScreenDir = (v: Vec): Vec => ({ x: v.x - v.y, y: (v.x + v.y) / 2 });

/**
 * Draw order for anything standing (blocks, stairs, trees, characters, shots): further-back tile rows first; in one
 * tile, lower things first; then the exact spot. Every static piece has a one-tile footprint, so one number is enough.
 * `x`, `y`: the foot in world px; `z`: the bottom of the piece (a character's feet, a block's base).
 */
export function sortKey(x: number, y: number, z: number): number {
  const row = Math.floor(x / TILE) + Math.floor(y / TILE);
  const inTile = ((x % TILE) + (y % TILE)) / (2 * TILE); // 0..1
  return row * 1000 + z + inTile * 0.9;
}

/** Where a ramp or stairs rises toward. North is -y, west is -x: both climb up the screen, so their steps show. */
export type Rise = 'N' | 'S' | 'W' | 'E';

export interface IsoTile {
  h: number; // height level of its top; a ramp's lower end
  ground: string; // what it looks like: 'grass', 'sand', 'path', 'water', 'rock' ...
  ramp?: Rise; // a ramp or stairs from h up to h + 1
  water?: boolean; // can't be walked into
}

export interface IsoGrid {
  w: number;
  h: number;
  tiles: IsoTile[]; // row by row
}

export const tileAt = (g: IsoGrid, tx: number, ty: number): IsoTile | undefined =>
  tx < 0 || ty < 0 || tx >= g.w || ty >= g.h ? undefined : g.tiles[ty * g.w + tx];

const SIDES: Record<Rise, Vec> = { N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 }, E: { x: 1, y: 0 } };
const OPPOSITE: Record<Rise, Rise> = { N: 'S', S: 'N', W: 'E', E: 'W' };

/** The height (in levels) of a tile's edge on one side, or undefined where it can't be crossed (a ramp's sides). */
export function edgeHeight(t: IsoTile, side: Rise): number | undefined {
  if (t.water) return undefined;
  if (!t.ramp) return t.h;
  if (side === t.ramp) return t.h + 1;
  if (side === OPPOSITE[t.ramp]) return t.h;
  return undefined;
}

/** Can a character walk from one tile straight into the next one? Only where the shared edge is at the same height. */
export function passable(g: IsoGrid, ax: number, ay: number, bx: number, by: number): boolean {
  const a = tileAt(g, ax, ay), b = tileAt(g, bx, by);
  if (!a || !b) return false;
  const side = (Object.keys(SIDES) as Rise[]).find((s) => SIDES[s].x === bx - ax && SIDES[s].y === by - ay);
  if (!side) return false;
  const ha = edgeHeight(a, side), hb = edgeHeight(b, OPPOSITE[side]);
  return ha !== undefined && ha === hb;
}

/** Height of the walkable surface at a world point, in world px (z). Ramps climb smoothly. */
export function surfaceZ(g: IsoGrid, x: number, y: number): number {
  const t = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE));
  if (!t) return 0;
  if (!t.ramp) return t.h * STEP;
  const fx = (x % TILE) / TILE, fy = (y % TILE) / TILE;
  const up = t.ramp === 'N' ? 1 - fy : t.ramp === 'S' ? fy : t.ramp === 'W' ? 1 - fx : fx;
  return (t.h + up) * STEP;
}

/** Can a body standing in tile (cx, cy) reach tile (tx, ty)? Diagonals need both ways round open, so no corner cutting. */
function reachable(g: IsoGrid, cx: number, cy: number, tx: number, ty: number): boolean {
  if (cx === tx && cy === ty) return true;
  const dx = tx - cx, dy = ty - cy;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
  if (!dx || !dy) return passable(g, cx, cy, tx, ty);
  return passable(g, cx, cy, tx, cy) && passable(g, tx, cy, tx, ty) && passable(g, cx, cy, cx, ty) && passable(g, cx, ty, tx, ty);
}

/** Is a square body of half-size `r` at (x, y) allowed, coming from the tile it was centred in? */
function fits(g: IsoGrid, cx: number, cy: number, x: number, y: number, r: number): boolean {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r - 0.001) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r - 0.001) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (!reachable(g, cx, cy, tx, ty)) return false;
  return true;
}

/**
 * Moves a body (a square footprint of half-size `r`, in world px) by (dx, dy) against the walk grid: one axis at a time,
 * so it slides along cliffs and water instead of stopping dead. Returns the new position.
 */
export function moveOnGrid(g: IsoGrid, pos: Vec, dx: number, dy: number, r: number): Vec {
  let { x, y } = pos;
  const cx = () => Math.floor(x / TILE), cy = () => Math.floor(y / TILE);
  if (dx && fits(g, cx(), cy(), x + dx, y, r)) x += dx;
  if (dy && fits(g, cx(), cy(), x, y + dy, r)) y += dy;
  return { x, y };
}
