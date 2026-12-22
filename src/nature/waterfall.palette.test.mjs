import { expect, test } from 'vitest';
import { ramps } from '../../art/palette.mjs';
import { fallPixel, WATER } from './waterfall.ts';

test('the waterfall draws only in the water ramp', () => {
  expect(WATER).toEqual(ramps.water.colors);
  const seen = new Set();
  for (const t of [0, 0.3, 1.7]) for (let y = 0; y < 40; y++) for (let x = -3; x < 20; x++) {
    const c = fallPixel(x, y, 16, 40, t);
    if (c !== undefined) seen.add(c);
  }
  for (const c of seen) expect(ramps.water.colors).toContain(c);
  expect(seen.size).toBeGreaterThanOrEqual(4);
});

test('the streaks move down over time, and foam spills a little past the sides', () => {
  const col = (t) => Array.from({ length: 30 }, (_, y) => fallPixel(5, y, 16, 40, t)).join();
  expect(col(0)).not.toBe(col(0.25));
  expect(fallPixel(-1, 37, 16, 40, 0)).toBeDefined();
  expect(fallPixel(-1, 10, 16, 40, 0)).toBeUndefined();
});
