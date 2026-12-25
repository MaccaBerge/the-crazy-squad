import { expect, test } from 'vitest';
import { newPainterly } from '../world/levelFile';
import { surveyWay } from '../world/way';
import { check, Feet } from './checkView';
import { partIn, sideAt } from './kept';
import { Walks } from './wayView';

const near = (l: ReturnType<typeof newPainterly>, x: number, y: number, s = 2) => partIn(Math.floor(((x - y) * 16 * s) / sideAt(s)), Math.floor(((x + y) * 8 * s) / sideAt(s)), s, 1, 2);

test('squares of the way and of what blocks are drawn again where something changed, and only there', () => {
  const l = newPainterly('way', 128), marks = () => { const way = new Walks(surveyWay(l), l, undefined), feet = new Feet(check(l).level); return [way.mark(near(l, 30, 30), 2), feet.mark(near(l, 30, 30), 2), way.mark(near(l, 100, 100), 2), feet.mark(near(l, 100, 100), 2)]; };
  const was = marks();
  expect(marks()).toEqual(was);
  l.things.push({ kind: 'twilight-spruce', x: 30, y: 30 });
  const tree = marks();
  expect(tree[0]).not.toBe(was[0]), expect(tree[1]).not.toBe(was[1]);
  expect(tree.slice(2)).toEqual(was.slice(2));
  l.grid.tiles[30 * 128 + 31].h = 1;
  const high = marks();
  expect(high[0]).not.toBe(tree[0]), expect(high[1]).not.toBe(tree[1]);
});
