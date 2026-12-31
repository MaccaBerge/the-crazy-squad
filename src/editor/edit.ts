// What the tools do to a level. Pure functions on the data, so every rule is tested without a screen (edit.test.ts).

import { limitedTiles } from '../world/limits';
import { edgeHeight, HOLE, isHole, leads, opposite, sideOf, tileAt, type IsoGrid, type IsoTile } from '../world/iso';
import { CABIN, footprint, isPlant, isWide, highestIn, makeTile, type Level, type Thing, type ThingKind } from '../world/levelFile';
import { writePlant } from '../world/plants';
import { isTree } from '../world/valleyNature';
import { hasOffset, isLoose, offOf, onTile, sharesTile, spotOf } from '../world/offGrid';
import { apart, gap } from '../world/blocks';
import { TILE } from '../world/constants';
import { footOf, solidOn } from '../world/way';
import { isSound } from '../world/levelSound';
import { isAir } from '../world/painterly/air';
import { backOf, flora, floats, frontOf, isDetail, isFlora, mirrors, type FloraId, type Material } from '../world/painterly/pack';
import { placed } from '../world/painterly/place';
import { layAt } from '../world/painterly/soil';
import { isGround } from '../world/painterly/tilesets';
import { FLOOR, furnitureBack, hangs, hasFloor, isSolid, layerOf, NOTHING, tidyRoom, turned } from '../world/rooms';
import { disguise, isBlock, type Disguise } from '../world/secrets';
import { dress, twin } from '../world/story';
import { about, aboutAll, Nearby, without } from './nearby';
import { isFloor, layFloor, type Floor } from '../world/twilight';
import { pieceNow, tileTop, type Piece } from '../world/tileLook';

export type Cell = { x: number; y: number };
export type Ground = 'grass' | 'path' | 'water' | 'tall' | Floor | Material | (string & {}); // or a ground out of a tileset, by its name
/** Painted on tile corners when edges are automatic, so it runs on across tile edges. */
export const onCorners = (g: Ground) => g === 'path' || isFloor(g) || isGround(g);
/** Automatic edges, or the piece to put down by hand (0–15, see `handPiece`). */
export type Edges = 'auto' | number;
export type Placeable = ThingKind | Climb | 'bridge';

const AROUND = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y]));
const wet = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return !t || !!t.water || t.ground === 'bridge'; };

/** What stands on a tile. Light in the air stands on nothing, so it is never in the way. */
export const thingAt = (l: Pick<Level, 'things'>, x: number, y: number) => about(l.things, x, y).find((t) => !isAir(t.kind) && footprint(t).some(([a, b]) => a === x && b === y));

/**
 * The cells a brush covers, so many across. `off`: how far the pointer is from the middle of the tile, in world px. One that is an
 * even number of tiles wide lies round the tile corner that is nearest. `corners`: tile corners, of which there is a row more.
 */
export function brush(g: Pick<IsoGrid, 'w' | 'h'>, at: Cell & { off?: Cell }, size: number, corners = false, round = true): Cell[] {
  const r = (size - 1) / 2, first = (n: number, off = 0) => Math.round(n + off / TILE + (corners ? 0.5 : 0) - r), x0 = first(at.x, at.off?.x), y0 = first(at.y, at.off?.y), [w, h] = corners ? [g.w + 1, g.h + 1] : [g.w, g.h], out: Cell[] = [];
  for (let y = Math.max(0, y0); y < Math.min(h, y0 + size); y++) {
    const wide = round ? Math.sqrt((size / 2) ** 2 - (y - y0 - r) ** 2) : r;
    for (let x = Math.max(0, Math.ceil(x0 + r - wide)); x <= Math.min(w - 1, Math.floor(x0 + r + wide)); x++) out.push({ x, y });
  }
  return out;
}

