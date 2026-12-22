import { expect, test } from 'vitest';
import { everywhere, hasSnow, paintSnow } from './snow';
import { SnowSurface } from './snowSurface';
import { dress } from './snowDress';
import { newLevel, readLevel, toIsoLevel, writeLevel } from './levelFile';
import { tuftAt } from './valleyNature';
import { TILE } from './constants';

const flat = () => newLevel('x', 16);
const mid = (n: number) => (n + 0.5) * TILE;
const paintTile = (s: SnowSurface, i: number, j: number, water?: (x: number, y: number) => boolean) => { const d = new Uint8ClampedArray(64 * 32 * 4); s.paint(i, j, d, 0, 64, water); return d; };
const white = (d: Uint8ClampedArray) => { let n = 0; for (let k = 3; k < d.length; k += 4) n += +(d[k] > 0); return n; };

test('snow comes back from the file, and only levels with snow say so', () => {
  const l = flat();
  expect(writeLevel(l)).not.toHaveProperty('snow');
  paintSnow(l.grid, [{ x: 1, y: 0 }], 1);
  paintSnow(l.grid, [{ x: 2, y: 3 }], 3);
  const f = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(f.format).toBe(2); // an editor from before snow refuses the level instead of losing it
  expect([f.snow[0], f.snow[3]]).toEqual(['.1..............', '..3.............']);
  expect(readLevel(f)).toEqual(l);
  expect(toIsoLevel(readLevel(f)).grid.tiles[1].snow).toBe(1);
});

test('odd snow in a file leaves the ground bare, never a broken level', () => {
  const f = JSON.parse(JSON.stringify(writeLevel(flat())));
  for (const snow of [3, 'x', [], ['9?'], [null, 7]]) expect(hasSnow(readLevel({ ...f, snow }).grid)).toBe(false);
});

test('water stays open, and depth 0 clears', () => {
  const l = flat();
  l.grid.tiles[5] = { h: 0, ground: 'water', water: true };
  paintSnow(l.grid, everywhere(l.grid), 2);
  expect(l.grid.tiles.filter((t) => t.snow)).toHaveLength(255);
  expect(l.grid.tiles[5].snow).toBeUndefined();
  paintSnow(l.grid, everywhere(l.grid), 0);
  expect(hasSnow(l.grid)).toBe(false);
});

test('a dusting is patchy, more snow covers everything', () => {
  const [thin, snow, deep] = ([1, 2, 3] as const).map((depth) => {
    const l = flat();
    paintSnow(l.grid, everywhere(l.grid), depth);
    const s = new SnowSurface(l.grid);
    return Array.from({ length: 8 }, (_, i) => white(paintTile(s, i + 4, 7))).reduce((a, b) => a + b);
  });
  expect(snow).toBe(deep);
  expect(thin / deep).toBeGreaterThan(0.4);
  expect(thin / deep).toBeLessThan(0.98);
});

test('snow spreads a little past its tile, but not over a cliff or onto water', () => {
  const l = flat();
  paintSnow(l.grid, [{ x: 5, y: 5 }], 3);
  l.grid.tiles[5 * 16 + 4].h = 1;
  l.grid.tiles[4 * 16 + 5] = { h: 0, ground: 'water', water: true };
  const s = new SnowSurface(l.grid);
  expect([s.reaches(5, 5), s.reaches(6, 5), s.reaches(4, 5), s.reaches(5, 4), s.reaches(8, 8)]).toEqual([true, true, false, false, false]);
  expect(white(paintTile(s, 6, 5))).toBeGreaterThan(0);
  expect(white(paintTile(s, 5, 5, () => true))).toBe(0);
});

test('footprints change the tile they are on, and fresh snow fills them', () => {
  const l = flat();
  paintSnow(l.grid, everywhere(l.grid), 2);
  const s = new SnowSurface(l.grid), before = paintTile(s, 5, 5);
  expect(s.tread(mid(5), mid(5), 3, 70)).toContainEqual([5, 5]);
  expect(paintTile(s, 5, 5)).not.toEqual(before);
  s.lay(mid(5), mid(5), 8, 0);
  expect(paintTile(s, 5, 5)).toEqual(before);
});

test("Jonas' ice whitens bare ground, and stays inside the level", () => {
  const s = new SnowSurface(flat().grid);
  expect(s.at(mid(5), mid(5))).toBe(0);
  s.lay(mid(5), mid(5), 24, 1.6);
  expect(s.at(mid(5), mid(5))).toBeGreaterThan(0);
  expect(s.at(mid(9), mid(9))).toBe(0);
  for (const [i, j] of s.lay(2, 2, 24, 1.6)) expect(i >= 0 && j >= 0).toBe(true);
});

test('a dusting leaves the grass tufts, deeper snow buries them', () => {
  const l = flat(), at = l.grid.tiles.findIndex((_, i) => tuftAt(l.grid, i % 16, Math.floor(i / 16))), x = at % 16, y = Math.floor(at / 16);
  l.grid.tiles[at].snow = 1;
  expect(tuftAt(l.grid, x, y)).toBeDefined();
  l.grid.tiles[at].snow = 2;
  expect(tuftAt(l.grid, x, y)).toBeUndefined();
});

test('snow settles on top of leaves, never on trunks or thin air', () => {
  const w = 3, h = 12, data = new Uint8ClampedArray(w * h * 4); // a column of leaf, a trunk, nothing
  for (let y = 0; y < h; y++) data.set([40, 110, 70, 255, 120, 60, 40, 255, 0, 0, 0, 0], y * w * 4);
  dress('spruce', { data, width: w, height: h }, true);
  const px = (x: number, y: number) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
  expect(px(0, 0)[2]).toBeGreaterThan(200);
  expect(px(0, h - 1)).toEqual([40, 110, 70, 255]);
  expect(px(1, 0)).toEqual([120, 60, 40, 255]);
  expect(px(2, 0)[3]).toBe(0);
});
