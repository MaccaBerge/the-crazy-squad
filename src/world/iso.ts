// The isometric core (docs/isometric-blueprint.md). The game simulates a flat world, x and y on the ground in world
// px (TILE per tile, as before) and z its height, and only drawing goes through the projection. Pure maths, no Phaser.

import type { Vec } from '../movement';
import { eachTile, feetGap, type Body } from './blocks';
import { TILE } from './constants';
import type { Limits } from './limits';
import type { SnowDepth } from './snow';
import { between, groundAt, topsAt, type Tops } from './soft';
import type { Piece } from './tileLook';
import type { Floor } from './twilight';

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

/** A slope climbs its whole step on one tile, or half of it on each of two: `low` is the first of them and `high` the second. Only the gentle kind can climb S and E, as a steep one that rises towards the viewer is seen from its edge. */
export type Slope = 'steep' | 'low' | 'high';

export interface IsoTile {
  tall?: boolean; // tall grass grows here, and bends for whoever walks through (tallGrass.ts)
  h: number; // height level of its top; a ramp's lower end
  ground: string; // what it looks like: 'grass', 'sand', 'path', 'water', 'rock' ... or HOLE
  ramp?: Rise; // stairs or a slope from h up to h + 1
  slope?: Slope; // it is a slope of the ground that lies there. Unset: stairs
  wall?: string; // Painterly Twilight: which tileset its sides are drawn with (painterly/tilesets.ts). Unset: the first cliff there was
  steps?: string; // and which its stairs are
  gate?: boolean; // closed gate blocks the whole tile
  built?: boolean; // a building off the grid stands on part of it, so nothing grows here
  off?: boolean; // nothing at all: outside the walls of a room (rooms.ts)
  lane?: boolean; // a secret way through: walking a little beside it slides you in, as at stairs
  veil?: boolean; // a hidden path (secrets.ts): walked through, not seen through
  floor?: Floor; // another kind of ground on its north corner (twilight.ts)
  path?: boolean; // dirt on its north corner, over any ground (tileLook.ts)
  piece?: Piece; // a look picked by hand in the level editor; unset: worked out from the neighbours
  water?: boolean; // can't be walked into
  snow?: SnowDepth | 0; // how deep snow lies on it (snow.ts). 0: it stays bare, however much snow the level has. On water: how it is frozen (ice.ts)
  ice?: 1 | 2; // while the level is played: this water is frozen and can be walked on. 1: thin (ice.ts)
  soft?: boolean; // Painterly Twilight: its corners go by the land round it, so it lies as a hillside does (soft.ts)
  keep?: boolean; // Painterly Twilight: the nature brush plants nothing here
}

export interface IsoGrid {
  w: number;
  h: number;
  tiles: IsoTile[]; // row by row
  soil?: number[]; // the ground of a Painterly Twilight level: a number of GROUNDS on every corner (painterly/materials.ts)
}

/** Ground that was taken away: nothing is drawn there and nobody walks there, but what flies passes over it. */
export const HOLE = 'hole';
export const isHole = (t: IsoTile | undefined): boolean => t?.ground === HOLE;

export const tileAt = (g: IsoGrid, tx: number, ty: number): IsoTile | undefined =>
  tx < 0 || ty < 0 || tx >= g.w || ty >= g.h ? undefined : g.tiles[ty * g.w + tx];

const SIDES: Record<Rise, Vec> = { N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 }, E: { x: 1, y: 0 } };
const OPPOSITE: Record<Rise, Rise> = { N: 'S', S: 'N', W: 'E', E: 'W' };