/** Everything joined to a cell that has the same ground, path and height. `tall`: tall grass is a ground of its own. */
export function sameGround(g: IsoGrid, at: Cell, tall = true): Cell[] {
  const a = tileAt(g, at.x, at.y)!, like = (t: IsoTile | undefined) => !!t && t.h === a.h && t.ground === a.ground && !t.path === !a.path && t.floor === a.floor && (!tall || !t.tall === !a.tall);
  const seen = new Uint8Array(g.w * g.h), out: Cell[] = [{ x: at.x, y: at.y }];
  seen[at.y * g.w + at.x] = 1;
  for (const c of out) for (const [dx, dy] of BESIDE) {
    const x = c.x + dx, y = c.y + dy, k = y * g.w + x;
    if (!seen[k] && like(tileAt(g, x, y))) (seen[k] = 1), out.push({ x, y });
  }
  return out;
}
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** With automatic edges off, everything round a change keeps the look it has. */
function keepLooks(g: IsoGrid, cells: Cell[]) {
  const keep = new Map<number, Piece>();
  for (const c of cells) for (const [dx, dy] of AROUND) {
    const t = tileAt(g, c.x + dx, c.y + dy), k = (c.y + dy) * g.w + c.x + dx;
    if (!t || t.piece || t.ramp || keep.has(k)) continue;
    const piece = pieceNow(g, c.x + dx, c.y + dy);
    if (piece) keep.set(k, piece);
  }
  for (const [k, piece] of keep) g.tiles[k].piece = piece;
}

/**
 * The piece behind a choice from the 16 shown. Grass and path: which corners are dirt. Water: which sides have a shore
 * (1 up-right, 2 down-right, 4 down-left, 8 up-left).
 */
export function handPiece(ground: Ground, pick: number): Piece {
  if (ground !== 'water') return `p${pick}`;
  const [n, e, s, w] = [1, 2, 4, 8].map((side) => !(pick & side));
  const bits = [n && w, n, n && e, w, true, e, s && w, s, s && e];
  return `s${bits.reduce((m, on, i) => m | (on ? 1 << i : 0), 0)}`;
}

/** What stays on a tile when the terrain under it changes: dirt on its corner, and snow. */
export const lying = (t: IsoTile) => ({ ...(t.path ? { path: true } : {}), ...(t.floor ? { floor: t.floor } : {}), ...(t.snow !== undefined ? { snow: t.snow } : {}), ...(t.keep ? { keep: true } : {}), ...(t.wall ? { wall: t.wall } : {}) });

/** On a hillside it lies as the land beside it does. */
const plainGround = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y)!; return { ...makeTile(t.h, AROUND.some(([dx, dy]) => tileAt(g, x + dx, y + dy)?.soft) ? 'o' : '.')!, ...lying(t) }; };
/** Stairs and slopes that no longer lead up turn back into the ground they stood on, and so do those that led to them. `cells`: where something changed, or everywhere. */
export function tidyStairs(g: IsoGrid, cells?: Iterable<Cell>) {
  const look = (x: number, y: number) => {
    const t = tileAt(g, x, y);
    if (!t?.ramp || (leads(g, x, y, 1) && (t.slope !== 'high' || leads(g, x, y, -1)))) return;
    g.tiles[y * g.w + x] = plainGround(g, x, y);
    round(x, y);
  };
  const round = (x: number, y: number) => { for (const [dx, dy] of BESIDE) look(x + dx, y + dy); };
  if (cells) for (const { x, y } of cells) look(x, y), round(x, y);
  else for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) look(x, y);
}

/** Takes the ground away: a hole nobody can walk over. Dirt on its corner stays, as it is on the tiles beside it too. */
export function clearGround(l: Level, cells: readonly Cell[]) {
  for (const { x, y } of cells) {
    const { path, floor } = tileAt(l.grid, x, y)!;
    l.grid.tiles[y * l.grid.w + x] = { h: 0, ground: HOLE, ...(path ? { path } : {}), ...(floor ? { floor } : {}) };
  }
  if (cells.length) tidyStairs(l.grid, cells);
}
/** Puts plain ground back where it was taken away, as high as the land beside it. */
export function fillHoles(l: Level, cells: readonly Cell[]) {
  const { grid: g } = l;
  let left = cells.filter((c) => isHole(tileAt(g, c.x, c.y)));
  const lay = ({ x, y }: Cell, h: number, soft?: boolean) => { const { path, floor } = tileAt(g, x, y)!; g.tiles[y * g.w + x] = { ...makeTile(h, soft ? 'o' : '.')!, ...(path ? { path } : {}), ...(floor ? { floor } : {}) }; };
  while (left.length) {
    // From the rim inwards, so the middle of a wide hole gets its height too.
    const rim = left.flatMap((c) => { const by = AROUND.map(([dx, dy]) => tileAt(g, c.x + dx, c.y + dy)).find((t) => t && !isHole(t)); return by ? [{ c, h: by.h, soft: by.soft }] : []; });
    if (!rim.length) return left.forEach((c) => lay(c, 0));
    for (const { c, h, soft } of rim) lay(c, h, soft);
    left = left.filter((c) => isHole(tileAt(g, c.x, c.y)));
  }
}

