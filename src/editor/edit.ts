// What the tools do to a level. Pure functions on the data, so every rule is tested without a screen (edit.test.ts).

import { tileAt, type IsoGrid, type IsoTile } from '../world/iso';
import { CABIN, footprint, isPlant, MAX_HEIGHT, makeTile, type Level, type Thing, type ThingKind } from '../world/levelFile';
import { isTree } from '../world/valleyNature';
import { isSound } from '../world/levelSound';
import { disguise, isBlock, type Disguise } from '../world/secrets';
import { dress, twin } from '../world/story';
import { pieceNow, tileTop, type Piece } from '../world/tileLook';

export type Cell = { x: number; y: number };
export type Ground = 'grass' | 'path' | 'water' | 'tall';
/** Automatic edges, or the piece to put down by hand (0–15, see `handPiece`). */
export type Edges = 'auto' | number;
export type Placeable = ThingKind | 'stairs' | 'bridge';

const AROUND = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y]));
const wet = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return !t || !!t.water || t.ground === 'bridge'; };

export const thingAt = (l: Level, x: number, y: number) => l.things.find((t) => footprint(t).some(([a, b]) => a === x && b === y));
const underCabin = (l: Level, c: Cell) => thingAt(l, c.x, c.y)?.kind === 'cabin';

/** The cells a square brush covers; the largest loses its corners so it feels round. */
export function brush(g: IsoGrid, at: Cell, size: number): Cell[] {
  const r = (size - 1) / 2, out: Cell[] = [], round = (x: number, y: number) => r <= 2 || Math.hypot(x - at.x, y - at.y) <= r + 0.3;
  for (let y = at.y - r; y <= at.y + r; y++) for (let x = at.x - r; x <= at.x + r; x++)
    if (tileAt(g, x, y) && round(x, y) && !(r > 1 && Math.abs(x - at.x) === r && Math.abs(y - at.y) === r)) out.push({ x, y });
  return out;
}

/** Everything joined to a cell that has the same ground, path and height. `tall`: tall grass is a ground of its own. */
export function sameGround(g: IsoGrid, at: Cell, tall = true): Cell[] {
  const like = (c: Cell) => { const t = tileAt(g, c.x, c.y); return t && `${t.h}${t.ground}${!!t.path}${tall && !!t.tall}`; };
  const want = like(at), seen = new Set([at.y * g.w + at.x]), out = [at];
  for (const c of out) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = { x: c.x + dx, y: c.y + dy }, k = n.y * g.w + n.x;
    if (!seen.has(k) && like(n) === want) (seen.add(k), out.push(n));
  }
  return out;
}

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
const lying = (t: IsoTile) => ({ ...(t.path ? { path: true } : {}), ...(t.snow ? { snow: t.snow } : {}) });

/** Stairs that no longer lead up one step turn back into the ground they stood on. */
export function tidyStairs(g: IsoGrid) {
  g.tiles.forEach((t, i) => {
    if (!t.ramp) return;
    const x = i % g.w, y = Math.floor(i / g.w), up = t.ramp === 'N' ? tileAt(g, x, y - 1) : tileAt(g, x - 1, y);
    if (!up || up.h !== t.h + 1 || up.water || up.ramp) g.tiles[i] = { ...makeTile(t.h, '.')!, ...lying(t) };
  });
}

