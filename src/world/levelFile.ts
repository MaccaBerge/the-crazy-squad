// Level files from the level editor: public/assets/levels/<name>.json. Terrain is rows of characters, so a change to a
// level reads as a map in a diff. docs/level-editor-blueprint.md describes the format. No Phaser.

import { DOG_KINDS, isDogKind, type DogKind } from '../dogs/kinds';
import { TILE } from './constants';
import { enemyFields, groupRuns, type DogPlan, type Group } from './enemies';
import { edgeHeight, passable, reachable, tileAt, type IsoGrid, type IsoTile } from './iso';
import type { IsoLevel } from './isoTestLevel';
import { DEFAULT_SKY, readWeather, writeWeather, type LevelWeather } from './levelWeather';
import { DEFAULT_LIGHT, isLight, newLight, readLight, writeLamp, writeLight, type LampLook, type LevelLight, type LightKind } from './lighting';
import { DEFAULT_SOUND, isSound, loopOf, readSound, readVoice, writeSound, writeVoice, type LevelSound, type SoundKind, type Voice } from './levelSound';
import { isPickupKind, type PickupKind } from './pickups';
import { DEFAULT_WILD, readWild, writePlant, writeWild, type PlantLook, type Wild } from './plants';
import { isStory, openReached, startStory, storyFields, storyRun, tidyStory, type Scene, type StoryKind } from './story';
import { isFurniture, isSolid, readFloor, readRoom, roomLevel, sizeOf, tidyRoom, wholeWorld, writeFloor, type FurnitureKind, type Room, type RoomFile } from './rooms';
import { isSecret, secretFields, secretSpots, type Secret, type SecretKind } from './secrets';
import { readSnow, writeSnow } from './snow';
import { readTall, writeTall } from './tallGrass';
import { findFalls, type Piece } from './tileLook';
import { readFloors, writeFloors } from './twilight';
import { isTree, isTwilightOnly, plantArt, treeArt, type ValleyArt } from './valleyNature';
import type { Zone } from './zones';

export const LOOKS = ['valley', 'summer', 'twilight'] as const;
export type Look = (typeof LOOKS)[number];
export const MAX_HEIGHT = 7, MIN_SIZE = 8, MAX_SIZE = 64;
export const CABIN = 3; // tiles per wall

export const isPlant = (k: string): k is ValleyArt => (plantArt as readonly string[]).includes(k);
export type ThingKind = 'start' | 'exit' | 'checkpoint' | 'cabin' | PickupKind | ValleyArt | DogKind | LightKind | 'sunbeam' | StoryKind | 'group' | SecretKind | SoundKind | FurnitureKind;
const isThing = (k: unknown): k is ThingKind => typeof k === 'string' && (['start', 'exit', 'checkpoint', 'cabin', 'sunbeam', 'group'].includes(k) || isPickupKind(k) || isPlant(k) || isDogKind(k) || isLight(k) || isStory(k) || isSecret(k) || isSound(k) || isFurniture(k));
/** What can be inside a building: everything but nature, and what is about getting to another level. */
export const isIndoors = (k: ThingKind) => isFurniture(k) || isPickupKind(k) || isDog(k) || isLight(k) || isSound(k) || (isStory(k) && k !== 'crossing') || k === 'group' || k === 'chest' || k === 'checkpoint' || k === 'start';
export const isDog = (k: ThingKind): k is DogKind => (DOG_KINDS as readonly string[]).includes(k);

/** Something standing on tile (x, y). A cabin's (x, y) is its north corner. */
export interface Thing {
  kind: ThingKind;
  x: number;
  y: number;
  flip?: boolean;
  lamp?: Partial<LampLook>; // a light: what is not as usual about it
  plant?: Partial<PlantLook>; // a plant: the same
  voice?: Partial<Voice>; // a sound: what is not as usual about it
  // Story things only (story.ts):
  id?: number; // so other things can point at it
  opens?: number[]; // a puzzle: the gates it opens
  scene?: Scene;
  // Enemies only (enemies.ts):
  dog?: DogPlan;
  group?: Group;
  secret?: Secret; // secrets only (secrets.ts)
  inside?: Level; // a building the squad can go into (rooms.ts); without it, the cabin's painted room
  place?: number; // only in the game: which spot of which building it stands on
}

export interface Level {
  name: string;
  look: Look; // the art set it is drawn with
  scatter: boolean; // wild plants grow along banks, paths and cliffs on their own
  wild: Wild; // how much, where, and which
  light: LevelLight;
  weather: LevelWeather;
  sound: LevelSound;
  grid: IsoGrid;
  things: Thing[];
  room?: Room; // set when this is the inside of a building
}

