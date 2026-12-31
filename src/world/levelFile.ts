// Level files from the level editor: public/assets/levels/<name>.json. Terrain is rows of characters, so a change to a
// level reads as a map in a diff. docs/level-editor-blueprint.md describes the format. No Phaser.

import { finish, type Slices } from '../slices';
import { readTurn } from './painterly/turn';
import { DOG_KINDS, isDogKind, type DogKind } from '../dogs/kinds';
import { TILE } from './constants';
import { enemyFields, groupRuns, type DogPlan, type Group } from './enemies';
import { HOLE, isHole, MAX_HEIGHT, shapeOf, tileAt, type IsoGrid, type IsoTile } from './iso';
import type { IsoLevel } from './isoTestLevel';
import { DEFAULT_SKY, readWeather, writeWeather, type LevelWeather } from './levelWeather';
import { DEFAULT_LIGHT, isLight, newLight, readLight, writeLamp, writeLight, type LampLook, type LevelLight, type LightKind } from './lighting';
import { readLimits, writeLimits, type Limit, type LimitFile } from './limits';
import { readTrails, writeTrails, type Trail, type TrailFile } from './trails';
import { packPlants, packRows, unpackPlants, unpackRows, type PlantRows } from './compact';
import { cornerOf, hasOffset, offOf, onTile, spotOf } from './offGrid';
import { DEFAULT_SOUND, isSound, loopOf, readSound, readVoice, writeSound, writeVoice, type LevelSound, type SoundKind, type Source, type Voice } from './levelSound';
import { isAir, readAir, writeAir, type AirKind, type AirLook } from './painterly/air';
import { readGrove, writeGrove, type Grove, type GroveFile } from './painterly/groves';
import { isLib } from '../library/card';
import { WORDS } from '../library/extras';
import { FLORA, flora, isFlora, type FloraId } from './painterly/pack';
import { placed, roam, touched } from './painterly/place';
import { PAINTERLY_LIGHT } from './painterly/sky';
import { newSoil, readSoil, writeSoil } from './painterly/soil';
import { letterOf, namedBy, readNames } from './painterly/tilesets';
import { isPickupKind, type PickupKind } from './pickups';
import { DEFAULT_WILD, readWild, writePlant, writeWild, type PlantLook, type Wild } from './plants';
import { anySize, isStory, storyFields, storyRun, tidyStory, type Scene, type StoryKind } from './story';
import { isFurniture, isSolid, readFloor, readRoom, roomLevel, sizeOf, tidyRoom, wholeWorld, writeFloor, type FurnitureKind, type Room, type RoomFile } from './rooms';
import { isSecret, secretFields, secretSpots, type Secret, type SecretKind } from './secrets';
import { readSnow, writeSnow } from './snow';
import { readTall, writeTall } from './tallGrass';
import { findFalls, type Piece } from './tileLook';
import { freezeOver } from './ice';
import { readFloors, writeFloors } from './twilight';
import { farthest, isTwilightOnly, plantArt, treeArt, type ValleyArt } from './valleyNature';
import type { Zone } from './zones';

/** `painterly` is the Painterly Twilight of Phase 5I (painterly/). `twilight` is its first version, for the levels made with it. */
export const LOOKS = ['valley', 'summer', 'twilight', 'painterly'] as const;
export type Look = (typeof LOOKS)[number];
export { MAX_HEIGHT };
/** A height in a level file. The older looks go to 7. */
export const HEIGHTS = '0123456789abcde', OLD_HEIGHT = 7;
/** The highest that land can be made in this level. */
export const highestIn = (g: IsoGrid) => (g.soil ? MAX_HEIGHT : OLD_HEIGHT);
export const MIN_SIZE = 8, MAX_SIZE = 512;
/** How long a side was at most before format 19. The older looks draw every tile by itself, so they stay at that. */
const OLD_SIZE = 64;
/** Up to here a level is written so it can be read as a map. Above it, short (compact.ts). */
const WRITTEN_OUT = 128;
export const mostFor = (look: Look) => (look === 'painterly' ? MAX_SIZE : OLD_SIZE);
export const CABIN = 3; // tiles per wall