/** Paints ground. A path is painted on tile corners when edges are automatic, and on whole tiles by hand. `beside`: what stands at these tiles, when that is known. */
export function paint(l: Level, cells: Cell[], ground: Ground, edges: Edges, beside: readonly Thing[] = aboutAll(l.things, cells)) {
  const g = l.grid, byHand = edges !== 'auto' && !isFloor(ground);
  const near = new Nearby(beside), gone = new Set<Thing>();
  if (byHand) keepLooks(g, cells);
  for (const { x, y } of cells) {
    if (ground === 'tall') {
      // It grows on the grass that is there. Stairs, bridges and water keep what they are; a tile that is all dirt turns to grass first.
      if (wet(g, x, y) || isHole(tileAt(g, x, y)) || tileAt(g, x, y)!.ramp || near.at(x, y).some((o) => o.kind === 'cabin')) continue;
      const top = tileTop(g, x, y);
      if (top.sheet === 'valley' && (top.frame & 15) === 15) paint(l, [{ x, y }], 'grass', edges);
      tileAt(g, x, y)!.tall = true;
      continue;
    }
    const i = y * g.w + x, t = g.tiles[i];
    if (onCorners(ground) && !byHand) {
      // Dirt shows on the land round this corner. In open water there is none.
      if ([[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dy]) => wet(g, x + dx, y + dy))) continue;
      if (isFloor(ground)) layFloor(t, ground);
      else (t.path = true), delete t.floor;
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const n = tileAt(g, x + dx, y + dy); if (n) delete n.piece; }
      continue;
    }
    const on = near.at(x, y).filter((o) => !isAir(o.kind) && !isSound(o.kind) && (o.kind === 'crossing' || floats(o.kind)) !== (ground === 'water') && footprint(o).some(([a, b]) => a === x && b === y));
    if (on.some((o) => o.kind === 'start' || o.kind === 'cabin')) continue;
    if (on.length) on.forEach((o) => { gone.add(o), near.delete(o); });
    g.tiles[i] = { ...makeTile(t.h, ground === 'water' ? '~' : '.')!, ...(t.snow !== undefined && !!t.water === (ground === 'water') ? { snow: t.snow } : {}), ...(t.wall ? { wall: t.wall } : {}) };
    if (byHand) g.tiles[i].piece = handPiece(ground, edges);
    else for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const n = tileAt(g, x + dx, y + dy); if (n) delete n.path, delete n.floor; } // what lies on all its corners
  }
  if (gone.size) l.things = without(l.things, gone);
  tidyStairs(g, cells);
}

/** Lays a material of the Painterly Twilight on tile corners. `dry`: tiles that turn from water into land. */
export function paintSoil(l: Level, corners: Cell[], m: string, dry: Cell[] = [], beside?: readonly Thing[]) {
  for (const c of corners) layAt(l.grid, c.x, c.y, m);
  const wetTiles = dry.filter((c) => tileAt(l.grid, c.x, c.y)?.water);
  if (!wetTiles.length) return;
  paint(l, wetTiles, 'grass', 'auto', beside);
  for (const { x, y } of wetTiles) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) layAt(l.grid, x + dx, y + dy, m);
}
/** Gives the sides of the land here another cliff out of a tileset, or the first one again. */
export function paintWall(g: IsoGrid, cells: readonly Cell[], wall: string | undefined) {
  for (const c of cells) { const t = tileAt(g, c.x, c.y)!; if (isHole(t)) continue; if (wall) t.wall = wall; else delete t.wall; }
}
/** Lays water. `banks`: the ground beside it gets wet. */
export function paintRiver(l: Level, cells: Cell[], banks: boolean, beside?: readonly Thing[]) {
  paint(l, cells, 'water', 'auto', beside);
  if (banks) for (const { x, y } of cells) if (tileAt(l.grid, x, y)?.water) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) layAt(l.grid, x + dx, y + dy, 'wet-ground');
}

