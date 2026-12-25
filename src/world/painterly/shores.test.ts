import { expect, test } from 'vitest';
import { tileAt } from '../iso';
import { newPainterly } from '../levelFile';
import { PER_TILE } from './puddles';
import { DEEPEST, DRY, shoresOf } from './shores';

test('our own water: deep in the middle, a brook stays open, and squares of land fit together', () => {
  const n = 40, g = newPainterly('T', n).grid, all = { x0: 0, y0: 0, x1: n, y1: n };
  expect(shoresOf(g, all)).toBeUndefined();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 32, y - 14) < 7 || (y === 14 && x > 5 && x < 28)) Object.assign(tileAt(g, x, y)!, { ground: 'water', water: true });
  const whole = shoresOf(g, all)!, px = (x: number, y: number) => (whole[Math.floor(y * PER_TILE) * n * PER_TILE + Math.floor(x * PER_TILE)] * (DEEPEST + DRY)) / 255 - DRY;
  expect(px(32.5, 14.5)).toBeGreaterThan(35);
  for (let x = 7; x < 25; x++) expect(px(x + 0.5, 14.5), `${x}`).toBeGreaterThan(2.7); // more than the shader takes off at the most
  expect(px(10.5, 16.5)).toBeLessThan(0);
  const right = shoresOf(g, { ...all, x0: 32 })!, wide = (n - 32) * PER_TILE;
  for (let y = 0; y < n * PER_TILE; y++) expect([...right.subarray(y * wide, (y + 1) * wide)]).toEqual([...whole.subarray(y * n * PER_TILE + 32 * PER_TILE, (y + 1) * n * PER_TILE)]);
});
