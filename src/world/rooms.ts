// The inside of a building. A cabin in a level can carry one (`inside`): a small level of its own with a floor, furniture
// and most things a level has. This file knows the furniture, which pictures make a room, and how the rooms are laid out
// beside the level so that the game walks them as one world. No Phaser. Design: docs/level-editor-blueprint.md, "Inside a building".

import { tileAt, type IsoGrid, type IsoTile } from './iso';
import type { Level, Thing } from './levelFile';
import { DEFAULT_SKY } from './levelWeather';
import { DEFAULT_LIGHT } from './lighting';
import { DEFAULT_SOUND } from './levelSound';
import type { Seek } from './story';
import art from './roomFrames.json';

export type Frame = keyof typeof art;
/** Where each picture is in rooms.png, and the point in it that stands on its tile's north corner. */
export const FRAMES: Record<Frame, { x: number; y: number; w: number; h: number; ax: number; ay: number }> = art;

export const ROOM_LOOKS = ['wood', 'stone'] as const, ROOM_LIGHTS = ['bright', 'dim', 'dark'] as const;
export type RoomLook = (typeof ROOM_LOOKS)[number];
export type RoomLight = (typeof ROOM_LIGHTS)[number];
export interface Room { look: RoomLook; light: RoomLight }
/** What a room's art is multiplied by, and how strongly lamps and the fire burn in it. */
export const ROOM_LIGHT: Record<RoomLight, { tint: number; lamps: number }> = {
  bright: { tint: 0xffffff, lamps: 0.45 }, dim: { tint: 0xa79dc6, lamps: 0.85 }, dark: { tint: 0x50508a, lamps: 1 },
};
/** Where a fireplace's light comes from, in tiles from its corner. Turned, the other way round. */
export const FIRE = { x: 0.5, y: 1.15 };
/** What is seen round a room. */
export const ROOM_BACKGROUND = 0x140e18;

// ---------- furniture ----------

/** `size`: tiles along x and y. `back`: the wall it is drawn against; flipped, it stands against the other one. */
interface Piece { size: [number, number]; back?: 'west' | 'north'; lies?: true; hangs?: true }
export const FURNITURE = {
  bed: { size: [2, 1], back: 'north' }, bookcase: { size: [1, 2], back: 'west' }, shelf: { size: [1, 2], back: 'west' }, fireplace: { size: [1, 1], back: 'north' },
  table: { size: [1, 1] }, stool: { size: [1, 1] }, crate: { size: [1, 1] }, barrel: { size: [1, 1] }, plant: { size: [1, 1] },
  rug: { size: [1, 1], lies: true }, window: { size: [1, 1], back: 'west', hangs: true }, mat: { size: [1, 1], lies: true },
} as const satisfies Record<string, Piece>;
export type FurnitureKind = keyof typeof FURNITURE;
export const FURNITURE_KINDS = Object.keys(FURNITURE) as FurnitureKind[];
export const isFurniture = (k: unknown): k is FurnitureKind => typeof k === 'string' && Object.hasOwn(FURNITURE, k);
const piece = (k: FurnitureKind): Piece => FURNITURE[k];
/** Whether it has a back, and so can be turned. */
export const furnitureBack = (k: string) => isFurniture(k) && !!piece(k).back;
/** It fills its tiles. The rest lies on the floor or hangs on the wall, and can share a tile. */
export const isSolid = (k: string) => isFurniture(k) && !piece(k).lies && !piece(k).hangs;
export const lies = (k: string) => isFurniture(k) && !!piece(k).lies;
export const hangs = (k: string) => isFurniture(k) && !!piece(k).hangs;
/** Things on one layer keep off each other's tiles: what stands, what lies on the floor, what hangs on a wall. */
export const layerOf = (k: string) => (lies(k) ? 'floor' : hangs(k) ? 'wall' : 'stands');

export const sizeOf = (t: Pick<Thing, 'kind' | 'flip'>): [number, number] => {
  const [w, h] = isFurniture(t.kind) ? piece(t.kind).size : [1, 1];
  return t.flip ? [h, w] : [w, h];
};

export const hasFloor = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return !!t && !t.off; };
export const FLOOR = (): IsoTile => ({ h: 0, ground: 'floor' });
/** Nothing: no one walks, sees or shoots through it. */
export const NOTHING = (): IsoTile => ({ h: 0, ground: 'nothing', off: true, gate: true });

