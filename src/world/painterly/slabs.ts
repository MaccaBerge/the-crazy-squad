// The land of a Painterly Twilight level as a list of flat pictures: ground, water, cliffs, stairs, falls and bridges, and
// where each goes. The game (painterlyView.ts) and the level editor (editor/painterlyPicture.ts) draw this same list with the
// same shader (stage.ts). Each picture also knows how high the ground it shows is, so shadows bend over cliffs. No Phaser.

import { TILE } from '../constants';
import { project, sortKey, STEP, isHole, tileAt, type IsoGrid } from '../iso';
import { bridgeRunsNorth, fallsAt, findFalls, type Fall } from '../tileLook';
import { PASS, variation } from './pack';
import { ledgeMark } from './ledges';
import { groundAt } from './soil';
import { waterAt, waterWay } from './river';

export type LandSheet = 'terrain-0' | 'terrain-1' | 'twilight-pass' | 'water';
/** 0 a picture that stands and is lit as everything that stands, 1 ground, 2 water (a tile of Codex's, or the ground under our own), 3 a waterfall. */
export type Kind = 0 | 1 | 2 | 3;

export interface Slab {
  sheet: LandSheet;
  sx: number;
  sy: number;
  w: number;
  h: number;
  x: number; // projected px of its top left corner
  y: number;
  flip?: boolean;
  kind: Kind;
  /** Near an edge that faces away from the viewer (ledges.ts). The shader reads it as part of `kind`. */
  ledge?: number;
  /** The height of the ground at a px of the picture: `z + zx * px + zy * py`, kept between `lo` and `hi`. */
  z: number;
  zx: number;
  zy: number;
  lo: number;
  hi: number;
  steps?: number; // it moves: so many pictures, side by side in the sheet
  phase?: number;
  depth: number; // sortKey, or FLAT
  tile: number; // which tile it belongs to; a cracked wall or a false cliff on it has that number plus the tiles of the grid
}

/** Ground at height 0 lies under everything, in the order of the list. */
export const FLAT = -Infinity;
/** ms a step of the falls stays. */
export const WATER_MS = 105;

/**
 * How many rows further back a tile's top may be drawn. Nothing lower stands behind it that it would have to hide, and
 * so it doesn't cut off the foot of a bush that spreads over it from the tile behind.
 */
function rowsBack(g: IsoGrid, x: number, y: number): number {
  const h = tileAt(g, x, y)!.h, high = (i: number, j: number) => { const t = tileAt(g, i, j); return !!t && t.h >= h && !t.ramp; };
  if (!high(x - 1, y) || !high(x, y - 1) || !high(x - 1, y - 1)) return 0;
  return high(x - 2, y) && high(x, y - 2) && high(x - 2, y - 1) && high(x - 1, y - 2) && high(x - 2, y - 2) ? 2 : 1;
}

const NO_BLOCKS: ReadonlyMap<number, number> = new Map();
const mid = (n: number) => (n + 0.5) * TILE;
const S = PASS.size;