export const isPlant = (k: string): k is ValleyArt => (plantArt as readonly string[]).includes(k);
export type ThingKind = 'start' | 'exit' | 'checkpoint' | 'cabin' | PickupKind | ValleyArt | DogKind | LightKind | 'sunbeam' | StoryKind | 'group' | SecretKind | SoundKind | FurnitureKind | FloraId | AirKind;
const isThing = (k: unknown): k is ThingKind => typeof k === 'string' && (['start', 'exit', 'checkpoint', 'cabin', 'sunbeam', 'group'].includes(k) || isPickupKind(k) || isPlant(k) || isDogKind(k) || isLight(k) || isStory(k) || isSecret(k) || isSound(k) || isFurniture(k) || isFlora(k) || isAir(k));
/** What can be inside a building: everything but nature, and what is about getting to another level. */
export const isIndoors = (k: ThingKind) => isFurniture(k) || isPickupKind(k) || isDog(k) || isLight(k) || isSound(k) || (isStory(k) && k !== 'crossing') || k === 'group' || k === 'chest' || k === 'checkpoint' || k === 'start';
export const isDog = (k: ThingKind): k is DogKind => (DOG_KINDS as readonly string[]).includes(k);

/** Something standing on tile (x, y). A cabin's (x, y) is its north corner. */
export interface Thing {
  kind: ThingKind;
  x: number;
  y: number;
  flip?: boolean;
  turn?: number; // Painterly Twilight only: whole degrees round its foot, with the clock (painterly/turn.ts)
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
  dx?: number; // off the grid: world px from the middle of its tile (offGrid.ts)
  dy?: number;
  // Painterly Twilight only (painterly/):
  made?: number; // the grove that grew it; a plant changed by hand has none
  says?: string; // what is written on it, when it can be read
  locked?: boolean; // a plant that growing again leaves alone
  air?: Partial<AirLook>; // light or air in one place: what is not as usual about it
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
  groves?: Grove[]; // Painterly Twilight only: areas the nature brush planted
  trails?: Trail[]; // Painterly Twilight only: what the Trail tab made (trails.ts). Never changed, only put another in its place
  limits?: Limit[]; // where the squad can't go, or has to stay (limits.ts). Never changed, only put another in its place
  room?: Room; // set when this is the inside of a building
}

export interface LevelFile {
  format: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32; // the lowest that has everything the level uses, so an older editor refuses it instead of losing it
  name: string;
  look: Look;
  scatter: boolean;
  heights: string[]; // a character of HEIGHTS per tile
  ground: string[]; // . grass, ~ water, = bridge, N or W stairs climbing that way, the letters of SLOPED a slope, o soft land, a space where there is no ground
  path: string[]; // # where dirt lies on a tile's north corner
  floor?: string[]; // another kind of ground on a tile's north corner: d deep, e earth, r rock, w wet (twilight.ts)
  pieces?: Record<string, Piece>; // "x,y" → a look picked by hand
  light?: Partial<LevelLight>; // the time of day, the mist and the mood, when they aren't the usual ones
  weather?: Partial<LevelWeather>;
  sound?: Partial<LevelSound>;
  tall?: string[]; // ^ where tall grass grows
  wild?: Partial<Wild>; // what grows by itself, when it isn't as usual
  snow?: string[]; // how deep snow lies: . as in the whole level, 1 a dusting, 2 snow, 3 deep, 0 always bare
  soil?: string[]; // painterly: the ground on every corner, a row and a column more than there are tiles (painterly/soil.ts)
  sets?: string[]; // painterly: the tilesets it uses by name (painterly/tilesets.ts). A is the first of them in `soil`, `walls` and `steps`
  walls?: string[]; // painterly: which one the sides of a tile are drawn with
  steps?: string[]; // painterly: and which one its stairs are
  keep?: string[]; // painterly: # where nothing may grow
  groves?: GroveFile[]; // painterly: what the nature brush planted
  trails?: TrailFile[]; // painterly: the trails that can be worked on again
  limits?: LimitFile[];
  things: ThingFile[];
  plants?: PlantRows; // format 20: plants that have nothing of their own, which are not among the things then
}
export type ThingFile = Omit<Thing, 'inside' | 'place'> & { inside?: RoomFile };

