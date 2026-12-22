import { expect, test } from 'vitest';
import type { IsoGrid } from './iso';
import { isoTestLevel } from './isoTestLevel';
import { makeTile } from './levelFile';
import { bridgeRunsNorth, findFalls, pieceNow, tileTop } from './tileLook';

/** Two rows of maps: heights and ground letters. */
const grid = (heights: string[], ground: string[]): IsoGrid => ({ w: heights[0].length, h: heights.length, tiles: heights.flatMap((r, y) => [...r].map((c, x) => makeTile(+c, ground[y][x])!)) });

test('water that meets lower water falls, one piece per height step', () => {
  const g = grid(['220', '000'], ['~~~', '~..']);
  expect(findFalls(g)).toEqual([
    { x: 0, y: 0, k: 0, east: false }, { x: 0, y: 0, k: 1, east: false },
    { x: 1, y: 0, k: 0, east: true }, { x: 1, y: 0, k: 1, east: true },
  ]);
});

test('finds the falls the test level was built with', () => {
  const l = isoTestLevel();
  expect(findFalls(l.grid).map(({ x, y }) => [x, y])).toEqual(l.falls.map(({ x, y }) => [x, y]));
});

test('a bridge runs from land to land', () => {
  const flat = (rows: string[]) => grid(rows.map((r) => r.replace(/./g, '0')), rows);
  expect(bridgeRunsNorth(flat(['.....', '~~=~~', '~~=~~', '.....']), 2, 1)).toBe(true);
  expect(bridgeRunsNorth(flat(['.~~.', '.==.', '.~~.']), 1, 1)).toBe(false);
});

test('a look set by hand wins over the neighbours, and reads back as itself', () => {
  const g = grid(['000', '000', '000'], ['...', '.~.', '...']);
  expect(tileTop(g, 1, 1).sheet).toBe('banks');
  g.tiles[4].piece = 's511';
  expect(tileTop(g, 1, 1)).toEqual({ sheet: 'banks', frame: 511 });
  g.tiles[0].piece = 'p6';
  expect(tileTop(g, 0, 0)).toMatchObject({ sheet: 'valley', frame: 6 });
  expect([pieceNow(g, 1, 1), pieceNow(g, 0, 0)]).toEqual(['s511', 'p6']);
});