export interface LevelFile {
  format: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10; // the lowest that has everything the level uses, so an older editor refuses it instead of losing it
  name: string;
  look: Look;
  scatter: boolean;
  heights: string[]; // a digit per tile
  ground: string[]; // . grass, ~ water, = bridge, N or W stairs climbing that way
  path: string[]; // # where dirt lies on a tile's north corner
  floor?: string[]; // another kind of ground on a tile's north corner: d deep, e earth, r rock, w wet (twilight.ts)
  pieces?: Record<string, Piece>; // "x,y" → a look picked by hand
  light?: Partial<LevelLight>; // the time of day, the mist and the mood, when they aren't the usual ones
  weather?: Partial<LevelWeather>;
  sound?: Partial<LevelSound>;
  tall?: string[]; // ^ where tall grass grows
  wild?: Partial<Wild>; // what grows by itself, when it isn't as usual
  snow?: string[]; // how deep snow lies: . none, 1 a dusting, 2 snow, 3 deep
  things: ThingFile[];
}
export type ThingFile = Omit<Thing, 'inside' | 'place'> & { inside?: RoomFile };

const letter = (t: IsoTile) => (t.ramp ? t.ramp : t.water ? '~' : t.ground === 'bridge' ? '=' : '.');
export function makeTile(h: number, c: string): IsoTile | undefined {
  if (c === '.') return { h, ground: 'grass' };
  if (c === '~') return { h, ground: 'water', water: true };
  if (c === '=') return { h, ground: 'bridge' };
  if (c === 'N' || c === 'W') return { h, ground: 'stairs', ramp: c };
}

/** A light's own settings, when it has any. */
function lampField(t: Thing): Pick<Thing, 'lamp'> { const lamp = isLight(t.kind) ? writeLamp(t.lamp) : undefined; return lamp ? { lamp } : {}; }
/** A placed sound's own settings, when it has any. */
function voiceField(t: Thing): Pick<Thing, 'voice'> { const voice = isSound(t.kind) ? writeVoice(t.kind, t.voice) : undefined; return voice ? { voice } : {}; }
/** A plant's own look, when it has one. */
function plantField(t: Thing): Pick<Thing, 'plant'> { const plant = isPlant(t.kind) ? writePlant(t.plant) : undefined; return plant ? { plant } : {}; }

/** A thing with every field checked and in a fixed order. For reading a file and for writing one. */
const plain = (t: Omit<Thing, 'inside'>, grid: IsoGrid): Omit<Thing, 'inside'> => ({ kind: t.kind, x: t.x, y: t.y, ...(t.flip ? { flip: true } : {}), ...lampField(t), ...voiceField(t), ...plantField(t), ...storyFields(t), ...enemyFields(t, grid), ...secretFields(t) });
const writeInside = ({ grid, things, room }: Level): RoomFile => ({ ...(room!.look !== 'wood' ? { look: room!.look } : {}), ...(room!.light !== 'bright' ? { light: room!.light } : {}), floor: writeFloor(grid), things: things.map((t) => plain(t, grid)) });

export function writeLevel(l: Level): LevelFile {
  const { w, h, tiles } = l.grid, pieces: Record<string, Piece> = {};
  const rows = (f: (t: IsoTile) => string | number) => Array.from({ length: h }, (_, y) => tiles.slice(y * w, (y + 1) * w).map(f).join(''));
  tiles.forEach((t, i) => t.piece && (pieces[`${i % w},${Math.floor(i / w)}`] = t.piece));
  // What came after format 1. Each feature's own file says what to write, or undefined when the level doesn't use it.
  const light = writeLight(l.light), snow = writeSnow(l.grid), weather = writeWeather(l.weather), tall = writeTall(l.grid), wild = writeWild(l.wild), sound = writeSound(l.sound), floor = writeFloors(l.grid);
  const later = { ...(light ? { light } : {}), ...(weather ? { weather } : {}), ...(snow ? { snow } : {}) };
  const second = Object.keys(later).length > 0 || l.things.some((t) => isLight(t.kind) || isStory(t.kind));
  const third = !!weather || newLight(light) || l.things.some((t) => t.kind === 'sunbeam' || lampField(t).lamp);
  const things = l.things.map((t): ThingFile => ({ ...plain(t, l.grid), ...(t.kind === 'cabin' && t.inside ? { inside: writeInside(t.inside) } : {}) }));
  const fifth = things.some((t) => t.dog || t.group || t.scene?.start === 'beaten');
  const sixth = things.some((t) => isSecret(t.kind) || t.scene?.start === 'treats');
  const seventh = !!sound || things.some((t) => isSound(t.kind));
  const tenth = l.look === 'twilight' || !!floor || things.some((t) => isTwilightOnly(t.kind));
  const ninth = things.some((t) => t.inside) || things.filter((t) => t.kind === 'cabin').length > 1;
  const eighth = !!wild || things.some((t) => t.plant);
  return {
    format: tenth ? 10 : ninth ? 9 : eighth ? 8 : seventh ? 7 : sixth ? 6 : fifth ? 5 : tall ? 4 : third ? 3 : second ? 2 : 1, name: l.name, look: l.look, scatter: l.scatter,
    heights: rows((t) => t.h), ground: rows(letter), path: rows((t) => (t.path ? '#' : '.')),
    ...(floor ? { floor } : {}),
    ...(Object.keys(pieces).length ? { pieces } : {}),
    ...later,
    ...(tall ? { tall } : {}),
    ...(wild ? { wild } : {}),
    ...(sound ? { sound } : {}),
    things,
  };
}