/** Sets heights, one step at a time and never under the cabin, which needs level ground. */
export function setHeights(l: Level, cells: Cell[], height: (i: number) => number, edges: Edges, beside: readonly Thing[] = aboutAll(l.things, cells)) {
  if (edges !== 'auto') keepLooks(l.grid, cells);
  const cabins = new Nearby(beside.filter((t) => t.kind === 'cabin')), highest = highestIn(l.grid);
  cells.forEach((c, i) => {
    if (!cabins.at(c.x, c.y).length && !isHole(tileAt(l.grid, c.x, c.y))) tileAt(l.grid, c.x, c.y)!.h = Math.max(0, Math.min(highest, height(i)));
  });
  tidyStairs(l.grid, cells);
}

/** What leads from one height to another. */
export type Climb = 'stairs' | 'slope' | 'gentle';
/** What a tile that leads up is. */
export const climbOf = (t: IsoTile): Climb => (!t.slope ? 'stairs' : t.slope === 'steep' ? 'slope' : 'gentle');
export const CLIMBS = ['stairs', 'slope', 'gentle'] as const;
export const isClimb = (k: string): k is Climb => k === 'stairs' || k === 'slope' || k === 'gentle';
/**
 * What stairs or a slope would be here, at the foot of a cliff: every tile of them, from the top. They come down to where this tile
 * is, however high the cliff, so the land is built up under them. `other`: the next way they can go here.
 */
export function climbAt(g: IsoGrid, kind: Climb, x: number, y: number, other = false): { x: number; y: number; tile: IsoTile }[] | undefined {
  const t = tileAt(g, x, y), free = (n: IsoTile | undefined) => !!n && n.h === t!.h && !n.ramp && !n.water && n.ground !== 'bridge' && !isHole(n);
  if (!t || !free(t)) return;
  const all = (kind === 'gentle' ? (['N', 'W', 'S', 'E'] as const) : (['N', 'W'] as const)).flatMap((ramp) => {
    const d = sideOf(ramp), head = tileAt(g, x + d.x, y + d.y), top = head && edgeHeight(head, opposite(ramp)), rise = (top ?? 0) - t.h;
    if (rise < 1 || rise % 1) return [];
    const tiles = Array.from({ length: kind === 'gentle' ? 2 * rise : rise }, (_, i) => {
      const at = { x: x - d.x * i, y: y - d.y * i }, was = tileAt(g, at.x, at.y), h = top! - 1 - (kind === 'gentle' ? i >> 1 : i);
      return free(was) ? [{ ...at, tile: { ...(kind === 'stairs' ? makeTile(h, ramp)! : { h, ground: 'grass', ramp, slope: kind === 'slope' ? 'steep' : i % 2 ? 'low' : 'high' } as IsoTile), ...lying(was!), ...(head!.wall ? { wall: head!.wall } : {}) } }] : []; // its sides are the rock it climbs
    }).flat();
    if (tiles.length < rise * (kind === 'gentle' ? 2 : 1)) return [];
    const end = tileAt(g, x - d.x * tiles.length, y - d.y * tiles.length);
    return [{ tiles, on: !!end && edgeHeight(end, ramp) === t.h }];
  }).sort((a, b) => +b.on - +a.on); // one with land at its foot before one without
  return all[other && all.length > 1 ? 1 : 0]?.tiles;
}