/** The height (in levels) of a tile's edge on one side, or undefined where it can't be crossed (a ramp's sides). */
export function edgeHeight(t: IsoTile, side: Rise): number | undefined {
  if ((t.water && !t.ice) || t.gate || isHole(t)) return undefined;
  if (!t.ramp) return t.h;
  if (side === t.ramp) return t.h + (t.slope === 'low' ? 0.5 : 1);
  if (side === OPPOSITE[t.ramp]) return t.h + (t.slope === 'high' ? 0.5 : 0);
  return undefined;
}
/** A slope of the ground, which bends the picture of what lies there. Stairs are a picture of their own. */
export const slopes = (t: IsoTile | undefined): t is IsoTile & { ramp: Rise; slope: Slope } => !!t?.slope && !!t.ramp;
const SHAPES = ['steep', 'low', 'high'];
/** The highest land there can be, in steps. The shader keeps the height of a spot in one byte (heights in painterly/land.ts), and a step is 16 of it. */
export const MAX_HEIGHT = 14;
const SOFT = 17;
/** A number for how a tile climbs, up to 17: 0 for level ground, 17 for soft. */
export const shapeOf = (t: IsoTile) => (t.soft ? SOFT : t.ramp ? 1 + 'NWSE'.indexOf(t.ramp) + 4 * (t.slope ? SHAPES.indexOf(t.slope) + 1 : 0) : 0);
export const shapeFrom = (n: number): Pick<IsoTile, 'ramp' | 'slope' | 'soft'> => (n === SOFT ? { soft: true } : n ? { ramp: 'NWSE'[(n - 1) & 3] as Rise, ...(n > 4 ? { slope: SHAPES[((n - 1) >> 2) - 1] as Slope } : {}) } : {});
/** The way back down. */
export const opposite = (r: Rise): Rise => OPPOSITE[r];
/** One tile that way. */
export const sideOf = (r: Rise): Vec => SIDES[r];
/** How high ground that slopes is above the tile's `h`, at a spot `fx`, `fy` of the tile, in steps. */
export function climbed(t: IsoTile, fx: number, fy: number): number {
  if (!t.ramp) return 0;
  const up = t.ramp === 'N' ? 1 - fy : t.ramp === 'S' ? fy : t.ramp === 'W' ? 1 - fx : fx;
  return t.slope === 'low' ? up / 2 : t.slope === 'high' ? (1 + up) / 2 : up;
}

/** Whether stairs or a slope end at land that is as high as they are there, or at more of the same. `way`: 1 at the top, -1 at the foot. */
export function leads(g: IsoGrid, x: number, y: number, way: 1 | -1): boolean {
  const t = tileAt(g, x, y)!, side = way > 0 ? t.ramp! : OPPOSITE[t.ramp!], n = tileAt(g, x + SIDES[side].x, y + SIDES[side].y);
  if (n?.soft && !n.water && !n.gate) { const e = edgeOf(g, x + SIDES[side].x, y + SIDES[side].y, OPPOSITE[side]), own = edgeHeight(t, side); return !!e && e[0] === own && e[1] === own; }
  const h = n && edgeHeight(n.gate ? { ...n, gate: false } : n, OPPOSITE[side]);
  return h !== undefined && h === edgeHeight(t, side);
}

/** How high both ends of a tile's edge lie, or undefined where it can't be crossed. From the end that is nearest to the north corner of the level. */
function edgeOf(g: IsoGrid, x: number, y: number, side: Rise): [number, number] | undefined {
  const t = tileAt(g, x, y)!, tops = t.soft && !t.water && !t.gate && !isHole(t) ? topsAt(g, x, y) : undefined;
  if (tops) return side === 'N' ? [tops[0], tops[1]] : side === 'S' ? [tops[3], tops[2]] : side === 'W' ? [tops[0], tops[3]] : [tops[1], tops[2]];
  const h = edgeHeight(t, side);
  return h === undefined ? undefined : [h, h];
}
/** Can a character walk from one tile straight into the next one? Only where the shared edge is at the same height: stairs side by side are one wide flight. */
export function passable(g: IsoGrid, ax: number, ay: number, bx: number, by: number): boolean {
  const a = tileAt(g, ax, ay), b = tileAt(g, bx, by);
  if (!a || !b) return false;
  const dx = bx - ax, dy = by - ay, side: Rise | undefined = dx === 1 && !dy ? 'E' : dx === -1 && !dy ? 'W' : dy === 1 && !dx ? 'S' : dy === -1 && !dx ? 'N' : undefined;
  if (!side) return false;
  if (a.ramp && a.ramp === b.ramp && a.h === b.h && a.slope === b.slope && side !== a.ramp && side !== OPPOSITE[a.ramp]) return !a.gate && !b.gate && !a.water && !b.water; // wide stairs: no wall down the middle
  if (a.soft || b.soft) { const m = edgeOf(g, ax, ay, side), n = edgeOf(g, bx, by, OPPOSITE[side]); return !!m && !!n && Math.abs(m[0] - n[0]) < 0.01 && Math.abs(m[1] - n[1]) < 0.01; }
  const ha = edgeHeight(a, side), hb = edgeHeight(b, OPPOSITE[side]);
  return ha !== undefined && ha === hb;
}