/** Slopes in the rows of the ground: a steep one, and the two halves of a gentle one. */
const SLOPED: Record<string, Required<Pick<IsoTile, 'ramp' | 'slope'>>> = Object.fromEntries((['N', 'E', 'S', 'W'] as const).flatMap((ramp, i) => [
  ...(ramp === 'N' || ramp === 'W' ? [[ramp.toLowerCase(), { ramp, slope: 'steep' }]] : []), ['ABCD'[i], { ramp, slope: 'low' }], ['abcd'[i], { ramp, slope: 'high' }]]));
const SLOPES = new Map(Object.entries(SLOPED).map(([c, t]) => [shapeOf(t as IsoTile), c]));
const letter = (t: IsoTile) => (isHole(t) ? ' ' : t.soft ? 'o' : t.slope ? SLOPES.get(shapeOf(t))! : t.ramp ? t.ramp : t.water ? '~' : t.ground === 'bridge' ? '=' : '.');
export function makeTile(h: number, c: string): IsoTile | undefined {
  if (c === '.') return { h, ground: 'grass' };
  if (c === 'o') return { h, ground: 'grass', soft: true };
  if (c === '~') return { h, ground: 'water', water: true };
  if (c === ' ') return { h: 0, ground: HOLE };
  if (c === '=') return { h, ground: 'bridge' };
  if (c === 'N' || c === 'W') return { h, ground: 'stairs', ramp: c };
  if (Object.hasOwn(SLOPED, c)) return { h, ground: 'grass', ...SLOPED[c] };
}

/** A light's own settings, when it has any. */
function lampField(t: Thing): Pick<Thing, 'lamp'> { const lamp = isLight(t.kind) ? writeLamp(t.lamp) : undefined; return lamp ? { lamp } : {}; }
/** A placed sound's own settings, when it has any. */
function voiceField(t: Thing): Pick<Thing, 'voice'> { const voice = isSound(t.kind) ? writeVoice(t.kind, t.voice) : undefined; return voice ? { voice } : {}; }
/** A plant's own look, when it has one. */
function plantField(t: Thing): Pick<Thing, 'plant'> { const plant = isPlant(t.kind) ? writePlant(t.plant) : undefined; return plant ? { plant } : {}; }

/** Where it stands off the grid, and what a plant or light of the Painterly Twilight has of its own. */
function ownFields(t: Thing): Partial<Thing> {
  if (!hasOffset(t.kind)) return {};
  const plant = isFlora(t.kind), dx = onTile(t.dx), dy = onTile(t.dy);
  const look = isAir(t.kind) ? writeAir(t.kind, t.air) : undefined;
  return { ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(plant && readTurn(t.turn) ? { turn: readTurn(t.turn) } : {}), ...(plant && Number.isInteger(t.made) ? { made: t.made } : {}), ...(plant && t.locked ? { locked: true } : {}), ...(plant && typeof t.says === 'string' && t.says.trim() ? { says: t.says.slice(0, WORDS) } : {}), ...(look ? { air: look } : {}) };
}