/** Lays floor inside a building, or takes it up with what stands on it. The doormat keeps its tile. */
export function paintFloor(l: Level, cells: Cell[], on: boolean) {
  for (const { x, y } of cells) {
    if (!tileAt(l.grid, x, y) || hasFloor(l.grid, x, y) === on || (!on && l.things.some((t) => t.kind === 'mat' && t.x === x && t.y === y))) continue;
    if (!on) l.things = l.things.filter((t) => !footprint(t).some(([a, b]) => a === x && b === y));
    l.grid.tiles[y * l.grid.w + x] = on ? FLOOR() : NOTHING();
  }
  // Furniture that hung on a wall falls when there is floor on the other side of it now.
  l.things = l.things.filter((t) => !hangs(t.kind) || hangsOn(l, t.x, t.y, !!t.flip));
  tidyRoom(l);
}
const hangsOn = (l: Level, x: number, y: number, north: boolean) => !hasFloor(l.grid, x - (north ? 0 : 1), y - (north ? 1 : 0));

/** Why something can't go here inside a building. The same words for whoever builds. */
function blockedInside(l: Level, thing: Thing, moving?: Thing): string | undefined {
  const cells = footprint(thing), clash = (o: Thing) => o !== moving && (layerOf(o.kind) === layerOf(thing.kind) || (o.kind === 'mat' && isSolid(thing.kind)) || (thing.kind === 'mat' && isSolid(o.kind)));
  if (!cells.every(([x, y]) => hasFloor(l.grid, x, y))) return cells.length > 1 ? 'Needs two tiles of floor' : 'Needs floor';
  if (hangs(thing.kind) && !hangsOn(l, thing.x, thing.y, !!thing.flip)) return 'Goes on a wall';
  if (l.things.some((o) => clash(o) && footprint(o).some(([a, b]) => cells.some(([x, y]) => a === x && b === y)))) return 'Something is already here';
}
/** What can be drawn the other way round. */
export const canFlip = (k: string) => isClimb(k) || isPlant(k) || k === 'gate' || furnitureBack(k) || (isFlora(k) && mirrors(k));
/** What has a drawing from behind too, so there is more to it than two sides. */
export const hasBack = (k: string) => isFlora(k) && !!backOf(frontOf(k));
/** What has more than one way to stand, by Flip or Turn. */
export const canTurn = (k: string) => canFlip(k) || hasBack(k);
/**
 * Which way a thing faces here: furniture turns its back to the wall beside it. In a corner or out on the floor it stays as it was.
 * `flipped`: the builder wants the other way, which furniture only gets where it fits.
 */
export function facing(l: Level, kind: Placeable, x: number, y: number, was = false, flipped = false): boolean {
  if (!l.room || !furnitureBack(kind)) return was !== (flipped && canFlip(kind));
  const way = turned(l.grid, kind, x, y) ?? was, fits = (flip: boolean) => !blockedInside({ ...l, things: [] }, { kind: kind as ThingKind, x, y, flip });
  const best = fits(way) || !fits(!way) ? way : !way;
  return flipped && fits(!best) ? !best : best;
}

/** Things off the grid may stand as close together as this, in world px. */
const APART = 3;
/** Light, sunbeams and sounds: they stand on nothing, so they are in nobody's way. */
const isThin = (k: ThingKind) => isAir(k) || isSound(k) || k === 'sunbeam';
/** Why two things can't both be here. What is off the grid is in the way where it stands, the rest on all of its tiles. */
function clash(a: Thing, b: Thing): string | undefined {
  const p = spotOf(a), q = spotOf(b), close = Math.hypot(p.x - q.x, p.y - q.y) < APART;
  if (a.kind === b.kind && isLoose(a.kind) && close) return 'There is one here already';
  if (isThin(a.kind) || isThin(b.kind) || (isDetail(b.kind) && !isDetail(a.kind))) return; // grass and pebbles make room for whatever is bigger
  const here = 'Something is already here';
  if (isWide(a.kind) && isWide(b.kind)) return solid(a).some((m) => solid(b).some((n) => apart(m, n, 0) < -2)) ? here : undefined; // big things may stand wall to wall
  if (isWide(a.kind) !== isWide(b.kind)) { const [wide, t] = isWide(a.kind) ? [a, b] : [b, a]; if (isLoose(t.kind) && t.kind !== 'cabin') { const at = footOf(t); return solid(wide).some((m) => gap(m, at.x, at.y) < 2) ? here : undefined; } }
  const free = (t: Thing) => isLoose(t.kind) && t.kind !== 'cabin';
  if (free(a) && free(b)) return close || (!sharesTile(a.kind) && !sharesTile(b.kind) && a.x === b.x && a.y === b.y) ? here : undefined; // what is picked up or opened is known by its tile
  for (const [home, t] of [[a, b], [b, a]]) if (home.kind === 'cabin' && free(t)) return within(home, t) ? here : undefined;
  return footprint(a).some(([i, j]) => footprint(b).some(([x, y]) => i === x && j === y)) ? here : undefined;
}
/** What is solid about something from the library. */
const solid = (t: Thing) => placed(flora(t.kind as FloraId), t).blockers;
/** Does it stand inside the walls of a cabin? */
function within(home: Thing, t: Thing) {
  const c = spotOf(home), p = spotOf(t), x = p.x - c.x + TILE / 2, y = p.y - c.y + TILE / 2;
  return x >= 0 && y >= 0 && x < CABIN * TILE && y < CABIN * TILE;
}

