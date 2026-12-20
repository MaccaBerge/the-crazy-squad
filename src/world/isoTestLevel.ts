// The isometric test level (?map=iso): terraces with stairs, a pond spilling over a cliff, a river with a bridge, trees
// on every level. Built from code until the level editor exists (docs/isometric-blueprint.md, phase 1).

import type { Vec } from '../movement';
import type { IsoGrid, IsoTile } from './iso';
import { TILE } from './constants';
import type { TreeName } from '../nature/treeTypes';

export interface IsoLevel {
  grid: IsoGrid;
  spawn: Vec; // world px
  trees: { name: TreeName; tx: number; ty: number }[];
  falls: Vec[]; // tiles whose south cliff face carries a waterfall
}

const W = 32, H = 32;

export function isoTestLevel(): IsoLevel {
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
  for (let x = 4; x <= 8; x++) at(x, 4).ground = 'path';

  const trees: IsoLevel['trees'] = [
    { name: 'spreading-oak', tx: 24, ty: 9 },
    { name: 'young-oak', tx: 13, ty: 24 },
    { name: 'slender-tree', tx: 5, ty: 12 },
    { name: 'small-pine', tx: 2, ty: 7 },
    { name: 'small-pine', tx: 6, ty: 1 },
    { name: 'gnarled', tx: 27, ty: 26 },
    { name: 'autumn-maple', tx: 15, ty: 15 },
    { name: 'round-bush', tx: 10, ty: 17 },
    { name: 'berry-bush', tx: 23, ty: 22 },
    { name: 'flowering-bush', tx: 3, ty: 10 },
    { name: 'young-oak', tx: 28, ty: 4 },
    { name: 'round-bush', tx: 12, ty: 6 },
  ];
  return { grid: { w: W, h: H, tiles }, spawn: { x: 14 * TILE + 8, y: 22 * TILE + 8 }, trees, falls: [{ x: 11, y: 13 }, { x: 12, y: 13 }] };
}