/** A thing with every field checked and in a fixed order. For reading a file and for writing one. */
const plain = (t: Omit<Thing, 'inside'>, grid: IsoGrid): Omit<Thing, 'inside'> => ({ kind: t.kind, x: t.x, y: t.y, ...(t.flip ? { flip: true } : {}), ...lampField(t), ...voiceField(t), ...plantField(t), ...storyFields(t), ...enemyFields(t, grid), ...secretFields(t), ...ownFields(t) });
/** It stands where an editor from before format 13 would not put it. */
function freely(t: Thing): boolean {
  const { x, y } = offOf(t), most = isPlant(t.kind) ? farthest(t.kind) : isFlora(t.kind) ? roam(flora(t.kind)) : isAir(t.kind) ? 7 : 0;
  return Math.max(Math.abs(x), Math.abs(y)) > most || !!t.inside?.things.some(freely);
}
const leans = (t: Thing): boolean => (isFlora(t.kind) && !!readTurn(t.turn)) || !!t.inside?.things.some(leans);
/** A dog that looks somewhere, here or inside a building. */
const watches = (t: Pick<Thing, 'dog'> & { inside?: { things: Thing[] } }): boolean => !!t.dog?.cone || !!t.inside?.things.some(watches);
const writeInside = ({ grid, things, room }: Level): RoomFile => ({ ...(room!.look !== 'wood' ? { look: room!.look } : {}), ...(room!.light !== 'bright' ? { light: room!.light } : {}), floor: writeFloor(grid), things: things.map((t) => plain(t, grid)) });

/** One thing, as it is in a level file. */
export const writeThing = (t: Thing, grid: IsoGrid): ThingFile => ({ ...plain(t, grid), ...(t.kind === 'cabin' && t.inside ? { inside: writeInside(t.inside) } : {}) });
export const readThing = (t: ThingFile, grid: IsoGrid): Thing => ({ ...plain(t, grid), ...(t.kind === 'cabin' && t.inside ? { inside: readInside(t.inside) } : {}) });

function* painterlyRows(l: Level, rows: (f: (t: IsoTile) => string) => Slices<string[]>, sets: string[]): Slices<Pick<LevelFile, 'soil' | 'sets' | 'walls' | 'steps' | 'keep' | 'groves'>> {
  const keep = l.grid.tiles.some((t) => t.keep) ? yield* rows((t) => (t.keep ? '#' : '.')) : undefined, groves: GroveFile[] = [];
  for (const g of l.groves ?? []) if (g.cells.length) groves.push(writeGrove(g, l.grid.w)), yield;
  const soil = writeSoil(l.grid, sets) ?? writeSoil({ ...l.grid, soil: newSoil(l.grid.w, l.grid.h) }, sets);
  const by = function* (k: 'wall' | 'steps') { return l.grid.tiles.some((t) => t[k]) ? yield* rows((t) => (t[k] ? letterOf(t[k], sets) : '.')) : undefined; }, walls = yield* by('wall'), steps = yield* by('steps');
  return { soil, ...(sets.length ? { sets } : {}), ...(walls ? { walls } : {}), ...(steps ? { steps } : {}), ...(keep ? { keep } : {}), ...(groves.length ? { groves } : {}) };
}