/**
 * Why something can't stand here, or undefined if it can. `moving`: the thing being moved, which is not in its own way.
 * `off`: how far from the middle of the tile, for what can stand off the grid. `flipped`: as in `facing`.
 */
export function blocked(l: Level, kind: Placeable, x: number, y: number, moving?: Thing, off = moving ? offOf(moving) : { x: 0, y: 0 }, flipped = false): string | undefined {
  const g = l.grid, t = tileAt(g, x, y);
  if (!t) return 'Outside the level';
  const flip = facing(l, kind, x, y, moving?.flip, flipped);
  if (l.room) return isClimb(kind) || kind === 'bridge' ? 'Not inside a building' : blockedInside(l, { kind, x, y, flip }, moving);
  const near = about(l.things, x, y), taken = () => near.some((o) => !isThin(o.kind) && !isDetail(o.kind) && footprint(o).some(([a, b]) => a === x && b === y)) ? 'Something is already here' : undefined;
  if (kind === 'bridge') return t.water ? taken() : 'Bridges go on water';
  if (isClimb(kind)) {
    const all = climbAt(g, kind, x, y, flipped);
    if (!all) return `${kind === 'stairs' ? 'Stairs go' : 'A slope goes'} at the foot of a cliff${kind === 'gentle' ? ', with two tiles for each step' : ''}`;
    return all.some((c) => about(l.things, c.x, c.y).some((o) => !isThin(o.kind) && !isDetail(o.kind) && footprint(o).some(([a, b]) => a === c.x && b === c.y))) ? 'Something is already here' : undefined;
  }
  const thing: Thing = { kind, x, y, ...(flip ? { flip } : {}) }, afloat = floats(kind);
  stand(thing, off);
  if (kind === 'crossing' && !t.water) return 'Ice paths go on water';
  if (kind !== 'crossing' && !isAir(kind) && !isSound(kind)) for (const [a, b] of footprint(thing)) {
    const n = tileAt(g, a, b);
    if (afloat ? !n?.water : !n || isHole(n) || (n.h !== t.h && !isDetail(kind)) || n.ramp || wet(g, a, b)) return afloat ? 'Goes on water' : kind === 'cabin' ? `The cabin needs ${CABIN} × ${CABIN} level, dry tiles` : 'Needs dry, level ground';
  }
  for (const o of near) { const no = o !== moving && clash(thing, o); if (no) return no; }
}

/** What a new hidden path should look like: the same as what stands beside it, or a cliff in a gap between cliffs. */
export function blendIn(l: Level, x: number, y: number): Disguise {
  const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ thing: l.things.find((t) => t.x === x + dx && t.y === y + dy), tile: tileAt(l.grid, x + dx, y + dy) }));
  const path = beside.find((b) => b.thing?.kind === 'hidden')?.thing, tree = beside.find((b) => b.thing && isPlant(b.thing.kind) && isTree(b.thing.kind))?.thing;
  if (path) return disguise(path)!;
  const grown = beside.find((b) => b.thing && isFlora(b.thing.kind) && flora(b.thing.kind).category === 'tree')?.thing;
  if (grown) return grown.kind === 'twilight-silver-birch' ? 'birch' : 'spruce';
  if (tree) return tree.kind as Disguise;
  const h = tileAt(l.grid, x, y)!.h;
  return beside.some((b) => b.tile && !b.tile.water && b.tile.h > h || b.thing && isBlock(b.thing)) ? 'rock' : 'spruce';
}

