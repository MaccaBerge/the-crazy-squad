// The brush that every tool shares: what it covers, what a box and a shape take, and which tool has which ways.

import { expect, it } from 'vitest';
import { newSoil } from '../world/painterly/soil';
import { TILE } from '../world/constants';
import type { IsoGrid } from '../world/iso';
import { cornersOf, tilesOf } from './areaBrush';
import { brushOf, howNow } from './brushPanel';
import { newBrush } from './brushSize';
import { brush, sameGround } from './edit';
import type { Options } from './panel';

const g = { w: 40, h: 30, tiles: Array.from({ length: 1200 }, () => ({ h: 0, ground: 'grass' })), soil: newSoil(40, 30) } as unknown as IsoGrid;
const at = { x: 20, y: 15 }, wide = (c: { x: number }[]) => Math.max(...c.map((k) => k.x)) - Math.min(...c.map((k) => k.x)) + 1;

it('is as wide as it says, round or square', () => {
  for (const n of [1, 2, 5, 8, 9, 14]) {
    expect(brush(g, at, n, false, false)).toHaveLength(n * n);
    expect(wide(brush(g, at, n))).toBe(n);
  }
  expect(brush(g, at, 3)).toHaveLength(9);
  expect(brush(g, at, 5)).toHaveLength(21);
});
it('lies round the nearest corner when it is an even number of tiles wide', () => {
  const x = (off: number) => Math.min(...brush(g, { ...at, off: { x: off, y: 0 } }, 2).map((c) => c.x));
  expect([x(-5), x(5)]).toEqual([19, 20]);
});
it('stays in the level, which has a row more of corners than of tiles', () => {
  expect(brush(g, { x: 39, y: 29 }, 100, false, false)).toHaveLength(1200);
  expect(brush(g, { x: 39, y: 29 }, 100, true, false)).toHaveLength(41 * 31);
});
it('fills what is joined, also on a gigantic level', () => { expect(sameGround(g, at)).toHaveLength(1200); });
it('takes the tiles whose middle is in what was drawn', () => {
  const t = TILE, tiles = tilesOf(g, [{ x: 2 * t, y: 3 * t }, { x: 5 * t, y: 3 * t }, { x: 5 * t, y: 5 * t }, { x: 2 * t, y: 5 * t }]);
  expect(tiles).toHaveLength(6);
  expect(cornersOf(tiles, g.w)).toHaveLength(12);
  expect(tilesOf(g, [{ x: -90, y: -90 }, { x: 1.2 * t, y: -90 }, { x: 1.2 * t, y: 1.2 * t }, { x: -90, y: 1.2 * t }])).toEqual([{ x: 0, y: 0 }]);
});
it('goes back to rubbing where a tool lacks the way it was used', () => {
  const o = { mode: 'ground', brush: { ...newBrush(3), how: 'fill' }, pull: false } as Options, l = { look: 'painterly' } as const;
  expect(howNow(brushOf(o, l)!)).toBe('fill');
  expect(howNow(brushOf({ ...o, mode: 'height' }, l)!)).toBe('brush');
  expect(brushOf({ ...o, mode: 'select' }, l)).toBeUndefined();
});
