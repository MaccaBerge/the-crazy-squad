// The land of a Painterly Twilight level as a list of flat pictures: ground, water, cliffs, stairs, falls and bridges, and
// where each goes. The game (painterlyView.ts) and the level editor (editor/painterlyPicture.ts) draw this same list with the
// same shader (stage.ts). Each picture also knows how high the ground it shows is, so shadows bend over cliffs. No Phaser.

import { TILE } from '../constants';
import { between, leansAt, remembering, topsAt, type Tops } from '../soft';
import { climbed, passable, project, slopes, sortKey, STEP, isHole, tileAt, type IsoGrid, type IsoTile, type Rise } from '../iso';
import { bridgeRunsNorth, fallsAt, findFalls, type Fall } from '../tileLook';
import { groundCut, PASS, variation } from './pack';
import { ledgeMark, MARK, topNear } from './ledges';
import { cornersAt } from './soil';
import { bendAt, stripAt } from './cliffs';
import { cliffOf, groundId, layersAt, lipAt, stairsAt, tileset, wallAt } from './tilesets';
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
  /** Near an edge that faces away from the viewer (ledges.ts), or which way a slope climbs (SLOPING). The shader reads it as part of `kind`. */
  ledge?: number;
  /** The height of the ground at a px of the picture: `z + zx * px + zy * py`, kept between `lo` and `hi`. */
  z: number;
  zx: number;
  zy: number;
  lo: number;
  hi: number;
  /** Px that each corner of the picture goes up or down with a slope: top left, top right, bottom left, bottom right. */
  bend?: Corners;
  /** Soft land instead: px that its north, east, south and west corner lie above `z`, and how bright it is at each (`litBy`). */
  tops?: Tops;
  lit?: Tops;
  /** Only this much of the picture shows, as rows of it at the same corners: a cliff beside a slope. */
  cut?: Corners;
  /** Ground out of a tileset: the corners of the tile it lies on (tilesets.ts). Its picture is no diamond, so the slab is one. */
  mask?: number;
  steps?: number; // it moves: so many pictures, side by side in the sheet
  phase?: number;
  depth: number; // sortKey, or FLAT
  tile: number; // which tile it belongs to; a cracked wall or a false cliff on it has that number plus the tiles of the grid
}

/** What of `twilight-pass` was built, as its `phase`: snow lies on it as on wood and steps, not as on ground (builtSnow in glsl.ts). */
export const BUILT = { deck: -1, stairs: -2, rail: -3 } as const;

export type Corners = readonly [number, number, number, number];
/** Which way a slope climbs, as its `ledge`: the shader gives each its own light. */
export const SLOPING: Record<Rise, number> = { N: MARK, W: 2 * MARK, S: 3 * MARK, E: 4 * MARK };
/** The first and the last row of the screen that a slab can reach. */
export const spanOf = ({ y, h, bend, tops }: Slab): [number, number] => (tops ? [y + Math.min(-tops[0], h / 2 - tops[1], h / 2 - tops[3], h - tops[2]), y + Math.max(-tops[0], h / 2 - tops[1], h / 2 - tops[3], h - tops[2])] : bend ? [y + Math.min(bend[0], bend[1]), y + h + Math.max(bend[2], bend[3])] : [y, y + h]);

/** What `kind` of soft land gets more for how bright it is: more than any of SLOPING, and less than a half. */
export const LIT = 0.3;
/** How bright ground is that climbs so many steps a tile east and south: brightest where it faces the viewer's left, and dark on both of the other sides, so that a mountain has a shape from far away. */
export const litBy = ([e, s]: readonly [number, number]) => Math.max(0.48, Math.min(1.36, 1 - (s < 0 ? 0.17 : 0.32) * s - 0.26 * Math.abs(e)));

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

/** The same for soft land: what lies behind it leads down to it or on from it, with no cliff that it would have to stand before. */
const climbsOn = (g: IsoGrid, x: number, y: number) => passable(g, x, y, x - 1, y) && passable(g, x, y, x, y - 1) && (tileAt(g, x - 1, y - 1)?.h ?? -9) >= tileAt(g, x, y)!.h - 1;