function readThings(list: unknown, grid: IsoGrid, fits: (t: ThingFile) => boolean): Thing[] {
  const things = (Array.isArray(list) ? (list as ThingFile[]) : []).map((t): Thing => {
    if (!isThing(t?.kind) || !fits(t) || !Number.isInteger(t.x) || !Number.isInteger(t.y) || !tileAt(grid, t.x, t.y)) throw new Error(`This level has something unknown in it: ${JSON.stringify(t)}`);
    return { ...plain(t, grid), ...(t.kind === 'cabin' && t.inside ? { inside: readInside(t.inside) } : {}) };
  });
  tidyStory(things);
  return things;
}
function readInside(f: RoomFile): Level {
  const grid = readFloor(f.floor), l = roomLevel(readRoom(f), grid, readThings(f.things, grid, (t) => isIndoors(t.kind)));
  tidyRoom(l);
  return l;
}

/** Reads a level file, and says what is wrong if it isn't one. `least`, `most`: tiles a side; a copied area may be smaller. */
export function readLevel(data: unknown, least = MIN_SIZE, most = MAX_SIZE): Level {
  const f = data as LevelFile;
  if (!f || typeof f !== 'object' || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(f.format)) throw new Error('This is not a Crazy Squad level, or it comes from a newer editor.');
  const h = f.heights?.length, w = f.heights?.[0]?.length;
  const block = (rows: unknown) => Array.isArray(rows) && rows.length === h && rows.every((r) => typeof r === 'string' && r.length === w);
  if (!(w >= least && w <= most && h >= least && h <= most) || ![f.heights, f.ground, f.path].every(block)) throw new Error('The rows of this level have the wrong size.');
  const tiles = Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w), high = '01234567'.indexOf(f.heights[y][x]);
    const t = high < 0 ? undefined : makeTile(high, f.ground[y][x]);
    if (!t) throw new Error(`Tile ${x},${y} of this level can't be read.`);
    if (f.path[y][x] === '#') t.path = true;
    const piece = f.pieces?.[`${x},${y}`];
    if (typeof piece === 'string' && (/^p\d+$/.test(piece) && +piece.slice(1) < 16 || /^s\d+$/.test(piece) && +piece.slice(1) < 512)) t.piece = piece;
    return t;
  });
  const grid = { w, h, tiles };
  readSnow(grid, f.snow);
  readTall(grid, f.tall);
  readFloors(grid, f.floor);
  const things = readThings(f.things, grid, (t) => !isFurniture(t.kind));
  return { name: String(f.name || 'Untitled').slice(0, 40), look: LOOKS.includes(f.look) ? f.look : 'valley', scatter: f.scatter !== false, wild: readWild(f.wild), light: readLight(f.light), weather: readWeather(f.weather), sound: readSound(f.sound), grid, things };
}

/** The tiles a thing covers. */
export const footprint = (t: Thing): [number, number][] =>
  t.kind === 'cabin' ? Array.from({ length: CABIN * CABIN }, (_, i) => [t.x + (i % CABIN), t.y + Math.floor(i / CABIN)])
    : isFurniture(t.kind) ? Array.from({ length: sizeOf(t)[0] * sizeOf(t)[1] }, (_, i) => [t.x + (i % sizeOf(t)[0]), t.y + Math.floor(i / sizeOf(t)[0])]) : [[t.x, t.y]];