/** Which way a piece of furniture turns when it is put here: its back to the wall beside it. Undefined: either is fine. */
export function turned(g: IsoGrid, kind: string, x: number, y: number): boolean | undefined {
  const back = isFurniture(kind) ? piece(kind).back : undefined;
  if (!back) return;
  const west = hasFloor(g, x, y) && !hasFloor(g, x - 1, y), north = hasFloor(g, x, y) && !hasFloor(g, x, y - 1);
  return west === north ? undefined : west !== (back === 'west');
}

/** The picture of a piece of furniture. The window has one for each wall; the others are mirrored. */
export const furnitureFrame = (t: Pick<Thing, 'kind' | 'flip'>): { frame: Frame; flip: boolean } =>
  t.kind === 'window' ? { frame: t.flip ? 'window-north' : 'window-west', flip: false } : { frame: t.kind as Frame, flip: !!t.flip };
/** A wide piece is drawn as two halves, one for each of its tiles, so whoever walks round it sorts right. Art px in the picture, not mirrored: the first half is nearest the wall's far end. */
export function halves(t: Pick<Thing, 'kind' | 'flip'>): { dx: number; dy: number; from: number; to: number }[] {
  const { frame } = furnitureFrame(t), f = FRAMES[frame], [w, h] = sizeOf(t), natural = isFurniture(t.kind) ? piece(t.kind).size : [1, 1];
  if (w === h) return [{ dx: 0, dy: 0, from: 0, to: f.w }];
  // The nearer tile begins half a tile to the side of the farther one's middle.
  const cut = natural[0] === 2 ? f.ax + 16 : f.ax - 16, far: [number, number] = natural[0] === 2 ? [0, cut] : [cut, f.w], near: [number, number] = natural[0] === 2 ? [cut, f.w] : [0, cut];
  return [{ dx: 0, dy: 0, from: far[0], to: far[1] }, { dx: w - 1, dy: h - 1, from: near[0], to: near[1] }];
}

// ---------- floor and walls ----------

/** One picture of a room's shell. `x`, `y`: the tile it belongs to. */
export interface Shell { frame: Frame; x: number; y: number; flip?: boolean; layer: 'skirt' | 'floor' | 'shade' | 'wall' }

const TALL = 4; // diagonal rows of tiles a full wall would hide

/**
 * Floor, and walls along its far edges. The near edges stay open, so you see in. Where there is floor behind a wall, the
 * wall is low. All worked out from where the floor is: the builder only paints that.
 */
export function shell(g: IsoGrid, look: RoomLook): Shell[] {
  const out: Shell[] = [], on = (x: number, y: number) => hasFloor(g, x, y);
  const west = (x: number, y: number) => on(x, y) && !on(x - 1, y), north = (x: number, y: number) => on(x, y) && !on(x, y - 1);
  const low = new Set<string>();
  /** Walls in one line are as tall as each other. `s`: 1 for a west wall, which runs along y. */
  const measure = (wall: typeof west, name: string, dx: number, dy: number) => {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (!wall(x, y) || wall(x - dx, y - dy)) continue;
      const row: [number, number][] = [];
      for (let i = 0; wall(x + dx * i, y + dy * i); i++) row.push([x + dx * i, y + dy * i]);
      const hides = row.some(([a, b]) => { for (let i = 1; i <= TALL; i++) if (on(a - i, b - i) || (dy ? on(a - i, b - i + 1) : on(a - i + 1, b - i))) return true; return false; });
      if (hides) for (const [a, b] of row) low.add(`${name}${a},${b}`);
    }
  };
  measure(west, 'W', 0, 1);
  measure(north, 'N', 1, 0);
  const size = (name: string, x: number, y: number) => (low.has(`${name}${x},${y}`) ? '-low' : '');
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (!on(x, y)) continue;
    const add = (frame: string, layer: Shell['layer'], flip = false) => out.push({ frame: frame as Frame, x, y, layer, ...(flip ? { flip } : {}) });
    add(`${look}-floor-${(x % 4) + (y % 4) * 4}`, 'floor');
    if (!on(x, y + 1)) add(`${look}-skirt-south`, 'skirt');
    if (!on(x + 1, y)) add(`${look}-skirt-east`, 'skirt', true);
    const w = west(x, y), n = north(x, y), ws = size('W', x, y), ns = size('N', x, y);
    if (w) add('shade-wall', 'shade');
    if (n) add('shade-wall', 'shade', true);
    if (w && n) add(`${look}-corner${ws || ns}`, 'wall');
    if (w) add(`${look}-wall${ws}-${y % 4}`, 'wall');
    if (n) add(`${look}-wall${ns}-${x % 4}`, 'wall', true);
    // A wall that stops shows its end, unless another wall goes on from there at the same height.
    if (w && !west(x, y + 1) && !(north(x - 1, y + 1) && (ws || !size('N', x - 1, y + 1)))) add(`${look}-end${ws}`, 'wall');
    if (n && !north(x + 1, y) && !(west(x + 1, y - 1) && (ns || !size('W', x + 1, y - 1)))) add(`${look}-end${ns}`, 'wall', true);
  }
  return out;
}

