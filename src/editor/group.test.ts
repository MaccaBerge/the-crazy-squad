import { beforeEach, expect, test } from 'vitest';
import { project } from '../world/iso';
import { newLevel, type Level, type Thing } from '../world/levelFile';
import { spotOf } from '../world/offGrid';
import { place } from './edit';
import { asMoved, caughtIn, copiesOf, copyBeside, moveGroup, stampOf } from './group';

let l: Level; // 16 × 16 grass, the squad starts at 8,8
beforeEach(() => { l = newLevel('x', 16); });
const put = (kind: Thing['kind'], x: number, y: number, off = { x: 0, y: 0 }) => place(l, kind, x, y, off) as Thing;
const at = (t: Thing) => { const { x, y } = spotOf(t); return [x, y]; };

test('a square takes what stands inside it', () => {
  const a = put('spruce', 3, 3), b = put('spruce', 5, 5), p = spotOf(a), s = project(p.x, p.y, 0);
  expect(caughtIn(l, [a, b], { x: s.x + 9, y: s.y + 9 }, { x: s.x - 9, y: s.y - 9 })).toEqual([a]);
});

test('things off the grid move together by a px, and stay as they are to each other', () => {
  const a = put('spruce', 3, 3, { x: 7, y: 0 }), b = put('birch', 5, 5), [p, q] = [at(a), at(b)];
  expect(moveGroup(l, asMoved([a, b]), { x: 1, y: -2 })).toBeUndefined();
  expect([at(a), at(b)]).toEqual([[p[0] + 1, p[1] - 2], [q[0] + 1, q[1] - 2]]);
});

test('with one that keeps to the grid they go by whole tiles', () => {
  const a = put('spruce', 3, 3, { x: 4, y: 0 }), b = put('gate', 5, 5), p = at(a);
  expect(moveGroup(l, asMoved([a, b]), { x: 20, y: 5 })).toBeUndefined();
  expect([at(a), [b.x, b.y]]).toEqual([[p[0] + 16, p[1]], [6, 5]]);
});

test('if one can not go there, none of them moves', () => {
  const a = put('spruce', 0, 3), b = put('spruce', 5, 5), was = [at(a), at(b)];
  expect(moveGroup(l, asMoved([a, b]), { x: -32, y: 0 })).toBe('Outside the level');
  expect([at(a), at(b)]).toEqual(was);
});

test('they are not in each other\'s way', () => {
  const a = put('spruce', 3, 3), b = put('spruce', 4, 3);
  expect(moveGroup(l, asMoved([a, b]), { x: 16, y: 0 })).toBeUndefined();
  expect([a.x, b.x]).toEqual([4, 5]);
});

test('what stands there already is in the way, big or small', () => {
  const a = put('spruce', 3, 3), b = put('birch', 6, 3);
  expect(moveGroup(l, asMoved([a]), { x: 48, y: 0 })).toBe('Something is already here');
  b.x = 12;
  expect(place(l, 'cabin', 6, 2)).toBeTruthy();
  expect(moveGroup(l, asMoved([a]), { x: 64, y: 0 })).toBe('Something is already here');
  expect(a.x).toBe(3);
});

test('copies share nothing with the originals, and point at each other', () => {
  const gate = put('gate', 3, 3), puzzle = put('hack', 5, 3);
  puzzle.opens = [gate.id!];
  const [g, p] = copiesOf(l, [gate, puzzle]);
  expect(l.things).not.toContain(g);
  expect(g.id).not.toBe(gate.id);
  expect(p.opens).toEqual([g.id]);
  expect(copiesOf(l, [puzzle])[0].opens).toEqual([gate.id]); // alone it opens the same one
});

test('a copied dog walks its round where the copy is', () => {
  const dog = put('bruiser', 3, 3);
  dog.dog = { ...dog.dog, walk: [[5, 3], [15, 3]] } as Thing['dog'];
  const [copy] = copyBeside(l, [dog]), dx = copy.x - 3, dy = copy.y - 3;
  expect(copy.dog!.walk![0]).toEqual([5 + dx, 3 + dy]);
  expect(dog.dog!.walk).toEqual([[5, 3], [15, 3]]);
});

test('what is cut can be put down again, without what stood between', () => {
  const a = put('spruce', 3, 3, { x: 4, y: 0 }), b = put('gate', 6, 5);
  put('birch', 4, 4);
  const s = stampOf(l, [a, b])!;
  expect(s.things.map((t) => [t.kind, t.x, t.y])).toEqual([['spruce', 0, 0], ['gate', 3, 2]]);
  expect(at(s.things[0])).toEqual([12, 8]);
  expect(stampOf(l, l.things.filter((t) => t.kind === 'start'))).toBeUndefined();
});

test('the start is never copied', () => {
  const n = l.things.length;
  expect(copyBeside(l, l.things.filter((t) => t.kind === 'start'))).toEqual([]);
  expect(l.things).toHaveLength(n);
});