/** There is only ever one of these: placing it again moves it. */
export const ONLY_ONE: readonly Placeable[] = ['start', 'mat'];

/** The small plants and pebbles among these that make room for what now stands on them. */
export function makesRoom(among: readonly Thing[], t: Thing): Thing[] {
  if (isThin(t.kind) || isDetail(t.kind)) return [];
  const p = spotOf(t), gone = (o: Thing) => { if (o === t || !isDetail(o.kind)) return false; const q = spotOf(o); return t.kind === 'cabin' ? within(t, o) : isWide(t.kind) ? solid(t).some((m) => gap(m, q.x, q.y) < 2) : isLoose(t.kind) ? Math.hypot(p.x - q.x, p.y - q.y) < 5 : o.x === t.x && o.y === t.y; };
  return among.filter(gone);
}
function makeRoom(l: Level, t: Thing) {
  const gone = new Set(makesRoom(about(l.things, t.x, t.y), t));
  if (gone.size) l.things = without(l.things, gone);
}

/** Puts something in the level, `off` the middle of its tile if it can be. `steps`: the tileset of the stairs. Returns the thing, true for terrain (stairs, a bridge), or undefined if it can't go there. */
export function place(l: Level, kind: Placeable, x: number, y: number, off = { x: 0, y: 0 }, flipped = false, steps?: string): Thing | true | undefined {
  const old = ONLY_ONE.includes(kind) ? l.things.find((t) => t.kind === kind) : undefined;
  if (blocked(l, kind, x, y, old, off, flipped)) return;
  const i = y * l.grid.w + x, t = l.grid.tiles[i];
  if (isClimb(kind)) {
    for (const c of climbAt(l.grid, kind, x, y, flipped)!) l.grid.tiles[c.y * l.grid.w + c.x] = { ...c.tile, ...(steps && kind === 'stairs' ? { steps } : {}) };
    return true;
  }
  if (kind === 'bridge') return (l.grid.tiles[i] = makeTile(t.h, '=')!), true;
  if (old) l.things.splice(l.things.indexOf(old), 1);
  const thing = dress(l.things, { kind, x, y, ...(facing(l, kind, x, y, old?.flip, flipped) ? { flip: true } : {}) });
  if (kind === 'hidden') thing.secret = { as: blendIn(l, x, y), ...(l.things.some((t) => t.kind === 'hidden' && t.secret?.plain && Math.abs(t.x - x) + Math.abs(t.y - y) === 1) ? { plain: true } : {}) };
  if (kind === 'gate' && l.things.some((t) => t.kind === 'gate' && t.flip && Math.abs(t.x - x) + Math.abs(t.y - y) === 1)) thing.flip = true; // a wide gate faces one way
  stand(thing, off);
  l.things.push(thing);
  makeRoom(l, thing);
  return thing;
}

export const canErase = (t: Thing) => t.kind !== 'start' && t.kind !== 'mat';

/** Stands it this far from the middle of its tile, in world px. What keeps to the grid stays there. */
export function stand(t: Thing, off: { x: number; y: number }) {
  if (hasOffset(t.kind)) {
    const dx = onTile(off.x), dy = onTile(off.y);
    if (dx) t.dx = dx; else delete t.dx;
    if (dy) t.dy = dy; else delete t.dy;
    return void delete t.made; // changed by hand, so growing again leaves it alone
  }
  if (!isPlant(t.kind)) return;
  const plant = writePlant({ ...t.plant, x: off.x, y: off.y });
  if (plant) t.plant = plant;
  else delete t.plant;
}
/** The tile a spot in the level is on, and how far from the middle of it. Spots in world px. */
export const gridSpot = (x: number, y: number) => { const c = { x: Math.floor(x / TILE), y: Math.floor(y / TILE) }; return { ...c, off: { x: x - (c.x + 0.5) * TILE, y: y - (c.y + 0.5) * TILE } }; };