export const writeLevel = (l: Level): LevelFile => finish(writeSteps(l));
/** The same a little at a time: a gigantic level takes longer than a picture may. It must not change meanwhile. */
export function* writeSteps(l: Level): Slices<LevelFile> {
  const { w, h, tiles } = l.grid, pieces: Record<string, Piece> = {}, sets: string[] = [];
  const rows = function* (f: (t: IsoTile) => string | number): Slices<string[]> { const out: string[] = []; for (let y = 0; y < h; y++) { out.push(tiles.slice(y * w, (y + 1) * w).map(f).join('')); if (y % 64 === 63) yield; } return out; };
  tiles.forEach((t, i) => t.piece && (pieces[`${i % w},${Math.floor(i / w)}`] = t.piece));
  // What came after format 1. Each feature's own file says what to write, or undefined when the level doesn't use it.
  const light = writeLight(l.light), snow = writeSnow(l.grid), weather = writeWeather(l.weather), tall = writeTall(l.grid), wild = writeWild(l.wild), sound = writeSound(l.sound), floor = writeFloors(l.grid), limits = writeLimits(l.limits), trails = l.look === 'painterly' ? writeTrails(l.trails, l.grid, (t) => writeThing(t, l.grid), sets) : undefined;
  yield;
  const later = { ...(light ? { light } : {}), ...(weather ? { weather } : {}), ...(snow ? { snow } : {}) };
  const second = Object.keys(later).length > 0 || l.things.some((t) => isLight(t.kind) || isStory(t.kind));
  const third = !!weather || newLight(light) || l.things.some((t) => t.kind === 'sunbeam' || lampField(t).lamp);
  const big = Math.max(w, h) > WRITTEN_OUT ? yield* packPlants(l.things, h) : undefined;
  const things = (big?.rest ?? l.things).map((t) => writeThing(t, l.grid));
  const fifth = things.some((t) => t.dog || t.group || t.scene?.start === 'beaten');
  const sixth = things.some((t) => isSecret(t.kind) || t.scene?.start === 'treats');
  const seventh = !!sound || things.some((t) => isSound(t.kind));
  const eleventh = things.some((t) => t.plant?.x || t.plant?.y);
  const tenth = l.look === 'twilight' || !!floor || things.some((t) => isTwilightOnly(t.kind));
  const ninth = things.some((t) => t.inside) || things.filter((t) => t.kind === 'cabin').length > 1;
  const eighth = !!wild || things.some((t) => t.plant);
  yield;
  const heights = yield* rows((t) => HEIGHTS[t.h]), ground = yield* rows(letter), path = yield* rows((t) => (t.path ? '#' : '.')), own = l.look === 'painterly' ? yield* painterlyRows(l, rows, sets) : {};
  const file: LevelFile = {
    format: weather?.ice || (snow && tiles.some((t) => t.water && t.snow !== undefined)) ? 32 : weather?.rain === 'blizzard' || weather?.drift !== undefined || weather?.builds ? 31 : weather?.snow || weather?.line || (snow && l.look === 'painterly') ? 30 : tiles.some((t) => t.soft) ? 29 : things.some(watches) ? 28 : tiles.some((t) => t.h > OLD_HEIGHT) ? 27 : sets.length || tiles.some((t) => t.slope) ? 26 : limits?.some((a) => a.stay) ? 25 : things.some(anySize) ? 24 : trails ? 23 : limits ? 22 : tiles.some(isHole) ? 21 : big ? 20 : Math.max(w, h) > OLD_SIZE ? 19 : weather?.leaves ? 18 : l.things.some(leans) ? 17 : things.some((t) => t.says) ? 16 : things.some((t) => isLib(t.kind)) ? 15 : weather?.puddles ? 14 : l.things.some(freely) ? 13 : l.look === 'painterly' ? 12 : eleventh ? 11 : tenth ? 10 : ninth ? 9 : eighth ? 8 : seventh ? 7 : sixth ? 6 : fifth ? 5 : tall ? 4 : third ? 3 : second ? 2 : 1, name: l.name, look: l.look, scatter: l.scatter,
    heights, ground, path,
    ...(floor ? { floor } : {}),
    ...(Object.keys(pieces).length ? { pieces } : {}),
    ...later,
    ...(tall ? { tall } : {}),
    ...(wild ? { wild } : {}),
    ...(sound ? { sound } : {}),
    ...own,
    ...(trails ? { trails } : {}),
    ...(limits ? { limits } : {}),
    things,
  };
  if (!big) return file;
  for (const k of ROWS) if (file[k]) (file[k] = packRows(file[k])), yield;
  return { ...file, ...(file.groves ? { groves: file.groves.map((g) => ({ ...g, rows: packRows(g.rows) })) } : {}), plants: big.plants };
}
/** What there is a row of for every row of tiles. */
const ROWS = ['heights', 'ground', 'path', 'floor', 'tall', 'snow', 'soil', 'walls', 'steps', 'keep'] as const;
/** A short file as if it was written out, but for its plants. */
function spread(f: LevelFile): LevelFile {
  const out = { ...f };
  for (const k of ROWS) if (f[k]) out[k] = unpackRows(f[k])!;
  if (Array.isArray(f.groves)) out.groves = f.groves.map((g) => ({ ...g, rows: unpackRows(g?.rows)! }));
  return out;
}