/** `blocks`: how high a cracked wall or a false cliff on a tile reaches, in levels. It is a piece of cliff like any other. `box`: only these tiles. */
export function landOf(g: IsoGrid, falls: readonly Fall[] = findFalls(g), blocks: ReadonlyMap<number, number> = NO_BLOCKS, { x0, y0, x1, y1 } = { x0: 0, y0: 0, x1: g.w, y1: g.h }): Slab[] {
  const out: Slab[] = [], spill = new Map<number, Fall[]>();
  for (const f of falls) { const k = f.y * g.w + f.x, on = spill.get(k); if (on) on.push(f); else spill.set(k, [f]); }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (isHole(tileAt(g, x, y))) continue;
    const t = tileAt(g, x, y)!, tile = y * g.w + x, high = t.h * STEP, cx = mid(x), cy = mid(y), p = project(x * TILE, y * TILE, high);
    const level = (z: number) => ({ z, zx: 0, zy: 0, lo: z, hi: z });
    const pass = (frame: number, at: { x: number; y: number }, rest: Pick<Slab, 'z' | 'zx' | 'zy' | 'lo' | 'hi' | 'depth'> & Partial<Slab>) =>
      out.push({ sheet: 'twilight-pass', sx: frame * S, sy: 0, w: S, h: S, x: at.x - TILE, y: at.y, kind: 1, tile, ...rest });
    // The faces below it, from the bottom up. A cliff's picture has its south side on the left and its east side on the right.
    const raised = (k: number) => sortKey(cx, cy, k * STEP);
    const faces = (k: number, on = tile) => {
      const at = project(x * TILE, y * TILE, (k + 1) * STEP), top = (k + 1) * STEP;
      const open = (i: number, j: number) => (tileAt(g, i, j)?.h ?? 0) <= k && !(on !== tile && i < g.w && j < g.h && (blocks.get(j * g.w + i) ?? 0) > k);
      if (open(x, y + 1)) pass(PASS.face, at, { tile: on, w: S / 2, z: top + 7.75, zx: 0.5, zy: -1, lo: top - STEP, hi: top, depth: raised(k) });
      if (open(x + 1, y)) pass(PASS.face, { x: at.x + S / 2, y: at.y }, { tile: on, sx: PASS.face * S + S / 2, w: S / 2, z: top + 15.25, zx: -0.5, zy: -1, lo: top - STEP, hi: top, depth: raised(k) });
    };
    for (let k = 0; k < t.h - (t.ramp ? 0 : 1); k++) faces(k);
    if (t.ramp) {
      const north = t.ramp === 'N';
      pass(PASS.stairs, { x: p.x, y: p.y - STEP }, { flip: north, z: high + (north ? -3.5 : 12), zx: north ? 0.25 : -0.25, zy: -0.5, lo: high, hi: high + STEP, depth: raised(t.h) });
      continue;
    }
    const depth = t.h ? raised(t.h - 1) - 1000 * rowsBack(g, x, y) : FLAT, flat = { ...level(high), depth, ledge: ledgeMark(g, blocks, x, y, t.h) };
    const ground = (kind: Kind = 1) => { const c = groundAt(g, x, y); out.push({ sheet: c.sheet, sx: c.x, sy: c.y, w: S, h: S / 2, x: p.x - TILE, y: p.y, kind, tile, ...flat }); };
    if (t.water || t.ground === 'bridge') {
      if (waterWay() !== 'codex') ground(2); // the shader lays the water on it
      else {
        const { sx, sy, shore, plain } = waterAt(g, x, y);
        if (shore) ground();
        out.push({ sheet: 'water', sx, sy, w: S, h: S / 2, x: p.x - TILE, y: p.y, flip: plain && !shore && variation(x, y) > 3, kind: 2, tile, ...flat });
      }
    } else ground();
    if (t.h) faces(t.h - 1);
    const up = blocks.get(tile) ?? 0;
    if (up > t.h) {
      const c = groundAt(g, x, y), on = tile + g.w * g.h, at = project(x * TILE, y * TILE, up * STEP);
      for (let k = t.h; k < up; k++) {
        if (k === up - 1) out.push({ sheet: c.sheet, sx: c.x, sy: c.y, w: S, h: S / 2, x: at.x - TILE, y: at.y, kind: 1, tile: on, ...level(up * STEP), depth: raised(k), ledge: ledgeMark(g, blocks, x, y, up) });
        faces(k, on);
      }
    }
    for (const f of spill.get(tile) ?? []) {
      const k = f.k ?? 0, top = (k + 1) * STEP;
      // Pure water has no steps. The shader draws it, and `phase` tells it where in the fall this is: 1 on an east side, 2 and 4 nothing falls beside it, 8 the foot, and 16 for each step above it.
      const pure = waterWay() === 'pure', beside = (n: number) => fallsAt(g, x + (f.east ? 0 : n), y + (f.east ? n : 0), k, !!f.east);
      const phase = pure ? +!!f.east + (beside(-1) ? 0 : 2) + (beside(1) ? 0 : 4) + (fallsAt(g, x, y, k - 1, !!f.east) ? 0 : 8) + 16 * (t.h - 1 - k) : 0;
      const at = project(x * TILE, y * TILE, top), rest = { flip: !!f.east, kind: 3 as Kind, phase, zx: f.east ? -0.5 : 0.5, zy: -1, lo: top - STEP, hi: top, depth: raised(k) };
      if (pure) pass(PASS.fall, { x: at.x + (f.east ? S / 2 : 0), y: at.y }, { ...rest, w: S / 2, z: top + (f.east ? 15.25 : 7.75) });
      else pass(PASS.fall, at, { ...rest, steps: PASS.falls, z: top + (f.east ? 23.25 : 7.75) });
    }
    if (t.ground === 'bridge') {
      const north = bridgeRunsNorth(g, x, y), at = { x: p.x, y: p.y - STEP };
      pass(PASS.deck, at, { ...flat, flip: north });
      if (tileAt(g, north ? x - 1 : x, north ? y : y - 1)?.ground !== 'bridge') pass(PASS.farRail, at, { ...flat, flip: north });
      // The rail in front stands before whoever crosses, so it is sorted with them and lit like them.
      if (tileAt(g, north ? x + 1 : x, north ? y : y + 1)?.ground !== 'bridge')
        pass(PASS.nearRail, at, { ...level(high), flip: north, kind: 0, depth: north ? sortKey((x + 1) * TILE, cy, high + 0.1) : sortKey(cx, (y + 1) * TILE, high + 0.1) });
    }
  }
  return out;
}

/** Where a slab's picture is at a step of the falls. */
export const stepOf = (s: Slab, tick: number) => s.sx + (s.steps ? ((tick + s.phase!) % s.steps) * S : 0);