/** Height of the walkable surface at a world point, in world px (z). Ramps climb smoothly. */
export function surfaceZ(g: IsoGrid, x: number, y: number): number {
  const t = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE));
  if (!t) return 0;
  if (t.soft) return groundAt(g, Math.floor(x / TILE), Math.floor(y / TILE), (x % TILE) / TILE, (y % TILE) / TILE) * STEP;
  if (!t.ramp) return t.h * STEP;
  return (t.h + climbed(t, (x % TILE) / TILE, (y % TILE) / TILE)) * STEP;
}

/** Can a body standing in tile (cx, cy) reach tile (tx, ty)? Diagonals need both ways round open, so no corner cutting. */
export function reachable(g: IsoGrid, cx: number, cy: number, tx: number, ty: number): boolean {
  if (cx === tx && cy === ty) return true;
  const dx = tx - cx, dy = ty - cy;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
  if (!dx || !dy) return passable(g, cx, cy, tx, ty);
  return passable(g, cx, cy, tx, cy) && passable(g, tx, cy, tx, ty) && passable(g, cx, cy, cx, ty) && passable(g, cx, ty, tx, ty);
}

/**
 * How much of a step to take on stairs, 1 on flat ground. Stairs are longer on screen than the ground they cover (their
 * height is drawn too), so a full step there looks up to 80% faster. This keeps it as long on screen as the same step on
 * the ground. `want`: the step as steered; `got`: what the terrain leaves of it, as the sides of the stairs take some.
 */
export function stairPace(g: IsoGrid, p: Vec, want: Vec, got: Vec): number {
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE), { ramp, slope, soft } = tileAt(g, tx, ty) ?? {}, tops = soft && topsAt(g, tx, ty);
  if (!ramp && !tops) return 1;
  const on = (q: Vec) => between(tops as Tops, q.x / TILE - tx, q.y / TILE - ty);
  const climb = tops ? (on({ x: p.x + got.x, y: p.y + got.y }) - on(p)) * STEP : (got.x * SIDES[ramp!].x + got.y * SIDES[ramp!].y) * (STEP / TILE) * (slope && slope !== 'steep' ? 0.5 : 1);
  const flat = project(want.x, want.y), stairs = project(got.x, got.y, climb);
  const len = Math.hypot(stairs.x, stairs.y);
  return len > 0 ? Math.min(1, Math.hypot(flat.x, flat.y) / len) : 1;
}

type Feet = { w: number; h: number };
export type Trunk = Body & { z: number; height?: number }; // height: how high it blocks sight and shots; unset: a tree's 32