function readThings(list: unknown, grid: IsoGrid, plants: Thing[], fits: (t: ThingFile) => boolean): Thing[] {
  const things = (Array.isArray(list) ? (list as ThingFile[]) : []).map((t): Thing => {
    if (!isThing(t?.kind) || !fits(t) || !Number.isInteger(t.x) || !Number.isInteger(t.y) || !tileAt(grid, t.x, t.y)) throw new Error(`This level has something unknown in it: ${JSON.stringify(t)}`);
    return readThing(t, grid);
  });
  tidyStory(things);
  return plants.length ? plants.concat(things) : things;
}
function readInside(f: RoomFile): Level {
  const grid = readFloor(f.floor), l = roomLevel(readRoom(f), grid, readThings(f.things, grid, [], (t) => isIndoors(t.kind)));
  tidyRoom(l);
  return l;
}

/** Reads a level file, and says what is wrong if it isn't one. `least`, `most`: tiles a side; a copied area may be smaller. */
export function readLevel(data: unknown, least = MIN_SIZE, most = MAX_SIZE): Level {
  let f = data as LevelFile;
  if (!f || typeof f !== 'object' || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32].includes(f.format)) throw new Error('This is not a Crazy Squad level, or it comes from a newer editor.');
  if (f.look !== undefined && !LOOKS.includes(f.look)) throw new Error('This level has a look that this editor doesn\'t know. It comes from a newer one.');
  if (f.format >= 20) f = spread(f);
  const h = f.heights?.length, w = f.heights?.[0]?.length;
  const block = (rows: unknown) => Array.isArray(rows) && rows.length === h && rows.every((r) => typeof r === 'string' && r.length === w);
  if (!(w >= least && w <= most && h >= least && h <= most) || ![f.heights, f.ground, f.path].every(block)) throw new Error('The rows of this level have the wrong size.');
  const tiles = Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w), high = HEIGHTS.indexOf(f.heights[y][x]);
    const t = high < 0 ? undefined : makeTile(high, f.ground[y][x]);
    if (!t) throw new Error(`Tile ${x},${y} of this level can't be read.`);
    if (f.path[y][x] === '#') t.path = true;
    const piece = f.pieces?.[`${x},${y}`];
    if (typeof piece === 'string' && (/^p\d+$/.test(piece) && +piece.slice(1) < 16 || /^s\d+$/.test(piece) && +piece.slice(1) < 512)) t.piece = piece;
    return t;
  });
  const grid: IsoGrid = { w, h, tiles }, painterly = f.look === 'painterly', sets = painterly ? readNames(f.sets) : [];
  if (painterly) {
    grid.soil = readSoil(grid, f.soil, sets);
    for (const [k, rows] of [['wall', f.walls], ['steps', f.steps]] as const) if (block(rows)) tiles.forEach((t, i) => { const id = namedBy(rows![Math.floor(i / w)][i % w], sets); if (id) t[k] = id; });
    if (block(f.keep)) tiles.forEach((t, i) => { if (f.keep![Math.floor(i / w)][i % w] === '#') t.keep = true; });
  }
  readSnow(grid, f.snow);
  readTall(grid, f.tall);
  readFloors(grid, f.floor);
  const things = readThings(f.things, grid, painterly ? unpackPlants(f.plants, w, h) : [], (t) => !isFurniture(t.kind) && (painterly || !(isFlora(t.kind) || isAir(t.kind))));
  const groves = painterly && Array.isArray(f.groves) ? f.groves.flatMap((g) => readGrove(g, grid) ?? []) : [];
  const limits = readLimits(f.limits), trails = painterly ? readTrails(f.trails, grid, (t) => readThing(t, grid), sets) : undefined;
  return { name: String(f.name || 'Untitled').slice(0, 40), look: f.look ?? 'valley', ...(groves.length ? { groves } : {}), ...(trails ? { trails } : {}), ...(limits ? { limits } : {}), scatter: f.scatter !== false, wild: readWild(f.wild), light: readLight(f.light), weather: readWeather(f.weather), sound: readSound(f.sound), grid, things };
}

