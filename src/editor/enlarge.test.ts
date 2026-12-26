import { beforeEach, expect, test } from 'vitest';
import { tileAt } from '../world/iso';
import { MAX_SIZE, newLevel, newPainterly, placeId, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { roomPlace } from '../world/rooms';
import { soilAt } from '../world/painterly/soil';
import { cut, enlarge, losses, resize, roomFor, SIDES, spare } from './enlarge';
import { gameLevel } from './store';

let l: Level; // 12 × 12 grass, the squad starts at 6,6
beforeEach(() => { l = newPainterly('x', 12); });
const at = (x: number, y: number) => tileAt(l.grid, x, y)!;
const water = (x: number, y: number, ground: 'water' | 'bridge' = 'water') => Object.assign(at(x, y), { ground, water: ground === 'water' });
const again = () => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));

test.each(SIDES)('%s: every tile, corner and thing is still there, and the level can be saved', async (side) => {
  const file = () => gameLevel('twilight-crossing'), was = await file(), dx = side === 'W' ? 8 : 0, dy = side === 'N' ? 8 : 0;
  l = await file();
  expect(enlarge(l, side, 8)).toBe(8);
  expect([l.grid.w, l.grid.h]).toEqual(side === 'W' || side === 'E' ? [48, 40] : [40, 48]);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) expect(at(x + dx, y + dy)).toEqual(tileAt(was.grid, x, y));
  for (let y = 0; y <= 40; y++) for (let x = 0; x <= 40; x++) expect(soilAt(l.grid, x + dx, y + dy)).toBe(soilAt(was.grid, x, y));
  expect(l.things.map((t) => [t.kind, t.x - dx, t.y - dy])).toEqual(was.things.map((t) => [t.kind, t.x, t.y]));
  expect(l.groves?.map((g) => g.cells.map((c) => [c % l.grid.w - dx, Math.floor(c / l.grid.w) - dy]))).toEqual(was.groves?.map((g) => g.cells.map((c) => [c % 40, Math.floor(c / 40)])));
  expect(writeLevel(again())).toEqual(writeLevel(l));
});

test('what points at a tile still points at the same one', () => {
  l.things.push({ kind: 'k9-cop', x: 2, y: 3, dog: { walk: [[4, 3]] } }, { kind: 'group', x: 5, y: 5, group: { who: { bruiser: 1 }, start: 'walk', size: 3, from: { x: 1, y: 1 } } }, { kind: 'scene', x: 8, y: 8, scene: { start: 'walk', size: 3, steps: [{ do: 'look', x: 9, y: 9 }] } } as Thing);
  enlarge(l, 'W', 8), enlarge(l, 'N', 4);
  const [, dog, group, scene] = l.things;
  expect([dog.x, dog.y, dog.dog!.walk]).toEqual([10, 7, [[12, 7]]]);
  expect(group.group!.from).toEqual({ x: 9, y: 5 });
  expect(scene.scene!.steps).toEqual([{ do: 'look', x: 17, y: 13 }]);
});

test('hills, rivers and trails run on, a shore along the edge does not', () => {
  for (let y = 0; y < 12; y++) at(11, y).h = y < 3 ? 2 : 0;
  water(11, 6), water(11, 7), (l.grid.soil![9 * 13 + 12] = 3);
  enlarge(l, 'E', 8);
  expect([at(19, 0).h, at(19, 3).h, at(19, 5).water, at(19, 6).water, at(19, 7).water]).toEqual([2, 0, undefined, true, true]);
  expect([soilAt(l.grid, 20, 9), soilAt(l.grid, 20, 10)]).toEqual([3, 0]);
  for (let x = 0; x < 20; x++) water(x, 11), (l.grid.soil![x] = 3);
  enlarge(l, 'S', 8), enlarge(l, 'N', 8);
  expect([at(3, 19 + 8 - 1).ground, soilAt(l.grid, 3, 0), soilAt(l.grid, 3, 8)]).toEqual(['grass', 0, 3]);
});

