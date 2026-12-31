import { expect, test } from 'vitest';
import { passable, surfaceZ, STEP } from './iso';
import { newPainterly, readLevel, writeLevel } from './levelFile';
import { TILE } from './constants';
import { topsAt, unrounded } from './soft';

/** `rows`: heights. `level`: these stay level. */
const land = (rows: string[], level: (x: number, y: number) => boolean = () => false) => {
  const l = newPainterly('Soft', Math.max(8, rows.length)), { w, tiles } = l.grid;
  tiles.forEach((t, k) => { if (!level(k % w, Math.floor(k / w))) t.soft = true; });
  rows.forEach((r, y) => [...r].forEach((c, x) => { const t = tiles[y * w + x]; t.h = +c; }));
  return l;
};
const HILL = ['00000', '01110', '01210', '01110', '00000'];

test('tiles a step apart share their corners, so a hill has no gaps and can be walked over', () => {
  const { grid: g } = land(HILL);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) {
    const a = topsAt(g, x, y) ?? Array(4).fill(g.tiles[y * g.w + x].h), b = topsAt(g, x + 1, y) ?? Array(4).fill(g.tiles[y * g.w + x + 1].h);
    expect([a[1], a[2]]).toEqual([b[0], b[3]]);
    expect(passable(g, x, y, x + 1, y) && passable(g, y, x, y, x + 1)).toBe(true);
  }
  for (let n = 1; n < 5 * TILE; n++) expect(Math.abs(surfaceZ(g, n, 2.5 * TILE) - surfaceZ(g, n - 1, 2.5 * TILE))).toBeLessThanOrEqual(STEP / TILE + 0.01);
});

test('two steps are a cliff, and level land beside a hill stays level', () => {
  const cliff = land(['0000', '0220', '0220', '0000']).grid;
  expect([passable(cliff, 0, 1, 1, 1), passable(cliff, 1, 1, 0, 1)]).toEqual([false, false]);
  expect(topsAt(cliff, 0, 0)).toBeUndefined();
  const { grid: g } = land(HILL, (x) => x === 4);
  for (let y = 0; y < 5; y++) { expect(topsAt(g, 4, y)).toBeUndefined(); expect(topsAt(g, 3, y) ?? [0, 0, 0, 0]).toMatchObject({ 1: 0, 2: 0 }); }
});

test('it is kept when a level is saved, and only what lies a step off is made round', () => {
  const l = land(HILL);
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))).grid.tiles.every((t) => t.soft)).toBe(true);
  const old = land(['00000', '02200', '02210', '00000', '00000'], () => true).grid;
  expect(unrounded(old)).toEqual([[2, 1], [3, 1], [4, 1], [2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3]].map(([x, y]) => y * old.w + x));
  expect(unrounded(land(['000', '020', '000'], () => true).grid)).toEqual([]);
});
