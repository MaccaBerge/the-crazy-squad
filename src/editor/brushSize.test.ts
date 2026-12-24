import { expect, it } from 'vitest';
import { sizeAfter, SizeSwipe } from './brushSize';

const roll = (s: SizeSwipe, all: [ms: number, y: number, shift?: boolean, x?: number][]) => all.map(([timeStamp, deltaY, shiftKey = true, deltaX = 0]) => s.by({ timeStamp, deltaY, deltaX, shiftKey }, true));

it('gets bigger upwards and smaller downwards, and stops at both ends', () => {
  expect([sizeAfter(5, 24), sizeAfter(5, -16), sizeAfter(5, -900), sizeAfter(5, 900)]).toEqual([8, 3, 0, 100]);
});

it('sizes with Shift and moves the view without', () => {
  expect(roll(new SizeSwipe(), [[0, 6], [16, 6], [32, 6], [48, 6]])).toEqual([0, 1, 0, 1]);
  expect(roll(new SizeSwipe(), [[0, 20, false], [16, 20, false]])).toEqual([undefined, undefined]);
  expect(new SizeSwipe().by({ timeStamp: 0, deltaY: 20, deltaX: 0, shiftKey: true }, false)).toBeUndefined();
});

it('never moves the view with what rolls on once Shift is let go', () => {
  expect(roll(new SizeSwipe(), [[0, 24], [16, 20, false], [32, 9, false], [400, 9, false]])).toEqual([2, 0, 0, undefined]);
});

it('takes a new push for a size while the view still rolls', () => {
  expect(roll(new SizeSwipe(), [[0, 30, false], [16, 20], [32, 10], [48, 24]])).toEqual([undefined, undefined, undefined, 2]);
});

it('takes a mouse wheel in small steps, also when Shift turns it sideways', () => {
  expect(roll(new SizeSwipe(), [[0, 120], [50, 0, true, -120]])).toEqual([2, -2]);
});