/** A cabin's tiles, rounded one way or the other where it stands on part of them. */
function cabinTiles(t: Thing, first: (n: number) => number, end: (n: number) => number): [number, number][] {
  const c = cornerOf(t), out: [number, number][] = [];
  for (let y = first(c.y); y < end(c.y + CABIN); y++) for (let x = first(c.x); x < end(c.x + CABIN); x++) out.push([x, y]);
  return out;
}
/** Something of the library that takes up ground of its own. A trunk or a tuft only has its tile. */
export const isWide = (k: string) => isLib(k) && !!flora(k).wide;
/** The tiles a thing covers, also those it only stands on in part. */
export const footprint = (t: Thing): [number, number][] =>
  t.kind === 'cabin' ? cabinTiles(t, Math.floor, Math.ceil)
    : isWide(t.kind) ? touched(placed(flora(t.kind as FloraId), t).blockers).map(({ x, y }): [number, number] => [x, y])
    : isFurniture(t.kind) ? Array.from({ length: sizeOf(t)[0] * sizeOf(t)[1] }, (_, i) => [t.x + (i % sizeOf(t)[0]), t.y + Math.floor(i / sizeOf(t)[0])]) : [[t.x, t.y]];

/** The terrain with closed walls where cabins and furniture stand, as the game walks it. */
export function walls(l: Level): IsoGrid {
  const grid = { ...l.grid, tiles: l.grid.tiles.map((t) => ({ ...t })) };
  for (const c of l.things) {
    if (c.kind !== 'cabin' && !isSolid(c.kind)) continue;
    for (const [x, y] of footprint(c)) { const t = tileAt(grid, x, y); if (t) t.built = true; }
    // The rest of a cabin off the grid is closed by its walls (cabin.ts, cabinRing).
    for (const [x, y] of c.kind === 'cabin' ? cabinTiles(c, Math.ceil, Math.floor) : footprint(c)) { const t = tileAt(grid, x, y); if (t) (t.gate = true), delete t.built; }
  }
  if (grid.soil) freezeOver(grid, l.weather.ice);
  return grid;
}

/** A thing's id in a run: by place, so the treats someone has found stay found when the level around them changes. */
export const placeId = (t: Thing) => t.place ?? (t.x < OLD_SIZE && t.y < OLD_SIZE ? t.y * OLD_SIZE + t.x + 1 : t.x < 128 && t.y < 128 ? FAR + t.y * 128 + t.x : 2 * FAR + t.y * 4096 + t.x);
/** Where a level is bigger than levels used to be, places have numbers of their own, far above the others and those in buildings (rooms.ts). */
const FAR = 2 ** 26;

/** What is heard from a sound that was placed, or from art that has one. */
export function soundFrom(t: Thing): Source | undefined {
  if (isSound(t.kind)) { const { x, y } = cornerOf(t); return { loop: loopOf(t.kind), x: x + 0.5, y: y + 0.5, ...readVoice(t.kind, t.voice) }; }
  const heard = isFlora(t.kind) && FLORA.get(t.kind)?.card?.sound, at = heard && spotOf(t);
  return heard && at ? { ...heard, x: at.x / TILE, y: at.y / TILE } : undefined;
}

