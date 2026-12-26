import { expect, test } from 'vitest';
import { TILE } from '../world/constants';
import { project, tileAt } from '../world/iso';
import { newPainterly } from '../world/levelFile';
import { cursorOf, gripAt, gripsOf, limitsOf, lineOf, pulled, rowsAtOnce } from './frame';

const l = newPainterly('x', 40), all = () => true, px = (x: number, y: number) => project(x * TILE, y * TILE);

test('every edge and corner has a handle, and an edge can be held anywhere', () => {
  const grips = gripsOf(l.grid, {}, all);
  expect(grips.map(({ sides, at }) => [sides.join(''), at])).toEqual([['WN', px(0, 0)], ['N', px(20, 0)], ['NE', px(40, 0)], ['E', px(40, 20)], ['SE', px(40, 40)], ['S', px(20, 40)], ['WS', px(0, 40)], ['W', px(0, 20)]]);
  expect(gripAt(l.grid, px(40, 40), grips, 9, 4)).toEqual(['S', 'E']);
  expect(gripAt(l.grid, px(40, 7), grips, 9, 4)).toEqual(['E']);
  expect(gripAt(l.grid, px(20, 20), grips, 9, 4)).toBeUndefined();
  expect([['W', 'N'], ['N', 'E'], ['E'], ['S']].map((s) => cursorOf(s as never))).toEqual(['ns-resize', 'ew-resize', 'nwse-resize', 'nesw-resize']);
});

test('a handle goes where its edge can be seen, and the line follows the land', () => {
  const right = px(40, 3);
  expect(gripsOf(l.grid, {}, (p) => p.x >= right.x)[3].at).toEqual(right);
  expect(lineOf(l.grid, {}, 'E')).toHaveLength(2);
  const hill = newPainterly('x', 40);
  tileAt(hill.grid, 39, 5)!.h = 2;
  expect([lineOf(hill.grid, {}, 'E').length, lineOf(hill.grid, { E: 8 }, 'E').length, lineOf(hill.grid, { E: -8 }, 'E').length]).toEqual([6, 6, 2]);
});

test('out adds rows, in cuts them, in whole steps, and it says what stops it', () => {
  const pull = (sides: Parameters<typeof limitsOf>[1], x: number, y: number, step = 1) => pulled(l, limitsOf(l, sides), px(x, y), step);
  expect(pull(['E'], 5.2, 3)).toEqual({ by: { E: 5 }, why: undefined });
  expect(pull(['W'], 5.2, 0).by).toEqual({ W: -5 });
  expect(pull(['W', 'N'], -3, 2).by).toEqual({ W: 3, N: -2 });
  expect(pull(['E'], 9, 0, 16).by).toEqual({ E: 8 }); // 48
  expect(pull(['E'], 7, 0, 16).by).toEqual({ E: 0 });
  expect(pull(['E'], 1000, 0)).toEqual({ by: { E: 472 }, why: '512 is the most' });
  expect(pull(['W'], 1000, 0).why).toBe('The squad starts here');
  expect([4, 1, 0.5, 0.25, 0.05].map(rowsAtOnce)).toEqual([1, 1, 1, 2, 16]);
});