const byTile = new WeakMap<readonly Trunk[], { count: number; tiles: Map<number, Trunk[]> }>();
const NONE: readonly Trunk[] = [];
const tileKey = (tx: number, ty: number) => tx * 65536 + ty;
/** Every tile where someone's feet can meet it. */
const tilesRound = (t: Trunk, visit: (key: number) => void) => { if (t.shape) return eachTile(t, 5, (x, y) => visit(tileKey(x, y))); const x = Math.floor(t.x / TILE), y = Math.floor(t.y / TILE); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) visit(tileKey(x + i, y + j)); };
/** These were just taken out of the list, and those put in it. The rest of a big level is not looked at. */
export function moveTrunks(trunks: readonly Trunk[], out: readonly Trunk[], into: readonly Trunk[]) {
  const index = byTile.get(trunks);
  if (!index) return;
  for (const t of out) tilesRound(t, (k) => { index.tiles.set(k, (index.tiles.get(k) ?? []).filter((o) => o !== t)); });
  for (const t of into) tilesRound(t, (k) => { const on = index.tiles.get(k); if (on) on.push(t); else index.tiles.set(k, [t]); });
  index.count = trunks.length;
}
/** The trunks on the tiles round a point, so a forest of a thousand trees costs a step no more than a garden. */
export function trunksNear(trunks: readonly Trunk[], p: Vec): readonly Trunk[] {
  if (!trunks.length) return NONE;
  let index = byTile.get(trunks);
  if (index?.count !== trunks.length) {
    const tiles = new Map<number, Trunk[]>();
    for (const t of trunks) tilesRound(t, (k) => { const on = tiles.get(k); if (on) on.push(t); else tiles.set(k, [t]); });
    byTile.set(trunks, (index = { count: trunks.length, tiles }));
  }
  return index.tiles.get(tileKey(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) ?? NONE;
}

/** Arcade positions the foot rectangle above the bottom-centre anchor. Keep the anchor
 * itself on the same surface, even when the sole is exactly on a southern cliff edge. */
export function fitsFeet(g: IsoGrid, p: Vec, body: Feet, trunks: readonly Trunk[] = [], from = p, limits?: Limits): boolean {
  const cx = Math.floor(from.x / TILE), cy = Math.floor(from.y / TILE);
  const tile = tileAt(g, cx, cy);
  if (!tile || (tile.water && !tile.ice) || tile.gate || isHole(tile)) return false;
  const left = p.x - body.w / 2, right = p.x + body.w / 2, top = p.y - body.h;
  for (let y = Math.floor(top / TILE); y <= Math.floor(p.y / TILE); y++)
    for (let x = Math.floor(left / TILE); x <= Math.floor((right - 0.001) / TILE); x++)
      if (!reachable(g, cx, cy, x, y)) return false;
  if (limits?.into(from, p)) return false;
  const z = surfaceZ(g, p.x, p.y);
  return !trunksNear(trunks, p).some(t => Math.abs(t.z - z) <= 1 && (t.shape ? feetGap(t, p, body.w, 0) < 0 :
    Math.hypot(Math.max(left - t.x, 0, t.x - right), Math.max(top - t.y, 0, t.y - p.y)) < 5));
}

/** Resolve the displacement Arcade already integrated. Short steps keep dashes and
 * knockback from jumping over a trunk or cutting across an impassable corner. */
export function moveFeet(g: IsoGrid, from: Vec, dx: number, dy: number, body: Feet, trunks: readonly Trunk[] = [], limits?: Limits): Vec {
  const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
  const p = { ...from };
  for (let i = 0; i < count; i++) {
    const x = p.x + dx / count, y = p.y + dy / count;
    if (dx && fitsFeet(g, { x, y: p.y }, body, trunks, p, limits)) p.x = x;
    if (dy && fitsFeet(g, { x: p.x, y }, body, trunks, p, limits)) p.y = y;
  }
  return p;
}

export const rotated = (v: Vec, deg: number): Vec => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }; };
/** How far beside an edge someone may walk into it and still be helped round it, in px. */
const ROUND = 6;
/** Which way to go when something is dead ahead, with how much of the speed, or nothing: then you stand still. */
function sidestep(u: Vec, len: number, fits: (d: Vec) => boolean): Vec | undefined {
  const open = [90, -90].map((a) => rotated(u, a)).filter((t) => {
    for (let n = 1; n <= ROUND; n++) { const at = { x: t.x * n, y: t.y * n }; if (!fits(at)) return false; if (fits({ x: at.x + u.x * 3, y: at.y + u.y * 3 })) return true; }
    return false;
  });
  if (open.length === 1) return { x: open[0].x * 0.6, y: open[0].y * 0.6 }; // it only catches your edge
  // Up and left together run straight into a face that slopes on screen. What is seen decides: the way along it that is more up and left.
  const k = { x: (u.x - u.y) * Math.SQRT1_2, y: (u.x + u.y) * Math.SQRT1_2 };
  let best: Vec | undefined, most = 0.2;
  for (const side of [1, -1]) for (let a = 85; a <= 130; a += 5) {
    const t = rotated(u, a * side);
    const s = worldToScreenDir(t), much = (s.x * k.x + s.y * k.y) / Math.hypot(s.x, s.y), d = { x: t.x * much, y: t.y * much };
    if (much <= most || !fits({ x: d.x * len, y: d.y * len })) continue;
    most = much, best = d;
    break;
  }
  return best;
}
/** Walking, for the squad: like `moveFeet`, but whoever walks into something at an angle glides along it, whatever its
 * shape, and slower the more they push into it. Straight into it they stand still. */
