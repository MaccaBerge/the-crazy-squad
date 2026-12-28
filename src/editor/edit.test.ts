import { beforeEach, expect, test } from 'vitest';
import { tileAt } from '../world/iso';
import { newLevel, type Level } from '../world/levelFile';
import { pieceNow, tileTop } from '../world/tileLook';
import { blocked, brush, canErase, canFlip, clearBuilt, copyNear, handPiece, nearestStand, paint, place, remove, sameGround, setHeights, climbAt, thingAt } from './edit';

let l: Level; // 16 × 16 grass, the squad starts at 8,8
beforeEach(() => { l = newLevel('x', 16); });
const at = (x: number, y: number) => tileAt(l.grid, x, y)!;
const looks = () => l.grid.tiles.map((_, i) => JSON.stringify(tileTop(l.grid, i % 16, Math.floor(i / 16))));

test('brushes stay inside the level, and the large one is round', () => {
  expect([1, 3, 5].map((n) => brush(l.grid, { x: 5, y: 5 }, n).length)).toEqual([1, 9, 21]);
  expect(brush(l.grid, { x: 0, y: 0 }, 3)).toHaveLength(4);
});

test('fill stops at other ground and other heights', () => {
  setHeights(l, Array.from({ length: 16 }, (_, y) => ({ x: 4, y })), () => 1, 'auto');
  expect(sameGround(l.grid, { x: 0, y: 0 })).toHaveLength(64);
});

test('automatic edges: water shapes the shore round it', () => {
  const before = looks();
  paint(l, [{ x: 4, y: 4 }], 'water', 'auto');
  expect(at(4, 4).water).toBe(true);
  expect(looks().filter((v, i) => v !== before[i]).length).toBeGreaterThan(1);
});

test('by hand: only the painted tile changes its look', () => {
  paint(l, brush(l.grid, { x: 4, y: 4 }, 3), 'water', 'auto');
  const before = looks();
  paint(l, [{ x: 6, y: 4 }], 'water', 15);
  expect(looks().flatMap((v, i) => (v !== before[i] ? [i] : []))).toEqual([4 * 16 + 6]);
  expect(pieceNow(l.grid, 6, 4)).toBe(handPiece('water', 15));
});

test('by hand: raising land keeps every look too', () => {
  paint(l, brush(l.grid, { x: 4, y: 4 }, 3), 'path', 'auto');
  const before = looks();
  setHeights(l, brush(l.grid, { x: 4, y: 4 }, 3), () => 2, 0);
  expect(looks()).toEqual(before);
});

test('painting automatically again takes a hand-set look away', () => {
  paint(l, [{ x: 4, y: 4 }], 'path', 15);
  expect(at(4, 4).piece).toBe('p15');
  paint(l, [{ x: 4, y: 4 }], 'grass', 'auto');
  expect(at(4, 4).piece).toBeUndefined();
});

test('grass wipes the path off all four corners of a tile', () => {
  paint(l, brush(l.grid, { x: 4, y: 4 }, 3), 'path', 'auto');
  paint(l, [{ x: 4, y: 4 }], 'grass', 'auto');
  expect(tileTop(l.grid, 4, 4)).toMatchObject({ sheet: 'valley', frame: 0 });
});

test('paths never turn a river into land', () => {
  paint(l, brush(l.grid, { x: 4, y: 4 }, 5), 'water', 'auto');
  paint(l, brush(l.grid, { x: 4, y: 4 }, 5), 'path', 'auto');
  expect(at(4, 4)).toEqual({ h: 0, ground: 'water', water: true });
  expect(brush(l.grid, { x: 4, y: 4 }, 5).every((c) => at(c.x, c.y).water)).toBe(true);
});

test('water takes plants with it, but never the start or the cabin', () => {
  place(l, 'spruce', 4, 4);
  place(l, 'cabin', 1, 10);
  paint(l, [{ x: 4, y: 4 }, { x: 8, y: 8 }, { x: 2, y: 11 }], 'water', 'auto');
  expect(l.things.map((t) => t.kind)).toEqual(['start', 'cabin']);
  expect([at(4, 4).water, at(8, 8).water, at(2, 11).water]).toEqual([true, undefined, undefined]);
});

test('heights stay between 0 and 7, and the ground under the cabin stays level', () => {
  place(l, 'cabin', 1, 1);
  setHeights(l, [{ x: 2, y: 2 }, { x: 6, y: 6 }, { x: 7, y: 7 }], (i) => [3, 99, -4][i], 'auto');
  expect([at(2, 2).h, at(6, 6).h, at(7, 7).h]).toEqual([0, 7, 0]);
});

test('stairs go at the foot of a cliff, and vanish with it', () => {
  setHeights(l, brush(l.grid, { x: 4, y: 4 }, 3), () => 1, 'auto');
  expect(climbAt(l.grid, 'stairs', 4, 6)?.[0].tile.ramp).toBe('N');
  expect(climbAt(l.grid, 'stairs', 6, 4)?.[0].tile.ramp).toBe('W');
  expect(blocked(l, 'stairs', 10, 10)).toContain('foot of a cliff');
  expect(place(l, 'stairs', 4, 6)).toBe(true);
  expect(at(4, 6).ramp).toBe('N');
  setHeights(l, [{ x: 4, y: 5 }], () => 3, 'auto');
  expect(at(4, 6)).toEqual({ h: 0, ground: 'grass' });
  at(5, 4).wall = 'some-rock'; // their sides are the rock they climb
  expect(climbAt(l.grid, 'stairs', 6, 4)?.[0].tile.wall).toBe('some-rock');
});