// ---------- a room as a level ----------

export const ROOM_SIZE = 20; // tiles there are to build on, each way
const MIN = 1, MAX = 24;

export function roomLevel(room: Room, grid: IsoGrid, things: Thing[]): Level {
  return { name: '', look: 'valley', scatter: false, light: { ...DEFAULT_LIGHT }, weather: { ...DEFAULT_SKY }, sound: { ...DEFAULT_SOUND }, grid, things, room };
}

/** What a building starts with when you first open it: the cabin's painted room, as pieces you can move. */
export function newRoom(): Level {
  const at = 6, w = 7, h = 6;
  const tiles = Array.from({ length: ROOM_SIZE * ROOM_SIZE }, (_, i) => { const x = i % ROOM_SIZE - at, y = Math.floor(i / ROOM_SIZE) - at; return x >= 0 && y >= 0 && x < w && y < h ? FLOOR() : NOTHING(); });
  const put = (kind: FurnitureKind, x: number, y: number, flip = false): Thing => ({ kind, x: x + at, y: y + at, ...(flip ? { flip } : {}) });
  return roomLevel({ look: 'wood', light: 'dim' }, { w: ROOM_SIZE, h: ROOM_SIZE, tiles }, [
    put('mat', 6, 3), put('bookcase', 0, 0), put('window', 0, 2), put('shelf', 0, 3), put('fireplace', 3, 0), put('window', 5, 0, true), put('bed', 5, 0), put('rug', 3, 3),
  ]);
}

/** A room always has some floor and a doormat to come in on. */
export function tidyRoom(l: Level) {
  const first = l.grid.tiles.findIndex((t) => !t.off);
  if (first < 0) l.grid.tiles[(l.grid.h >> 1) * l.grid.w + (l.grid.w >> 1)] = FLOOR();
  const mats = l.things.filter((t) => t.kind === 'mat'), good = mats.find((t) => hasFloor(l.grid, t.x, t.y));
  if (good && mats.length === 1) return;
  l.things = l.things.filter((t) => t.kind !== 'mat');
  if (good) return void l.things.unshift(good);
  const taken = (x: number, y: number) => l.things.some((t) => isSolid(t.kind) && x >= t.x && y >= t.y && x < t.x + sizeOf(t)[0] && y < t.y + sizeOf(t)[1]);
  const free = l.grid.tiles.map((t, i) => ({ t, x: i % l.grid.w, y: Math.floor(i / l.grid.w) })).filter(({ t }) => !t.off), spot = free.filter(({ x, y }) => !taken(x, y)).pop() ?? free[free.length - 1];
  l.things.unshift({ kind: 'mat', x: spot.x, y: spot.y });
}

/** The room in a level file. */
export interface RoomFile { look?: RoomLook; light?: RoomLight; floor: string[]; things: Thing[] }

export const writeFloor = (g: IsoGrid) => Array.from({ length: g.h }, (_, y) => g.tiles.slice(y * g.w, (y + 1) * g.w).map((t) => (t.off ? '.' : '#')).join(''));
export function readFloor(rows: unknown): IsoGrid {
  const h = Array.isArray(rows) ? rows.length : 0, w = h && typeof (rows as string[])[0] === 'string' ? (rows as string[])[0].length : 0;
  if (!(w >= MIN && w <= MAX && h >= MIN && h <= MAX) || !(rows as unknown[]).every((r) => typeof r === 'string' && r.length === w)) throw new Error('The floor inside a building has the wrong size.');
  return { w, h, tiles: (rows as string[]).flatMap((r) => [...r].map((c) => (c === '#' ? FLOOR() : NOTHING()))) };
}
export const readRoom = (f: Partial<RoomFile>): Room => ({ look: f.look === 'stone' ? 'stone' : 'wood', light: ROOM_LIGHTS.includes(f.light as RoomLight) ? f.light! : 'bright' });

// ---------- the level and its rooms as one world ----------

type Cell = { x: number; y: number };
/** A room where the game has it. All in tiles of the whole world. */
export interface RoomSpot extends Room {
  x: number; y: number; w: number; h: number;
  mat: Cell; // where the squad comes in and goes out
  door: Cell; // the tile in front of the building's door
  furniture: Thing[];
}