export function glideFeet(g: IsoGrid, from: Vec, dx: number, dy: number, body: Feet, trunks: readonly Trunk[] = [], limits?: Limits): Vec {
  const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))), len = Math.hypot(dx, dy) / count, p = { ...from };
  if (!count) return p;
  const u = { x: dx / count / len, y: dy / count / len };
  const fits = (d: Vec) => fitsFeet(g, { x: p.x + d.x, y: p.y + d.y }, body, trunks, p, limits);
  for (let i = 0; i < count; i++) {
    let go: Vec | undefined = u, most = 0;
    if (!fits({ x: u.x * len, y: u.y * len })) {
      go = undefined;
      const consider = (d: Vec) => { const much = Math.hypot(d.x, d.y); if (much > most + 1e-6 && fits({ x: d.x * len, y: d.y * len })) most = much, go = d; };
      consider({ x: u.x, y: 0 }), consider({ x: 0, y: u.y }); // along the grid, exactly
      for (let a = 5; a < 85; a += 5) for (const s of [a, -a]) { const t = rotated(u, s), much = Math.cos((a * Math.PI) / 180); consider({ x: t.x * much, y: t.y * much }); }
      if (most < 0.3) go = sidestep(u, len, fits) ?? go;
      if (!go || !fits({ x: go.x * len, y: go.y * len })) break;
    }
    p.x += go.x * len, p.y += go.y * len;
  }
  return p;
}

/** Help a slightly off-centre approach to a narrow entrance. Allow stick drift
 * within 14 degrees of the lane, but leave deliberate diagonal steering alone.
 * The result is still swept against the terrain and never exceeds input speed. */
export function alignCrossing(g: IsoGrid, p: Vec, dx: number, dy: number, body: Feet): Vec {
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const forward = horizontal ? dx : dy, sideways = horizontal ? dy : dx;
  if (!forward || Math.abs(sideways) > Math.abs(forward) * 0.25) return { x: dx, y: dy };

  const cx = p.x, cy = p.y - body.h / 2;
  const tx = Math.floor(cx / TILE), ty = Math.floor(cy / TILE);
  const sx = horizontal ? Math.sign(dx) : 0, sy = horizontal ? 0 : Math.sign(dy);
  const gap = horizontal ? Math.abs((tx + sx + 0.5) * TILE - cx) - (TILE + body.w) / 2
    : Math.abs((ty + sy + 0.5) * TILE - cy) - (TILE + body.h) / 2;
  if (gap > TILE) return { x: dx, y: dy };

  // A foot can overlap a stair even when its centre is just outside the lane.
  for (const lane of [0, -1, 1]) {
    const x = tx + (horizontal ? 0 : lane), y = ty + (horizontal ? lane : 0);
    const offset = horizontal ? (y + 0.5) * TILE - cy : (x + 0.5) * TILE - cx;
    if (Math.abs(offset) > TILE / 2 + 2) continue;
    const next = tileAt(g, x + sx, y + sy);
    const bx = x - (horizontal ? 0 : Math.sign(offset)), by = y - (horizontal ? Math.sign(offset) : 0); // the way beside it that the body overhangs
    const beside = passable(g, bx, by, bx + sx, by + sy) ? tileAt(g, bx + sx, by + sy) : undefined;
    if (beside && beside.ramp === next?.ramp && beside.ground === next?.ground) continue; // a wide flight or bridge: nothing to line up with
    if (!(next?.ramp || next?.ground === 'bridge' || (next?.lane && !beside)) || !passable(g, x, y, x + sx, y + sy)) continue;
    const clearance = (TILE - (horizontal ? body.h : body.w)) / 2;
    if (Math.abs(offset - sideways) < clearance) break;
    const speed = Math.hypot(dx, dy);
    // Aim for the lane from a tile away, so the path bends a little early instead of a lot at the last moment.
    const over = Math.abs(offset) - clearance + 0.5, turn = Math.min(0.8, over / Math.hypot(over, Math.max(gap, 0)));
    const slide = Math.sign(offset) * Math.min(speed * turn, Math.abs(offset));
    const advance = Math.sign(forward) * Math.sqrt(speed * speed - slide * slide);
    return horizontal ? { x: advance, y: slide } : { x: slide, y: advance };
  }
  return { x: dx, y: dy };
}