test('bridges go on water and come off again', () => {
  expect(place(l, 'bridge', 4, 4)).toBeUndefined();
  paint(l, [{ x: 4, y: 4 }], 'water', 'auto');
  expect(place(l, 'bridge', 4, 4)).toBe(true);
  expect(at(4, 4).ground).toBe('bridge');
  expect([clearBuilt(l, 4, 4), at(4, 4).water, clearBuilt(l, 4, 4)]).toEqual([true, true, false]);
});

test('one thing per tile, one start, and as many cabins as fit', () => {
  place(l, 'fern', 3, 3);
  expect(blocked(l, 'bruiser', 3, 3)).toBe('Something is already here');
  expect(blocked(l, 'cabin', 14, 14)).toContain('level, dry');
  place(l, 'cabin', 10, 10);
  expect(place(l, 'cabin', 11, 10)).toBeUndefined(); // overlaps the first
  place(l, 'cabin', 5, 10);
  place(l, 'start', 5, 5);
  expect(l.things.filter((t) => t.kind === 'cabin')).toEqual([{ kind: 'cabin', x: 10, y: 10 }, { kind: 'cabin', x: 5, y: 10 }]);
  expect(l.things.filter((t) => t.kind === 'start')).toEqual([{ kind: 'start', x: 5, y: 5 }]);
  expect(thingAt(l, 12, 12)?.kind).toBe('cabin');
});

test('the start can not be erased or copied; anything else can', () => {
  const start = l.things[0], fern = place(l, 'fern', 3, 3);
  remove(l, start);
  expect([canErase(start), l.things.includes(start), copyNear(l, start)]).toEqual([false, true, undefined]);
  if (typeof fern !== 'object') throw new Error('not placed');
  const twin = copyNear(l, fern)!;
  expect(Math.max(Math.abs(twin.x - 3), Math.abs(twin.y - 3))).toBe(1);
  remove(l, fern);
  expect(l.things).toEqual([start, twin]);
});

test('Play here never drops the squad in water or on a tree', () => {
  paint(l, brush(l.grid, { x: 4, y: 4 }, 3), 'water', 'auto');
  place(l, 'spruce', 6, 4);
  const c = nearestStand(l, { x: 5, y: 4 });
  expect(at(c.x, c.y).water || thingAt(l, c.x, c.y)).toBeFalsy();
});

test('snow stays when paths, stairs and heights change under it, and goes with water', () => {
  l.grid.tiles.forEach((t) => (t.snow = 2));
  setHeights(l, brush(l.grid, { x: 4, y: 4 }, 3), () => 1, 'auto');
  place(l, 'stairs', 4, 6);
  paint(l, [{ x: 10, y: 10 }], 'path', 'auto');
  paint(l, [{ x: 11, y: 10 }], 'grass', 'auto');
  paint(l, [{ x: 12, y: 12 }], 'water', 'auto');
  expect([at(4, 4), at(4, 6), at(10, 10), at(11, 10), at(12, 12)].map((t) => t.snow)).toEqual([2, 2, 2, 2, undefined]);
  clearBuilt(l, 4, 6);
  expect(at(4, 6)).toMatchObject({ ground: 'grass', snow: 2 });
});

test('tall grass grows on grass, never turns water or stairs into land, and is cut by painting grass', () => {
  paint(l, [{ x: 4, y: 4 }], 'water', 'auto');
  paint(l, [{ x: 10, y: 10 }], 'path', 15);
  paint(l, [{ x: 4, y: 4 }, { x: 5, y: 5 }, { x: 10, y: 10 }], 'tall', 'auto');
  expect([at(4, 4), at(5, 5).tall, at(10, 10)]).toEqual([{ h: 0, ground: 'water', water: true }, true, { h: 0, ground: 'grass', tall: true }]);
  setHeights(l, [{ x: 5, y: 5 }], () => 2, 'auto');
  expect(at(5, 5)).toMatchObject({ h: 2, tall: true });
  paint(l, [{ x: 5, y: 5 }], 'grass', 'auto');
  expect(at(5, 5).tall).toBeUndefined();
});

test('a sound can be placed over water and stays when the ground under it is repainted', () => {
  const l = newLevel('t', 16);
  paint(l, [{ x: 3, y: 3 }], 'water', 'auto');
  expect(place(l, 'sound-river', 3, 3)).toMatchObject({ kind: 'sound-river' });
  expect(place(l, 'sound-river', 3, 3)).toBeUndefined(); // the same one, on the same spot
  paint(l, [{ x: 3, y: 3 }], 'grass', 'auto');
  expect(l.things.some((t) => t.kind === 'sound-river')).toBe(true);
});

test('what is flipped in the hand goes down the other way round, if it has two sides', () => {
  const put = (kind: Parameters<typeof place>[1], x: number, flipped: boolean) => (place(l, kind, x, 2, undefined, flipped) as { flip?: boolean }).flip;
  expect([put('twilight-spruce', 2, true), put('twilight-spruce', 4, false), put('gate', 6, true), put('treat', 10, true)]).toEqual([true, undefined, true, undefined]);
  expect((['spruce', 'twilight-fallen-log', 'treat', 'stairs', 'lantern'] as const).map(canFlip)).toEqual([true, true, false, true, false]);
});