/** Paints ground. A path is painted on tile corners when edges are automatic, and on whole tiles by hand. */
export function paint(l: Level, cells: Cell[], ground: Ground, edges: Edges) {
  const g = l.grid, byHand = edges !== 'auto';
  if (byHand) keepLooks(g, cells);
  for (const { x, y } of cells) {
    if (ground === 'tall') {
      // It grows on the grass that is there. Stairs, bridges and water keep what they are; a tile that is all dirt turns to grass first.
      if (wet(g, x, y) || tileAt(g, x, y)!.ramp || underCabin(l, { x, y })) continue;
      const top = tileTop(g, x, y);
      if (top.sheet === 'valley' && (top.frame & 15) === 15) paint(l, [{ x, y }], 'grass', edges);
      tileAt(g, x, y)!.tall = true;
      continue;
    }
    const i = y * g.w + x, t = g.tiles[i], on = thingAt(l, x, y);
    if (ground === 'path' && !byHand) {
      // Dirt shows on the land round this corner. In open water there is none.
      if ([[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dy]) => wet(g, x + dx, y + dy))) continue;
      t.path = true;
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const n = tileAt(g, x + dx, y + dy); if (n) delete n.piece; }
      continue;
    }
    if (on && !isSound(on.kind) && (on.kind === 'crossing') !== (ground === 'water')) {
      if (on.kind === 'start' || on.kind === 'cabin') continue;
      l.things.splice(l.things.indexOf(on), 1);
    }
    g.tiles[i] = { ...makeTile(t.h, ground === 'water' ? '~' : '.')!, ...(t.snow && ground !== 'water' ? { snow: t.snow } : {}) };
    if (byHand) g.tiles[i].piece = handPiece(ground, edges);
    else for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const n = tileAt(g, x + dx, y + dy); if (n) delete n.path; } // the dirt on all its corners
  }
  tidyStairs(g);
}

/** Sets heights, one step at a time and never under the cabin, which needs level ground. */
export function setHeights(l: Level, cells: Cell[], height: (i: number) => number, edges: Edges) {
  if (edges !== 'auto') keepLooks(l.grid, cells);
  cells.forEach((c, i) => {
    if (!underCabin(l, c)) tileAt(l.grid, c.x, c.y)!.h = Math.max(0, Math.min(MAX_HEIGHT, height(i)));
  });
  tidyStairs(l.grid);
}

/** Which way stairs on this tile would climb: towards a neighbour exactly one step higher. */
export function stairsAt(g: IsoGrid, x: number, y: number): 'N' | 'W' | undefined {
  const t = tileAt(g, x, y);
  if (!t || wet(g, x, y)) return;
  const next = (dx: number, dy: number, h: number) => { const n = tileAt(g, x + dx, y + dy); return !!n && n.h === h && !n.ramp && !n.water; };
  const north = next(0, -1, t.h + 1), west = next(-1, 0, t.h + 1);
  if (north && (next(0, 1, t.h) || !west)) return 'N';
  return west ? 'W' : undefined;
}

/** Why something can't stand here, or undefined if it can. `moving`: the thing being moved, which is not in its own way. */
export function blocked(l: Level, kind: Placeable, x: number, y: number, moving?: Thing): string | undefined {
  const g = l.grid, t = tileAt(g, x, y);
  if (!t) return 'Outside the level';
  const taken = (a: number, b: number) => { const on = thingAt(l, a, b); return on && on !== moving; };
  if (isSound(kind)) return taken(x, y) ? 'Something is already here' : undefined; // it stands on nothing, so water and stairs are fine
  if (kind === 'bridge' || kind === 'crossing') return !t.water ? `${kind === 'bridge' ? 'Bridges' : 'Ice paths'} go on water` : taken(x, y) ? 'Something is already here' : undefined;
  if (kind === 'stairs') return stairsAt(g, x, y) && !t.ramp && !taken(x, y) ? undefined : 'Stairs go at the foot of a one-step cliff';
  for (const [a, b] of footprint({ kind, x, y })) {
    const n = tileAt(g, a, b);
    if (!n || n.h !== t.h || n.ramp || wet(g, a, b)) return kind === 'cabin' ? `The cabin needs ${CABIN} × ${CABIN} level, dry tiles` : 'Needs dry, level ground';
    if (taken(a, b)) return 'Something is already here';
  }
}