/** Looks for a thing in the whole level a place belongs to. From inside a building the rest can't be seen, so there it always says yes. */
export const seek = (l: Level): Seek => (is) => !!l.room || l.things.some((t) => is(t) || !!t.inside?.things.some(is));

/** So far apart that no screen shows two rooms. */
const APART = 32;
/** How a thing inside a building is told from one at the same spot in another place (levelFile.ts, placeId). */
const PLACES = 8192;

/** The number of a spot inside building `home`. */
export const roomPlace = (home: number, t: { x: number; y: number }) => home * PLACES + t.y * MAX + t.x + 1;

/** Moves a thing to its place in the whole world: its tile, every tile it names, and every number other things know it by. */
function moved(t: Thing, dx: number, dy: number, ids: number, place: number): Thing {
  const c = structuredClone(t), shift = (id?: number) => (id === undefined ? undefined : id + ids);
  const cell = (p: { x?: number; y?: number }) => { if (p.x !== undefined && p.y !== undefined) (p.x += dx), (p.y += dy); };
  c.place = place;
  cell(c);
  if (c.id) c.id += ids;
  if (c.opens) c.opens = c.opens.map((id) => id + ids);
  if (c.dog?.walk) c.dog.walk = c.dog.walk.map(([x, y]) => [x + dx, y + dy]);
  if (c.group?.after) c.group.after += ids;
  if (c.group?.from) cell(c.group.from);
  if (c.scene) {
    if (c.scene.puzzle) c.scene.puzzle += ids;
    if (c.scene.group) c.scene.group += ids;
    for (const s of c.scene.steps) {
      if (s.do === 'look') { cell(s); if (s.on) s.on = shift(s.on); }
      if (s.do === 'open' && s.gate) s.gate = shift(s.gate);
    }
  }
  return c;
}

/**
 * The level with the insides of its buildings laid out to the east of it, on one grid with nothing in between. Everything
 * that works in the level works in the rooms, and only the doors (`rooms`) are new. `placeId` numbers a building.
 */
export function wholeWorld(l: Level, placeId: (t: Thing) => number): { level: Level; rooms: RoomSpot[] } {
  const homes = l.things.filter((t) => t.kind === 'cabin' && t.inside?.room);
  if (!homes.length) return { level: l, rooms: [] };
  const things = [...l.things], rooms: RoomSpot[] = [], tiles: { room: Level; x0: number; y0: number; spot: RoomSpot }[] = [];
  let ids = Math.max(0, ...l.things.map((t) => t.id ?? 0)), right = l.grid.w, height = l.grid.h;
  for (const home of homes) {
    const inside = home.inside!, floor = inside.grid.tiles.flatMap((t, i) => (t.off ? [] : [{ x: i % inside.grid.w, y: Math.floor(i / inside.grid.w) }]));
    const x0 = Math.min(...floor.map((c) => c.x)), y0 = Math.min(...floor.map((c) => c.y)), w = Math.max(...floor.map((c) => c.x)) - x0 + 1, h = Math.max(...floor.map((c) => c.y)) - y0 + 1;
    // On screen a room reaches as far left of its corner as it is deep.
    const x = right + APART + h, number = placeId(home);
    const own = inside.things.filter((t) => hasFloor(inside.grid, t.x, t.y)).map((t) => moved(t, x - x0, -y0, ids, roomPlace(number, t)));
    const mat = own.find((t) => t.kind === 'mat');
    if (!mat) continue;
    const spot: RoomSpot = { ...inside.room!, x, y: 0, w, h, mat: { x: mat.x, y: mat.y }, door: { x: home.x + 3, y: home.y + 1 }, furniture: own.filter((t) => isFurniture(t.kind)) };
    rooms.push(spot), tiles.push({ room: inside, x0, y0, spot }), things.push(...own);
    ids = Math.max(ids, ...own.map((t) => t.id ?? 0)), (right = x + w), (height = Math.max(height, h));
  }
  const grid: IsoGrid = { w: right, h: height, tiles: [] };
  for (let y = 0; y < height; y++) for (let x = 0; x < right; x++) {
    const here = tiles.find(({ spot: s }) => x >= s.x && x < s.x + s.w && y < s.h);
    grid.tiles.push((here ? tileAt(here.room.grid, x - here.spot.x + here.x0, y + here.y0) : tileAt(l.grid, x, y)) ?? NOTHING());
  }
  return { level: { ...l, grid, things }, rooms };
}

/** Which room a tile is in: its number, or -1 outside. */
export const roomAt = (rooms: readonly RoomSpot[], x: number, y: number) => rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