/** The terrain with closed walls where cabins and furniture stand, as the game walks it. */
export function walls(l: Level): IsoGrid {
  const grid = { ...l.grid, tiles: l.grid.tiles.map((t) => ({ ...t })) };
  for (const c of l.things) if (c.kind === 'cabin' || isSolid(c.kind)) for (const [x, y] of footprint(c)) { const t = tileAt(grid, x, y); if (t) t.gate = true; }
  return grid;
}

/** A thing's id in a run: by place, so the treats someone has found stay found when the level around them changes. */
export const placeId = (t: Thing) => t.place ?? t.y * MAX_SIZE + t.x + 1;

/** The level as the game plays it. */
export function toIsoLevel(from: Level): IsoLevel {
  const { level: l, rooms } = wholeWorld(from, placeId);
  const grid = walls(l), yard = rooms.length ? { ...from.grid, tiles: from.grid.tiles.map((_, i) => tileAt(grid, i % from.grid.w, Math.floor(i / from.grid.w))!) } : grid, mid = (n: number) => n * TILE + TILE / 2;
  // Playing from inside a building, the editor puts a start there.
  const start = l.things.filter((t) => t.kind === 'start').pop() ?? { x: grid.w >> 1, y: grid.h >> 1 };
  const zones: Zone[] = [], pickups: NonNullable<IsoLevel['run']>['pickups'] = [], dogs: IsoLevel['dogs'] = [], plants: NonNullable<IsoLevel['plants']> = [], lights: NonNullable<IsoLevel['lights']> = [], beams: NonNullable<IsoLevel['beams']> = [], sounds: NonNullable<IsoLevel['sounds']> = [];
  for (const t of l.things) {
    const id = placeId(t), box = { x: t.x * TILE, y: t.y * TILE, w: TILE, h: TILE, props: {} };
    if (t.kind === 'exit') zones.push({ id, kind: 'LevelExit', ...box });
    else if (t.kind === 'checkpoint') zones.push({ id, kind: 'Checkpoint', ...box });
    else if (isPickupKind(t.kind)) pickups.push({ id, kind: t.kind, x: mid(t.x), y: mid(t.y) });
    else if (isDog(t.kind)) dogs.push({ kind: t.kind, tx: t.x, ty: t.y, ...t.dog });
    else if (isPlant(t.kind)) plants.push({ kind: t.kind, tx: t.x, ty: t.y, flip: t.flip, ...(t.plant ? { look: t.plant } : {}) });
    else if (isLight(t.kind)) lights.push({ kind: t.kind, tx: t.x, ty: t.y, ...(t.lamp ? { look: t.lamp } : {}) });
    else if (t.kind === 'sunbeam') beams.push({ tx: t.x, ty: t.y });
    else if (isSound(t.kind)) sounds.push({ loop: loopOf(t.kind), x: t.x + 0.5, y: t.y + 0.5, ...readVoice(t.kind, t.voice) });
  }
  const homes = l.things.filter((t) => t.kind === 'cabin'), story = storyRun(l.things, placeId);
  zones.push(...story.zones);
  return { name: l.name, look: l.look, light: l.light, weather: l.weather, sound: l.sound, sounds, lights, beams, secrets: secretSpots(l.grid, l.things, placeId), grid, spawn: { x: mid(start.x), y: mid(start.y) }, dogs, trees: [], plants, scatter: l.scatter, wild: l.wild, falls: findFalls(yard), run: { zones, pickups, story: story.story, groups: groupRuns(l.things, placeId) }, cabins: homes.map(({ x, y }) => ({ x, y })), rooms, yard };
}