/** What a new hidden path should look like: the same as what stands beside it, or a cliff in a gap between cliffs. */
export function blendIn(l: Level, x: number, y: number): Disguise {
  const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ thing: l.things.find((t) => t.x === x + dx && t.y === y + dy), tile: tileAt(l.grid, x + dx, y + dy) }));
  const path = beside.find((b) => b.thing?.kind === 'hidden')?.thing, tree = beside.find((b) => b.thing && isPlant(b.thing.kind) && isTree(b.thing.kind))?.thing;
  if (path) return disguise(path)!;
  if (tree) return tree.kind as Disguise;
  const h = tileAt(l.grid, x, y)!.h;
  return beside.some((b) => b.tile && !b.tile.water && b.tile.h > h || b.thing && isBlock(b.thing)) ? 'rock' : 'spruce';
}

/** There is only ever one of these: placing it again moves it. */
export const ONLY_ONE: readonly ThingKind[] = ['start', 'cabin'];

/** Puts something in the level. Returns the thing, true for terrain (stairs, a bridge), or undefined if it can't go there. */
export function place(l: Level, kind: Placeable, x: number, y: number): Thing | true | undefined {
  const old = ONLY_ONE.includes(kind as ThingKind) ? l.things.find((t) => t.kind === kind) : undefined;
  if (blocked(l, kind, x, y, old)) return;
  const i = y * l.grid.w + x, t = l.grid.tiles[i];
  if (kind === 'stairs') return (l.grid.tiles[i] = { ...makeTile(t.h, stairsAt(l.grid, x, y)!)!, ...lying(t) }), true;
  if (kind === 'bridge') return (l.grid.tiles[i] = makeTile(t.h, '=')!), true;
  if (old) l.things.splice(l.things.indexOf(old), 1);
  const thing = dress(l.things, { kind, x, y });
  if (kind === 'hidden') thing.secret = { as: blendIn(l, x, y), ...(l.things.some((t) => t.kind === 'hidden' && t.secret?.plain && Math.abs(t.x - x) + Math.abs(t.y - y) === 1) ? { plain: true } : {}) };
  if (kind === 'gate' && l.things.some((t) => t.kind === 'gate' && t.flip && Math.abs(t.x - x) + Math.abs(t.y - y) === 1)) thing.flip = true; // a wide gate faces one way
  l.things.push(thing);
  return thing;
}

export const canErase = (t: Thing) => t.kind !== 'start';

export function remove(l: Level, thing: Thing) {
  if (canErase(thing)) l.things.splice(l.things.indexOf(thing), 1);
}

/** Takes stairs or a bridge off a tile. False if there are none. */
export function clearBuilt(l: Level, x: number, y: number): boolean {
  const i = y * l.grid.w + x, t = l.grid.tiles[i];
  if (!t?.ramp && t?.ground !== 'bridge') return false;
  l.grid.tiles[i] = t.ramp ? { ...makeTile(t.h, '.')!, ...lying(t) } : { ...makeTile(t.h, '~')!, ...(t.path ? { path: true } : {}) };
  return true;
}

/** A copy beside the original, on the nearest free spot. */
export function copyNear(l: Level, thing: Thing): Thing | undefined {
  if (ONLY_ONE.includes(thing.kind)) return;
  for (let r = 1; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || blocked(l, thing.kind, thing.x + dx, thing.y + dy)) continue;
    const copy = twin(l.things, thing, thing.x + dx, thing.y + dy);
    l.things.push(copy);
    return copy;
  }
}

/** Where to drop the squad for "Play here": the walkable tile nearest to a cell. */
export function nearestStand(l: Level, to: Cell): Cell {
  let best: Cell | undefined, near = Infinity;
  for (let y = 0; y < l.grid.h; y++) for (let x = 0; x < l.grid.w; x++) {
    const d = (x - to.x) ** 2 + (y - to.y) ** 2;
    if (d >= near || wet(l.grid, x, y) || tileAt(l.grid, x, y)!.ramp) continue;
    const on = thingAt(l, x, y);
    if (!on || on.kind === 'start') (near = d), (best = { x, y });
  }
  return best ?? to;
}
