import { expect, test } from 'vitest';
import type { Drawn } from '../library/shapes';
import { snapShape, snapSpot } from './snap';

const near = 2; // px: 0.11 of a tile

test('a shape clicks its middle on the foot', () => {
  expect(snapShape([-0.45, 1, 0.55, 2], { on: 'body', i: 0 }, [], near)).toEqual({ s: [-0.5, 1, 0.5, 2], tile: [0] });
});
test('a shape clicks its side on the side of another', () => {
  const { s, tile } = snapShape([1.06, 0.3, 2.06, 0.9], { on: 'body', i: 1 }, [[-1, -1, 1, 1]], near);
  expect(s).toEqual([1, 0.4, 2, 1]);
  expect(tile).toEqual([1, 1]);
});
test('a corner and a side only move themselves', () => {
  expect(snapShape([-1, -1, 0.95, 2.04], { on: 'corner', i: 0, x: 2, y: 3 }, [[1, 2, 3, 3]], near).s).toEqual([-1, -1, 1, 2]);
  expect(snapShape({ round: [-1, -1, 0.95, 2.04] }, { on: 'side', i: 0, k: 2 }, [[1, 2, 3, 3]], near).s).toEqual({ round: [-1, -1, 1, 2.04] });
});
test('a point lines up with the other points of its shape', () => {
  const s: Drawn = { points: [[-1, -1.5], [1.3, -1.45], [0.6, 1.2]] };
  expect((snapShape(s, { on: 'point', i: 0, n: 1 }, [], near).s as Drawn).points[1]).toEqual([1.3, -1.5]);
});
test('further off, nothing clicks', () => {
  const s = [0.3, 0.3, 1, 1] as [number, number, number, number];
  expect(snapShape(s, { on: 'body', i: 0 }, [], near)).toEqual({ s, tile: [] });
});
test('a light stops at the middle of the picture and beside another light', () => {
  expect(snapSpot([31, 11], { x: [32], y: [10, 40] }, near)).toEqual({ at: [32, 10], px: [32, 10] });
  expect(snapSpot([20, 11], { x: [32], y: [40] }, near)).toEqual({ at: [20, 11], px: [undefined, undefined] });
});