/** The level as the game plays it. */
export function toIsoLevel(from: Level): IsoLevel {
  const { level: l, rooms } = wholeWorld(from, placeId);
  const grid = walls(l), yard = rooms.length ? { ...from.grid, tiles: from.grid.tiles.map((_, i) => tileAt(grid, i % from.grid.w, Math.floor(i / from.grid.w))!) } : grid, mid = (n: number) => n * TILE + TILE / 2;
  // Playing from inside a building, the editor puts a start there.
  const start = l.things.filter((t) => t.kind === 'start').pop() ?? { x: grid.w >> 1, y: grid.h >> 1 };
  const zones: Zone[] = [], pickups: NonNullable<IsoLevel['run']>['pickups'] = [], dogs: IsoLevel['dogs'] = [], plants: NonNullable<IsoLevel['plants']> = [], lights: NonNullable<IsoLevel['lights']> = [], beams: NonNullable<IsoLevel['beams']> = [], flora: NonNullable<IsoLevel['flora']> = [], air: NonNullable<IsoLevel['air']> = [], sounds: NonNullable<IsoLevel['sounds']> = [];
  for (const t of l.things) {
    const id = placeId(t), at = cornerOf(t), box = { x: t.x * TILE, y: t.y * TILE, w: TILE, h: TILE, props: {} };
    if (t.kind === 'exit') zones.push({ id, kind: 'LevelExit', ...box });
    else if (t.kind === 'checkpoint') zones.push({ id, kind: 'Checkpoint', ...box });
    else if (isPickupKind(t.kind)) pickups.push({ id, kind: t.kind, ...spotOf(t) });
    else if (isDog(t.kind)) dogs.push({ kind: t.kind, tx: t.x, ty: t.y, ...t.dog });
    else if (isPlant(t.kind)) plants.push({ kind: t.kind, tx: t.x, ty: t.y, flip: t.flip, ...(t.plant ? { look: t.plant } : {}) });
    else if (isLight(t.kind)) lights.push({ kind: t.kind, tx: at.x, ty: at.y, ...(t.lamp ? { look: t.lamp } : {}) });
    else if (isFlora(t.kind)) {
      flora.push({ kind: t.kind, x: t.x, y: t.y, dx: t.dx ?? 0, dy: t.dy ?? 0, flip: !!t.flip, ...(readTurn(t.turn) ? { turn: readTurn(t.turn) } : {}), ...(t.says ? { says: t.says } : {}) });
      const heard = soundFrom(t);
      if (heard) sounds.push({ ...heard, of: flora.length - 1 });
    }
    else if (isAir(t.kind)) air.push({ kind: t.kind, tx: t.x, ty: t.y, dx: t.dx ?? 0, dy: t.dy ?? 0, look: readAir(t.kind, t.air) });
    else if (t.kind === 'sunbeam') beams.push({ tx: at.x, ty: at.y });
    else if (isSound(t.kind)) sounds.push(soundFrom(t)!);
  }
  const homes = l.things.filter((t) => t.kind === 'cabin'), story = storyRun(l.things, placeId);
  zones.push(...story.zones);
  return { name: l.name, look: l.look, light: l.light, weather: l.weather, sound: l.sound, sounds, lights, beams, secrets: secretSpots(l.grid, l.things, placeId), grid, spawn: { x: mid(start.x), y: mid(start.y) }, dogs, trees: [], plants, flora, air, scatter: l.scatter, wild: l.wild, falls: findFalls(yard), limits: from.limits, run: { zones, pickups, story: story.story, groups: groupRuns(l.things, placeId) }, cabins: homes.map(cornerOf), rooms, yard };
}

/** A new level in the Painterly Twilight: forest grass, in the light that look was approved in. */
export function newPainterly(name: string, size = 32): Level {
  const l = newLevel(name, size);
  return { ...l, look: 'painterly', scatter: false, light: PAINTERLY_LIGHT(DEFAULT_LIGHT), weather: { ...DEFAULT_SKY, rain: 'clear' }, grid: { ...l.grid, soil: newSoil(size, size) } };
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
