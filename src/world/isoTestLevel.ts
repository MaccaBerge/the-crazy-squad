import type { DogKind } from '../dogs/dogs';
// The isometric test level (?map=iso): terraces with stairs, a pond spilling over a cliff, a river with a bridge, trees
// on every level. Built in code; levels from the editor are files (levelFile.ts).

import type { Vec } from '../movement';
import type { DogPlan, GroupRun } from './enemies';
import type { IsoGrid, IsoTile } from './iso';
import { TILE } from './constants';
import type { TreeName } from '../nature/treeTypes';
import type { Limit } from './limits';
import type { LevelSound, Source } from './levelSound';
import type { LevelWeather } from './levelWeather';
import type { LampLook, LevelLight, LightKind } from './lighting';
import type { AirKind, AirLook } from './painterly/air';
import type { Sprout } from './painterly/groves';
import type { PickupKind } from './pickups';
import type { RoomSpot } from './rooms';
import type { PlantLook, Wild } from './plants';
import type { SecretSpot } from './secrets';
import type { StoryRun } from './story';
import type { Fall } from './tileLook';
import type { ValleyArt } from './valleyNature';
import type { Zone } from './zones';

export interface IsoLevel {
  name: string;
  look?: 'valley' | 'summer' | 'twilight' | 'painterly'; // the art set
  // Lights, sunbeams and cabins that stand off the grid have a fraction in their tile (offGrid.ts).
  cabins?: Vec[]; // north corners in tiles, three tiles per wall
  grid: IsoGrid; // everything there is to walk on
  yard?: IsoGrid; // the part of it that is out of doors, sharing its tiles; unset: all of it
  rooms?: RoomSpot[]; // the insides of buildings

  spawn: Vec; // world px
  dogs: ({ kind: DogKind; tx: number; ty: number } & DogPlan)[];
  trees: { name: TreeName; tx: number; ty: number }[];
  plants?: { kind: ValleyArt; tx: number; ty: number; flip?: boolean; look?: Partial<PlantLook> }[]; // placed in the level editor
  light?: LevelLight; // unset: lighting.ts's DEFAULT_LIGHT
  weather?: LevelWeather; // unset: levelWeather.ts's DEFAULT_SKY
  sound?: LevelSound; // unset: levelSound.ts's DEFAULT_SOUND
  sounds?: Source[]; // placed in the level editor
  lights?: { kind: LightKind; tx: number; ty: number; look?: Partial<LampLook> }[];
  beams?: { tx: number; ty: number }[]; // where sunbeams fall; none: the usual few (valleyLight.ts)
  secrets?: SecretSpot[];
  flora?: Sprout[]; // Painterly Twilight: plants, stones and dead wood
  air?: { kind: AirKind; tx: number; ty: number; dx: number; dy: number; look: AirLook }[]; // and light and air in one place
  scatter: boolean; // wild plants grow along banks, paths and cliffs on their own
  wild?: Wild; // how much of that, and of the tufts in the grass; unset: plants.ts's DEFAULT_WILD
  limits?: Limit[]; // no-go areas
  falls: Fall[]; // cliff faces that carry a waterfall
  run?: { zones: Zone[]; pickups: { id: number; kind: PickupKind; x: number; y: number }[]; story?: StoryRun; groups?: GroupRun[] }; // unset: isoRun.ts
}

const W = 32, H = 32;