/** Moves a thing. Furniture may turn on the way. */
export function shift(l: Level, t: Thing, x: number, y: number) {
  const flip = facing(l, t.kind, x, y, t.flip);
  (t.x = x), (t.y = y);
  if (l.room && furnitureBack(t.kind)) { if (flip) t.flip = true; else delete t.flip; }
}
/** Turns furniture to the other side, if it fits there. */
export function turn(l: Level, t: Thing): boolean {
  if (blockedInside(l, { ...t, flip: !t.flip }, t)) return false;
  if (t.flip) delete t.flip; else t.flip = true;
  return true;
}

export function remove(l: Level, thing: Thing) {
  if (canErase(thing)) l.things.splice(l.things.indexOf(thing), 1);
}

/** All of the stairs or the slope that a tile is a part of. A bridge is only its own tile. */
export function flightOf(g: IsoGrid, x: number, y: number): Cell[] {
  const t = tileAt(g, x, y)!, all = [{ x, y }];
  if (t.ramp) for (const way of [1, -1] as const) for (let c = { x, y }; leads(g, c.x, c.y, way); all.push(c)) {
    const d = sideOf(t.ramp), n = tileAt(g, (c = { x: c.x + way * d.x, y: c.y + way * d.y }).x, c.y);
    if (n?.ramp !== t.ramp || !n.slope !== !t.slope) break;
  }
  return all;
}
/** Takes stairs, a slope or a bridge off a tile. A long climb goes as one, and the land under it is as low as its foot again. False if there are none. */
export function clearBuilt(l: Level, x: number, y: number): boolean {
  const { grid: g } = l, i = y * g.w + x, t = g.tiles[i];
  if (!t?.ramp && t?.ground !== 'bridge') return false;
  const all = flightOf(g, x, y), h = Math.min(...all.map((c) => tileAt(g, c.x, c.y)!.h));
  if (t.ramp) for (const c of all) { const k = c.y * g.w + c.x; g.tiles[k] = { ...plainGround(g, c.x, c.y), h }; }
  else g.tiles[i] = { ...makeTile(t.h, '~')!, ...(t.path ? { path: true } : {}), ...(t.floor ? { floor: t.floor } : {}) };
  tidyStairs(g, all);
  return true;
}

/** A copy beside the original, on the nearest free spot. */
export function copyNear(l: Level, thing: Thing): Thing | undefined {
  if (ONLY_ONE.includes(thing.kind)) return;
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || blocked(l, thing.kind, thing.x + dx, thing.y + dy, undefined, offOf(thing))) continue;
    const copy = twin(l.things, thing, thing.x + dx, thing.y + dy);
    shift(l, copy, copy.x, copy.y);
    l.things.push(copy);
    return copy;
  }
}

/** Where to drop the squad for "Play here": the walkable tile nearest to a cell. */
export function nearestStand(l: Level, to: Cell): Cell {
  let best: Cell | undefined, near = Infinity;
  const taken = solidOn(l.things, l.grid.w, l.grid.h); // gone through once: a big level has a hundred thousand things
  for (const t of l.things) if (t.kind !== 'start' && !isAir(t.kind) && !isFlora(t.kind) && layerOf(t.kind) === 'stands') for (const [x, y] of footprint(t)) taken.add(y * l.grid.w + x);
  for (const k of limitedTiles(l.limits ?? [], l.grid.w, l.grid.h, l.things.find((t) => t.kind === 'start'))) taken.add(k); // whoever starts in one isn't stopped by it
  for (let y = 0; y < l.grid.h; y++) for (let x = 0; x < l.grid.w; x++) {
    const d = (x - to.x) ** 2 + (y - to.y) ** 2;
    if (d >= near || (l.room && !hasFloor(l.grid, x, y)) || wet(l.grid, x, y) || isHole(tileAt(l.grid, x, y)) || tileAt(l.grid, x, y)!.ramp) continue;
    if (!taken.has(y * l.grid.w + x)) (near = d), (best = { x, y });
  }
  return best ?? to;
}
