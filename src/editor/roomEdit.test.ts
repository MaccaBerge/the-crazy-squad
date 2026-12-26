import { beforeEach, expect, test } from 'vitest';
import { newLevel, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { hasFloor, newRoom } from '../world/rooms';
import { LevelDoc } from './document';
import { blocked, canErase, copyNear, facing, nearestStand, paintFloor, place, shift, turn } from './edit';
import { needs, wrongSpot } from './enemyTool';
import { inCategory, offered, PLACEABLE } from './tools';

// The floor of a new room is (6, 6) to (12, 11).
let l: Level;
const only = (kind: Thing['kind']) => l.things.filter((t) => t.kind === kind);
beforeEach(() => { l = newRoom(); l.things = l.things.filter((t) => t.kind === 'mat'); });

test('going in makes a room once, and undo leads back to where the change was made', () => {
  const level = newLevel('x', 16), d = new LevelDoc(level), cabin = place(level, 'cabin', 2, 2) as Thing;
  d.enter(cabin);
  expect(d.level).toBe(cabin.inside);
  d.edit((r) => place(r, 'crate', 9, 9));
  d.leave();
  expect(d.level).toBe(d.whole);
  d.edit((r) => place(r, 'fern', 12, 12));
  d.undo();
  expect(d.level.room).toBeUndefined();
  d.undo(); // the crate
  expect(d.level.room).toBeDefined();
  expect(d.level.things.some((t) => t.kind === 'crate')).toBe(false);
  d.redo();
  expect(d.level.things.some((t) => t.kind === 'crate')).toBe(true);
  d.undo(), d.undo(); // the room itself
  expect([d.home, d.level === d.whole, d.whole.things.find((t) => t.kind === 'cabin')!.inside]).toEqual([undefined, true, undefined]);
});

test('while the game runs, the panel is about the whole level', () => {
  const level = newLevel('x', 16), d = new LevelDoc(level), cabin = place(level, 'cabin', 2, 2) as Thing;
  d.enter(cabin);
  d.outdoors = true;
  expect(d.level).toBe(d.whole);
  d.outdoors = false;
  expect(d.level.room).toBeDefined();
});

test('taking up floor takes what stands there, but never the doormat', () => {
  place(l, 'table', 8, 8), place(l, 'treat', 12, 9);
  const [mat] = only('mat');
  paintFloor(l, [{ x: 8, y: 8 }, { x: mat.x, y: mat.y }, { x: 3, y: 3 }], false);
  expect([only('table').length, only('mat').length, hasFloor(l.grid, 8, 8), hasFloor(l.grid, mat.x, mat.y)]).toEqual([0, 1, false, true]);
  paintFloor(l, [{ x: 13, y: 8 }], true);
  expect(hasFloor(l.grid, 13, 8)).toBe(true);
});

test('a window falls when the wall behind it goes', () => {
  place(l, 'window', 6, 8);
  expect(only('window')).toHaveLength(1);
  paintFloor(l, [{ x: 5, y: 8 }], true);
  expect(only('window')).toHaveLength(0);
});

test('things need floor, windows need a wall, and only a rug lies under something', () => {
  expect(blocked(l, 'stool', 3, 3)).toBe('Needs floor');
  expect(blocked(l, 'window', 9, 9)).toBe('Goes on a wall');
  expect(blocked(l, 'window', 9, 6)).toBeUndefined();
  place(l, 'rug', 8, 8);
  expect(blocked(l, 'table', 8, 8)).toBeUndefined();
  place(l, 'table', 8, 8);
  expect(blocked(l, 'stool', 8, 8)).toBe('Something is already here');
  const [mat] = only('mat');
  expect(blocked(l, 'crate', mat.x, mat.y)).toBe('Something is already here');
});

test('furniture turns its back to the wall it comes to', () => {
  const shelf = place(l, 'window', 6, 8) as Thing;
  expect(shelf.flip).toBeUndefined();
  shift(l, shelf, 9, 6);
  expect(shelf.flip).toBe(true);
  expect(turn(l, shelf)).toBe(false); // there is no wall on that side
});

test('furniture flipped in the hand goes down the other way, where that fits', () => {
  const way = (x: number, y: number, flipped: boolean) => !!(place(l, 'window', x, y, undefined, flipped) as Thing).flip;
  expect([way(6, 8, true), way(9, 6, true)]).toEqual([false, true]); // each has only one wall
  expect([true, false].map((f) => facing(l, 'bed', 9, 9, false, f))).toEqual([true, false]);
});

test('there is one doormat: it moves, and can not be erased', () => {
  place(l, 'mat', 8, 11);
  expect(only('mat')).toEqual([{ kind: 'mat', x: 8, y: 11 }]);
  expect(canErase(only('mat')[0])).toBe(false);
});

test('a copy and the squad stay on the floor', () => {
  const stool = place(l, 'stool', 12, 11) as Thing, copy = copyNear(l, stool)!, at = nearestStand(l, { x: 0, y: 0 });
  expect(hasFloor(l.grid, copy.x, copy.y)).toBe(true);
  expect(at).toEqual({ x: 6, y: 6 });
});

test('a copied cabin has an inside of its own', () => {
  const level = newLevel('x', 24), cabin = place(level, 'cabin', 2, 2) as Thing;
  cabin.inside = newRoom();
  const copy = copyNear(level, cabin)!;
  paintFloor(copy.inside!, [{ x: 13, y: 8 }], true);
  expect([hasFloor(copy.inside!.grid, 13, 8), hasFloor(cabin.inside.grid, 13, 8)]).toEqual([true, false]);
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(level)))).things.filter((t) => t.inside)).toHaveLength(2);
});

test('dogs walk on the floor only, and a chest inside asks for no treats: they may be outside', () => {
  const dog = place(l, 'bruiser', 9, 9) as Thing;
  place(l, 'crate', 10, 9);
  expect(wrongSpot(l, dog, { what: 'walk' }, { x: 2, y: 2 })).toBe("They can't stand here");
  expect(wrongSpot(l, dog, { what: 'walk' }, { x: 10, y: 9 })).toBe('Something is in the way');
  expect(needs(l, place(l, 'chest', 11, 9) as Thing)).toBeUndefined();
});

test('furniture is for inside, and nature stays out', () => {
  expect(PLACEABLE.filter((k) => offered(k, true) && offered(k, false)).includes('lantern')).toBe(true);
  expect([offered('bed', false), offered('spruce', true), offered('cabin', true), offered('exit', true), offered('bridge', true)]).toEqual([false, false, false, false, false]);
  for (const c of ['Furniture', 'Enemies', 'Build', 'Squad', 'Secrets', 'Story', 'Sound'] as const) expect(inCategory(c, true).length, c).toBeGreaterThan(0);
  expect(inCategory('Furniture')).toEqual([]);
});
