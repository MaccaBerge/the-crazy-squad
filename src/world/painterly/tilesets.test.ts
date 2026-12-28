import { expect, it } from 'vitest';
import { newPainterly, readLevel, writeLevel } from '../levelFile';
import { pack, unpack } from '../../../server/pack';
import { landOf } from './slabs';
import { addTileset, groundNumber, layersAt, likeOf, readTileset, tileset, wallAt } from './tilesets';

const wall = { id: 'test-wall', name: 'Test wall', kind: 'wall', size: [128, 80], top: 1, middle: 2, foot: 1, single: true };
const ground = { id: 'test-ground', name: 'Test ground', kind: 'ground', size: [128, 72], like: 'trail', lip: 8 };
const add = (d: unknown) => addTileset(readTileset(d, 'x.png').set!);

it('says what is wrong with a tileset, and takes the sizes that were agreed on', () => {
  expect([wall, ground, { id: 'test-stairs', name: 'S', kind: 'stairs', size: [32, 32] }].flatMap((d) => readTileset(d, '').faults)).toEqual([]);
  for (const bad of [null, {}, { ...wall, size: [128, 64] }, { ...wall, id: 'Bad Id' }, { ...ground, like: 'moon' }, { ...ground, id: 'trail' }, { ...wall, size: [100, 80] }, { ...ground, size: [128, 70] }]) expect(readTileset(bad, '').faults.length).toBeGreaterThan(0);
});
it('a wall has its edge at the top, its foot at the bottom and the rest between, however high', () => {
  const s = add(wall), rows = (high: number) => Array.from({ length: high }, (_, d) => (wallAt(s, 0, d, high - 1 - d).sy - s.y) / 32);
  expect([rows(1), rows(2), rows(3), rows(5)]).toEqual([[4], [0, 3], [0, 1, 3], [0, 1, 2, 1, 3]]);
});
it('every ground meets every other, with nothing bare between them', () => {
  add(ground), add({ ...ground, id: 'test-other' });
  const a = groundNumber('test-ground'), b = groundNumber('test-other');
  expect(likeOf(a)).toBe(3);
  expect(layersAt([0, 1, 2, 3], 0, 0)).toEqual({ base: [0, 1, 2, 3], over: [] });
  const one = layersAt([0, a, a, 0], 0, 0), two = layersAt([a, b, b, a], 0, 0);
  expect([one.base, one.over.map((o) => o.mask)]).toEqual([[0, 0, 0, 0], [6]]);
  expect(two.over.map((o) => o.mask)).toEqual([15, 6]);
});
it('a level keeps its tilesets, also one this version has not got, and packs as before', async () => {
  const l = newPainterly('x', 12), g = l.grid;
  (g.tiles[14].h = 2), (g.tiles[14].wall = 'test-wall'), (g.tiles[15].wall = 'not-here'), g.soil!.fill(groundNumber('test-ground'), 0, 30), (g.soil![40] = groundNumber('not-here-either'));
  const text = JSON.stringify(writeLevel(l)), back = readLevel(JSON.parse(text));
  expect(back.grid).toEqual(g);
  expect(JSON.stringify(writeLevel(back))).toBe(text);
  expect(unpack(await pack(text))).toBe(text);
  expect([tileset('not-here', 'wall'), landOf(g).length > 144]).toEqual([undefined, true]);
});