test('a bridge over a river that leaves becomes more river, one that leads out reaches land, and stairs stay', () => {
  water(11, 3), water(11, 4, 'bridge'), water(11, 5); // out over the edge
  water(11, 8, 'bridge'); // along it
  at(4, 0).h = 1, Object.assign(at(4, 1), { ground: 'stairs', ramp: 'N' });
  enlarge(l, 'E', 8), enlarge(l, 'N', 8);
  expect([at(12, 11).ground, at(12, 12).ground, at(12, 16).ground]).toEqual(['water', 'grass', 'water']);
  expect([at(4, 9).ramp, at(4, 0).h]).toEqual(['N', 1]);
});

test('it stops at the biggest size, and an older editor refuses what it can\'t hold', () => {
  expect(writeLevel(newPainterly('x', 64)).format).toBeLessThan(19);
  l = newPainterly('x', 64);
  enlarge(l, 'E', 8);
  expect(writeLevel(l).format).toBe(19);
  expect(enlarge(l, 'W', 1000)).toBe(MAX_SIZE - 72);
  expect([roomFor(l, 'E'), roomFor(l, 'N'), enlarge(l, 'E', 8)]).toEqual([0, MAX_SIZE - 64, 0]);
  expect(again().grid.w).toBe(MAX_SIZE);
  l = newLevel('older look', 60);
  expect(enlarge(l, 'E', 8)).toBe(4);
});

test.each(SIDES)('%s: land that was added can be cut away again, and the level is what it was', async (side) => {
  const file = () => gameLevel('twilight-crossing'), was = await file();
  l = await file();
  enlarge(l, side, 8), expect(cut(l, side, 8)).toBe(8);
  expect(writeLevel(l)).toEqual(writeLevel(was));
  const gone = losses(l, [side])({ [side]: -5 }), before = l.things.length;
  resize(l, { [side]: -5 });
  expect(before - l.things.length).toBe(gone);
  expect(writeLevel(again())).toEqual(writeLevel(l));
});

test('a cut takes what stands there, also in part, and what pointed at it lets go', () => {
  l.things.push({ kind: 'k9-cop', x: 4, y: 8, dog: { walk: [[1, 8], [5, 8]] } }, { kind: 'lantern', x: 1, y: 9 }, { kind: 'cabin', x: 1, y: 1 }, { kind: 'lantern', x: 9, y: 1 });
  const lost = losses(l, ['W', 'N']);
  expect([lost({}), lost({ W: -2 }), lost({ N: -2 }), lost({ W: -2, N: -2 }), lost({ W: 8, N: 8 })]).toEqual([0, 2, 2, 3, 0]);
  resize(l, { W: -2, N: -2, E: 4 });
  expect([l.grid.w, l.grid.h, l.grid.tiles.length, l.grid.soil!.length]).toEqual([14, 10, 140, 165]);
  expect(l.things.map((t) => [t.kind, t.x, t.y])).toEqual([['start', 4, 4], ['k9-cop', 2, 6]]);
  expect(l.things[1].dog!.walk).toEqual([[3, 6]]);
});

test('a cut stops at the squad and at the smallest size, and stairs to nowhere go', () => {
  expect(SIDES.map((s) => spare(l, s))).toEqual([4, 4, 4, 4]); // 8 is the least
  l = newPainterly('x', 40);
  const { x, y } = l.things[0];
  expect(SIDES.map((s) => spare(l, s))).toEqual([x, y, 39 - y, 39 - x]);
  at(x, 0).h = 1, Object.assign(at(x, 1), { ground: 'stairs', ramp: 'N' });
  expect([cut(l, 'N', 1), at(x, 0).ramp, cut(l, 'W', 1000), l.things[0].x]).toEqual([1, undefined, x, 0]);
});

test('every place in a big level has its own number, and places from before keep theirs', () => {
  const place = (x: number, y: number) => placeId({ kind: 'treat', x, y }), all = new Set<number>();
  for (let y = 0; y < MAX_SIZE; y++) for (let x = 0; x < MAX_SIZE; x++) all.add(place(x, y));
  expect(all.size).toBe(MAX_SIZE ** 2);
  expect([place(0, 0), place(63, 0), place(0, 1), place(63, 63)]).toEqual([1, 64, 65, 4096]);
  for (const home of [place(1, 1), place(63, 63), place(64, 0), place(127, 127)]) for (const t of [{ x: 0, y: 0 }, { x: 11, y: 11 }]) { const n = roomPlace(home, t); expect(all.has(n) || !Number.isSafeInteger(n)).toBe(false); }
});