const NO_BLOCKS: ReadonlyMap<number, number> = new Map();
const mid = (n: number) => (n + 0.5) * TILE;
const S = PASS.size;
/** Where the corners of a tile's picture are on the tile, which lies aslant in it. */
const OUTER = [[-0.5, 0.5], [0.5, -0.5], [0.5, 1.5], [1.5, 0.5]];
/** Both ends of the edge that a side of the land comes down from, and of the same edge on the tile below it: from the left. */
const SOUTH = [0, 1, 1, 1, 0, 0, 1, 0], EAST = [1, 1, 1, 0, 0, 1, 0, 0];
const highAt = (t: IsoTile | undefined, tops: Tops | undefined, fx: number, fy: number) => (!t ? 0 : tops ? between(tops, fx, fy) : slopes(t) ? t.h + climbed(t, fx, fy) : t.h);
const kept = (n: number) => Math.max(0, Math.min(1, n));

/** `blocks`: how high a cracked wall or a false cliff on a tile reaches, in levels. It is a piece of cliff like any other. `box`: only these tiles. */
export const landOf = (g: IsoGrid, falls: readonly Fall[] = findFalls(g), blocks: ReadonlyMap<number, number> = NO_BLOCKS, box = { x0: 0, y0: 0, x1: g.w, y1: g.h }): Slab[] => remembering(g, () => laid(g, falls, blocks, box));
function laid(g: IsoGrid, falls: readonly Fall[], blocks: ReadonlyMap<number, number>, { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }): Slab[] {
  const out: Slab[] = [], spill = new Map<number, Fall[]>(), top = topNear(g, blocks, { x0, y0, x1, y1 });
  for (const f of falls) { const k = f.y * g.w + f.x, on = spill.get(k); if (on) on.push(f); else spill.set(k, [f]); }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (isHole(tileAt(g, x, y))) continue;
    const t = tileAt(g, x, y)!, tile = y * g.w + x, high = t.h * STEP, cx = mid(x), cy = mid(y), p = project(x * TILE, y * TILE, high);
    const level = (z: number) => ({ z, zx: 0, zy: 0, lo: z, hi: z });
    const slope = slopes(t), { wall, pieces, bent } = cliffOf(t.wall), tops = t.soft ? topsAt(g, x, y) : undefined, most = tops ? Math.ceil(Math.max(...tops)) : t.h + (slope ? 1 : 0);
    const pass = (frame: number, at: { x: number; y: number }, rest: Pick<Slab, 'z' | 'zx' | 'zy' | 'lo' | 'hi' | 'depth'> & Partial<Slab>) =>
      out.push({ sheet: 'twilight-pass', sx: frame * S, sy: 0, w: S, h: S, x: at.x - TILE, y: at.y, kind: 1, tile, ...rest });
    // One piece of a cliff can stand for a whole side of the tile.
    const [left, right] = pieces && t.h && !t.ramp && !tops ? [stripAt(g, pieces, x, y, false), stripAt(g, pieces, x, y, true)] : [];
    // The faces below it, from the bottom up. A cliff's picture has its south side on the left and its east side on the right.
    const raised = (k: number) => sortKey(cx, cy, k * STEP);
    /** What hangs over the edge from the ground on top, when all of that edge has it. */
    const lip = (a: number, b: number) => { const n = g.soil![a], set = n === g.soil![b] ? tileset(groundId(n), 'ground') : undefined; return set?.lip ? set : undefined; };
    const ends: Tops[] = [];
    /** Both ends of the edge that a side comes down from, and of the same edge on the tile below it. */
    const edge = (east: boolean): Tops => (ends[+east] ??= (() => {
      const e = east ? EAST : SOUTH, i = east ? x + 1 : x, j = east ? y : y + 1, n = tileAt(g, i, j), low = n?.soft ? topsAt(g, i, j) : undefined;
      return [highAt(t, tops, e[0], e[1]), highAt(t, tops, e[2], e[3]), highAt(n, low, e[4], e[5]), highAt(n, low, e[6], e[7])] as const;
    })());
    const faces = (k: number, on = tile) => {
      const at = project(x * TILE, y * TILE, (k + 1) * STEP), top = (k + 1) * STEP, up = blocks.get(tile) ?? 0;
      for (const east of [false, true]) {
        if (on === tile && (east ? right : left)) continue;
        const i = east ? x + 1 : x, j = east ? y : y + 1, [A, B, C, D] = edge(east);
        if (Math.min(C, D) > k + 0.99 || (on !== tile && i < g.w && j < g.h && (blocks.get(j * g.w + i) ?? 0) > k)) continue;
        const side = { tile: on, w: S / 2, z: top + (east ? 15.25 : 7.75), zx: east ? -0.5 : 0.5, zy: -1, lo: top - STEP, hi: top, depth: raised(k) }, to = east ? { x: at.x + S / 2, y: at.y } : at;
        const high = on === tile ? most : up, c = wall && wallAt(wall, east ? -y : x, high - 1 - k, k - Math.min(k, Math.floor(Math.min(C, D)))), sx = (c ? c.sx : PASS.face * S) + (east ? S / 2 : 0), sy = c ? { sy: c.sy } : {};
        let cut: Corners | undefined;
        if ((on === tile && Math.min(A, B) < k + 1) || Math.max(C, D) > k) { // the land beside it or on top of it slopes, so there is less of the side to see
          // An edge that goes through more than this row bends where it comes in and where it goes out, so there it is parted.
          const parts = [0, S / 2];
          if (tops || Math.abs(C - D) > 1) for (const [a, b] of [[A, B], [C, D]]) for (const n of [k, k + 1]) if ((a - n) * (b - n) < 0) parts.push(Math.round(((a - n) / (a - b)) * (S / 2)));
          parts.sort((a, b) => a - b);
          const l = east ? S / 2 : S / 4, r = east ? S / 4 : S / 2;
          for (let n = 0; n + 1 < parts.length; n++) {
            const u = parts[n], v = parts[n + 1], at = (a: number, b: number, n: number) => kept(a + ((b - a) * n) / (S / 2) - k), [a, b] = on === tile ? [at(A, B, u), at(A, B, v)] : [1, 1], c = Math.min(a, at(C, D, u)), d = Math.min(b, at(C, D, v)), down = (n: number) => l + ((r - l) * n) / (S / 2);
            if (u === v || (a < c + 0.07 && b < d + 0.07)) continue;
            cut = [down(u) + STEP * (1 - a) - 0.7, down(v) + STEP * (1 - b) - 0.7, down(u) + STEP * (1 - c) + 0.7, down(v) + STEP * (1 - d) + 0.7];
            pass(PASS.face, { x: to.x + u, y: to.y }, { ...side, z: side.z + side.zx * u, w: v - u, sx: sx + u, ...sy, cut });
          }
          if (!cut) continue;
        } else pass(PASS.face, to, { ...side, sx, ...sy });
        const hangs = !t.ramp && !tops && !(cut && Math.abs(C - D) > 1) && k === high - 1 && g.soil ? lip((y + 1) * (g.w + 1) + x + (east ? 1 : 0), (east ? y : y + 1) * (g.w + 1) + x + 1) : undefined;
        if (hangs) { const c = lipAt(hangs, east ? -y : x); pass(PASS.face, to, { ...side, sx: c.sx + (east ? S / 2 : 0), sy: c.sy, ...(cut ? { cut } : {}) }); }
      }
    };
    /** The ground of the tile: a finished picture for the first grounds, and over it what tilesets lay there. */
    const lay = (rest: Omit<Slab, 'sheet' | 'sx' | 'sy' | 'w' | 'h' | 'x'>) => {
      const { base, over } = layersAt(cornersAt(g, x, y), x, y), c = groundCut(base[0], base[1], base[2], base[3], variation(x, y));
      if (over[0]?.mask !== 15 || rest.kind === 2) out.push({ sheet: c.sheet, sx: c.x, sy: c.y, w: S, h: S / 2, x: p.x - TILE, ...rest });
      for (const o of over) out.push({ sheet: 'twilight-pass', ...o, w: S, h: S / 2, x: p.x - TILE, ...rest });
    };
    if (tops) {
      const [a, b, c, d] = tops, least = Math.min(...tops), up = tops.map((n) => STEP * (n - t.h)) as unknown as Tops;
      // Land that climbs so steeply towards the viewer that one looks at its back is not seen.
      const back = climbsOn(g, x, y) ? 1000 : 0;
      if (c - a < 1) lay({ y: p.y, kind: 1, tile, z: high, zx: 0, zy: 0, lo: STEP * least, hi: STEP * Math.max(a, b, c, d), depth: sortKey(x * TILE, y * TILE, least * STEP - 1) - back, tops: up, lit: leansAt(g, x, y).map(litBy) as unknown as Tops });
      // On most of a hillside there is no side to see.
      const from = Math.min(...[false, true].map((east) => { const [A, B, C, D] = edge(east); return A > C + 0.07 || B > D + 0.07 ? Math.floor(Math.min(C, D)) : Infinity; }));
      for (let k = from; k < most; k++) faces(k);
      continue;
    }
    for (let k = 0; k < t.h - (t.ramp ? 0 : 1); k++) faces(k);
    if (slope) {
      // The ground that lies there, bent. Px of its picture go straight on with the height, so its corners say all.
      const up = OUTER.map(([fx, fy]) => STEP * climbed(t, fx, fy)), zx = (up[1] - up[0]) / S, zy = (up[2] - up[0]) / (S / 2), flat = t.slope === 'low' ? 0 : t.slope === 'high' ? STEP / 2 : 0;
      lay({ y: p.y, kind: 1, tile, z: high + up[0], zx, zy, lo: high + flat, hi: high + (t.slope === 'low' ? STEP / 2 : STEP), depth: raised(t.h), ledge: SLOPING[t.ramp], bend: [-up[0], -up[1], -up[2], -up[3]] });
      faces(t.h);
      continue;
    }
    if (t.ramp) {
      const set = t.steps === undefined ? undefined : tileset(t.steps, 'stairs');
      const north = t.ramp === 'N';
      pass(PASS.stairs, { x: p.x, y: p.y - STEP }, { ...(set ? stairsAt(set, variation(x, y)) : {}), flip: north, z: high + (north ? -3.5 : 12), zx: north ? 0.25 : -0.25, zy: -0.5, lo: high, hi: high + STEP, phase: BUILT.stairs, depth: raised(t.h) });
      continue;
    }
    const depth = t.h ? raised(t.h - 1) - 1000 * rowsBack(g, x, y) : FLAT, flat = { ...level(high), depth, ledge: ledgeMark(g, blocks, x, y, t.h, top) };
    const ground = (kind: Kind = 1) => lay({ y: p.y, kind, tile, ...flat });
    if (t.water || t.ground === 'bridge') {
      if (waterWay() !== 'codex') ground(2); // the shader lays the water on it
      else {
        const { sx, sy, shore, plain } = waterAt(g, x, y);
        if (shore) ground();
        out.push({ sheet: 'water', sx, sy, w: S, h: S / 2, x: p.x - TILE, y: p.y, flip: plain && !shore && variation(x, y) > 3, kind: 2, tile, ...flat });
      }
    } else ground();
    if (t.h) faces(t.h - 1);
    for (const s of [left, right]) if (s) {
      const east = s === right, at = project((x + +east) * TILE, (y + 1) * TILE, high), depth = raised(t.h - 1), foot = high - (s.high - 2 * STEP), zx = east ? -0.5 : 0.5;
      const rock: Slab = { sheet: 'twilight-pass', sx: s.sx, sy: s.sy, w: S / 2, h: s.high, x: at.x, y: at.y - s.rim, kind: 1, tile, z: high + s.rim - (east ? 0.75 : 0.25), zx, zy: -1, lo: foot, hi: high, depth };
      const bend = bent ? bendAt(g, pieces!, x, y, east) : undefined;
      if (!bend) { out.push(rock); continue; }
      // A cliff that bends, in parts that each go straight. First the land that comes into view behind it: more of the land above
      // where the rim goes down, and more of the land below where the foot goes up. The rock covers the rest of those tiles.
      const parts: [number, number, number, number][] = [];
      for (const [from, a, b] of [[0, bend[0], bend[1]], [S / 4, bend[1], bend[2]]]) {
        const turn = a * b < 0 ? Math.min(7, Math.max(1, Math.round((S / 4) * (a / (a - b))))) : 0;
        if (turn) parts.push([from, from + turn, a, 0], [from + turn, from + S / 4, 0, b]); else parts.push([from, from + S / 4, a, b]);
      }
      for (const [from, to, a, b] of parts) if (a || b) {
        const down = a + b > 0, soil = g.soil![(y + 1 - (east && from >= S / 4 ? 1 : 0)) * (g.w + 1) + x + (east || from >= S / 4 ? 1 : 0)];
        const near = down ? (east ? [x + 1, y] : [x, y + 1]) : [x, y], more = down ? [x + 1, y + 1] : east ? [x, y - 1] : [x - 1, y];
        for (const [i, j] of [near, more]) {
          const p = project(i * TILE, j * TILE, down ? high : foot), px = at.x + from - (p.x - TILE), { base, over } = layersAt([soil, soil, soil, soil], i, j), c = over[0] ? undefined : groundCut(base[0], base[1], base[2], base[3], variation(i, j));
          const half = (n: number) => Math.min(n, S - n) / 2; // from the middle of the diamond to its edge
          const cut: Corners = [S / 4 - half(px), S / 4 - half(px + to - from), S / 4 + half(px), S / 4 + half(px + to - from)];
          out.push({ sheet: c ? c.sheet : 'twilight-pass', sx: (c ? c.x : over[0].sx) + px, sy: c ? c.y : over[0].sy, w: to - from, h: S / 2, x: at.x + from, y: p.y, kind: 1, tile, ...level(down ? high : foot), cut, depth });
        }
      }
      for (const [from, to, a, b] of parts) out.push({ ...rock, sx: rock.sx + from, w: to - from, x: rock.x + from, z: rock.z + zx * from, ...(a || b ? { bend: [a, b, a, b] as Corners } : {}) });
    }
    const up = blocks.get(tile) ?? 0;
    if (up > t.h) {
      const on = tile + g.w * g.h, at = project(x * TILE, y * TILE, up * STEP);
      for (let k = t.h; k < up; k++) {
        if (k === up - 1) lay({ y: at.y, kind: 1, tile: on, ...level(up * STEP), depth: raised(k), ledge: ledgeMark(g, blocks, x, y, up) });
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
      pass(PASS.deck, at, { ...flat, flip: north, phase: BUILT.deck });
      if (tileAt(g, north ? x - 1 : x, north ? y : y - 1)?.ground !== 'bridge') pass(PASS.farRail, at, { ...flat, flip: north, phase: BUILT.rail });
      // The rail in front stands before whoever crosses, so it is sorted with them and lit like them.
      if (tileAt(g, north ? x + 1 : x, north ? y : y + 1)?.ground !== 'bridge')
        pass(PASS.nearRail, at, { ...level(high), flip: north, kind: 0, depth: north ? sortKey((x + 1) * TILE, cy, high + 0.1) : sortKey(cx, (y + 1) * TILE, high + 0.1) });
    }
  }
  return out;
}

/** Where a slab's picture is at a step of the falls. */
export const stepOf = (s: Slab, tick: number) => s.sx + (s.steps ? ((tick + s.phase!) % s.steps) * S : 0);