/** What would stop the squad from finishing this level, in words for whoever builds it. */
export function problems(from: Level): string[] {
  const { level: l, rooms } = wholeWorld(from, placeId);
  const start = l.things.find((t) => t.kind === 'start'), exits = l.things.filter((t) => t.kind === 'exit');
  if (!start) return ['The squad has no start point.'];
  if (!exits.length) return ['There is no exit yet.'];
  const grid = walls(l), used = new Set<Thing>();
  const doors = (x: number, y: number, go: (x: number, y: number) => void) => { for (const r of rooms) if (r.door.x === x && r.door.y === y) go(r.mat.x, r.mat.y); else if (r.mat.x === x && r.mat.y === y) go(r.door.x, r.door.y); };
  const walk = () => {
    const seen = new Set([start.y * grid.w + start.x]), queue = [[start.x, start.y]];
    const go = (x: number, y: number) => { const k = y * grid.w + x; if (!seen.has(k)) (seen.add(k), queue.push([x, y])); };
    for (const [x, y] of queue) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (passable(grid, x, y, x + dx, y + dy)) go(x + dx, y + dy);
      doors(x, y, go);
    }
    return seen;
  };
  startStory(storyRun(l.things, placeId).story, grid); // gates shut
  let seen = walk();
  while (openReached(l.things, grid, (x, y) => seen.has(y * grid.w + x), used)) seen = walk();
  // Trees leave room to squeeze past at a corner, but not between two that stand side by side.
  const trees = new Set(l.things.filter((t) => isPlant(t.kind) && isTree(t.kind)).map((t) => t.y * grid.w + t.x));
  const round = () => {
    const past = new Set([start.y * grid.w + start.x]), queue = [[start.x, start.y]];
    const go = (x: number, y: number) => { const k = y * grid.w + x; if (!past.has(k) && !trees.has(k)) (past.add(k), queue.push([x, y])); };
    for (const [x, y] of queue) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(grid, x + dx, y + dy) && reachable(grid, x, y, x + dx, y + dy)) go(x + dx, y + dy);
      doors(x, y, go);
    }
    return past;
  };
  const exitIn = (tiles: Set<number>) => exits.some((t) => tiles.has(t.y * grid.w + t.x));
  const cut = (kind: ThingKind) => l.things.some((t) => t.kind === kind && !seen.has(t.y * grid.w + t.x));
  // The door is on the building's own ground, so the tile before it has to be level with that.
  const shut = rooms.some(({ door: d }) => { const t = tileAt(grid, d.x, d.y), wall = tileAt(grid, d.x - 1, d.y); return !t || d.x >= from.grid.w || edgeHeight(t, 'W') !== wall?.h; });
  return [
    ...(shut ? ["Something blocks a cabin's door, so the squad can't go inside."] : []),
    ...(!exitIn(seen) ? ["The squad can't walk from the start to the exit."] : trees.size && !exitIn(round()) ? ['Trees block the way from the start to the exit.'] : []),
    ...(cut('checkpoint') ? ["The squad can't reach every checkpoint."] : []),
    ...(cut('treat') || cut('heal') ? ["The squad can't reach every treat."] : []),
  ];
}

export function newLevel(name: string, size = 32): Level {
  const tiles = Array.from({ length: size * size }, (): IsoTile => ({ h: 0, ground: 'grass' })), c = size >> 1;
  return { name, look: 'valley', scatter: true, wild: readWild(undefined), light: { ...DEFAULT_LIGHT }, weather: { ...DEFAULT_SKY }, sound: { ...DEFAULT_SOUND }, grid: { w: size, h: size, tiles }, things: [{ kind: 'start', x: c, y: c }] };
}

/** A level built in code, as something the editor can open. Gates and puzzles stay behind. */
export function fromIsoLevel(l: IsoLevel, run: { zones: Zone[]; pickups: { kind: PickupKind; x: number; y: number }[] }): Level {
  const cell = (n: number) => Math.floor(n / TILE);
  const tiles = l.grid.tiles.map((t): IsoTile => ({
    ...makeTile(t.h, letter(t))!,
    ...(t.ground === 'path' || t.path ? { path: true } : {}),
    ...(t.tall ? { tall: true } : {}),
  }));
  const zone = { LevelExit: 'exit', Checkpoint: 'checkpoint' } as Partial<Record<Zone['kind'], ThingKind>>;
  const things: Thing[] = [
    { kind: 'start', x: cell(l.spawn.x), y: cell(l.spawn.y) },
    ...run.zones.flatMap((z) => (zone[z.kind] ? [{ kind: zone[z.kind]!, x: cell(z.x), y: cell(z.y) }] : [])),
    ...run.pickups.map((p) => ({ kind: p.kind, x: cell(p.x), y: cell(p.y) })),
    ...(l.cabins ?? []).map((c) => ({ kind: 'cabin' as const, ...c })),
    ...l.dogs.map(({ kind, tx, ty }) => ({ kind, x: tx, y: ty })),
    ...l.trees.map((t) => ({ kind: treeArt(t.name), x: t.tx, y: t.ty })),
    ...(l.plants ?? []).map((p) => ({ kind: p.kind, x: p.tx, y: p.ty, ...(p.flip ? { flip: true } : {}) })),
    ...(l.lights ?? []).map((p) => ({ kind: p.kind, x: p.tx, y: p.ty })),
  ];
  return { name: l.name, look: 'valley', scatter: l.scatter, wild: { ...(l.wild ?? DEFAULT_WILD) }, light: { ...(l.light ?? DEFAULT_LIGHT) }, weather: { ...(l.weather ?? DEFAULT_SKY) }, sound: { ...(l.sound ?? DEFAULT_SOUND) }, grid: { w: l.grid.w, h: l.grid.h, tiles }, things };
}