export function isoTestLevel() {
  const tiles: IsoTile[] = [];
  const river = (y: number) => 19 + Math.round(Math.sin(y / 4) * 1.5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let h = 0;
    if (x < 14 && y < 14 && x + y < 26) h = 1; // the first terrace, its corner cut so it isn't a plain square
    if (x < 8 && y < 9) h = 2;
    if (x < 4 && y < 4) h = 3; // a lookout
    const rx = river(y);
    const t: IsoTile = { h, ground: h >= 3 ? 'rock' : 'grass' };
    if (x === rx || x === rx + 1) Object.assign(t, y === 20 ? { ground: 'bridge' } : { ground: 'water', water: true });
    else if (h === 0 && (x === rx - 1 || x === rx + 2)) t.ground = 'sand';
    tiles.push(t);
  }
  const at = (x: number, y: number) => tiles[y * W + x];
  // A pond on the first terrace that spills over its south cliff into a pool.
  for (const [x, y] of [[10, 10], [11, 10], [10, 11], [11, 11], [12, 11], [11, 12], [12, 12], [11, 13], [12, 13], [11, 14], [12, 14], [11, 15], [12, 15], [10, 15]])
    Object.assign(at(x, y), { ground: 'water', water: true });
  // Stairs: ground to the first terrace, first to second, second to the lookout.
  Object.assign(at(8, 14), { ramp: 'N', ground: 'stairs' });
  Object.assign(at(8, 5), { ramp: 'W', ground: 'stairs' });
  Object.assign(at(4, 2), { ramp: 'W', ground: 'stairs' });
  // A path from the spawn to the first stairs and over the bridge.
  for (let x = 9; x <= 26; x++) if (!at(x, 20).water && at(x, 20).ground !== 'bridge') at(x, 20).ground = 'path';
  for (let y = 15; y <= 20; y++) at(8, y).ground = 'path';
  // Show the turn onto the low end of each west-facing stair. Continuing
  // straight from the first flight runs into the closed side of the second.
  for (let y = 10; y <= 13; y++) at(8, y).ground = 'path';
  for (let y = 5; y <= 10; y++) at(9, y).ground = 'path';
  for (let x = 5; x <= 7; x++) at(x, 5).ground = 'path';
  for (let y = 2; y < 5; y++) at(5, y).ground = 'path';

  // The east-bank cabin uses the same solid cells as a closed gate.
  const cabin = { x: 23, y: 13 };
  for (let y = cabin.y; y < cabin.y + 3; y++)
    for (let x = cabin.x; x < cabin.x + 3; x++) at(x,y).gate = true;
  for (let y = cabin.y + 1; y < 20; y++) at(cabin.x + 3,y).ground = 'path';

  const trees: IsoLevel['trees'] = [
    { name: 'spreading-oak', tx: 24, ty: 9 },
    { name: 'young-oak', tx: 13, ty: 24 },
    { name: 'slender-tree', tx: 5, ty: 12 },
    { name: 'small-pine', tx: 2, ty: 7 },
    { name: 'small-pine', tx: 6, ty: 1 },
    { name: 'gnarled', tx: 27, ty: 26 },
    { name: 'slender-tree', tx: 16, ty: 14 },
    { name: 'small-pine', tx: 14, ty: 11 },
    { name: 'small-pine', tx: 6, ty: 15 },
    { name: 'small-pine', tx: 10, ty: 23 },
    { name: 'slender-tree', tx: 16, ty: 24 },
    { name: 'small-pine', tx: 21, ty: 16 },
    { name: 'small-pine', tx: 24, ty: 17 },
    { name: 'small-pine', tx: 21, ty: 26 },
    { name: 'slender-tree', tx: 8, ty: 8 },
    { name: 'round-bush', tx: 10, ty: 17 },
    { name: 'berry-bush', tx: 23, ty: 22 },
    { name: 'flowering-bush', tx: 3, ty: 10 },
    { name: 'young-oak', tx: 28, ty: 4 },
    { name: 'round-bush', tx: 12, ty: 6 },
  ];
  // Tall grass on both sides of the way up the first stairs.
  for (let y = 11; y <= 19; y++) for (const x of [7, 9])
    if (y !== 14 && at(x, y).ground === 'grass' && !trees.some((t) => t.tx === x && t.ty === y)) at(x, y).tall = true;
  // Leave the spawn safe. One guard on the terrace and a pair across the bridge.
  const dogs: IsoLevel['dogs'] = [
    { kind: 'k9-cop', tx: 8, ty: 12 },
    { kind: 'bruiser', tx: 23, ty: 20 },
    { kind: 'k9-cop', tx: 25, ty: 18 },
  ];
  // Lamplight for the evening: the way over the bridge and up to the cabin, and a fire by the start.
  const lights: IsoLevel['lights'] = [
    { kind: 'campfire', tx: 15, ty: 25 },
    { kind: 'lantern', tx: 16, ty: 19 },
    { kind: 'lantern', tx: 27, ty: 17 },
    { kind: 'lantern', tx: 9, ty: 16 },
  ];
  return { name: 'Terrace Trail', lights, scatter: true, cabins: [cabin], dogs, grid: { w: W, h: H, tiles }, spawn: { x: 14 * TILE + 8, y: 22 * TILE + 8 }, trees, falls: [{ x: 11, y: 13 }, { x: 12, y: 13 }] } satisfies IsoLevel;
}
