import { expect, test } from 'vitest';
import { fogAt } from './fog';
import { WEATHER } from './weather';

test('no fog in clear weather; hazy weather covers part of the land, never all of it, never opaque', () => {
  let covered = 0, n = 0, most = 0;
  for (let x = 0; x < 2000; x += 37) for (let y = 0; y < 1200; y += 29) {
    expect(fogAt(x, y, 3, WEATHER.sunny)).toBe(0);
    const a = fogAt(x, y, 3, WEATHER.haze);
    expect(a).toBeGreaterThanOrEqual(0);
    most = Math.max(most, a);
    if (a > 0.05) covered++;
    n++;
  }
  expect(covered / n).toBeGreaterThan(0.15);
  expect(covered / n).toBeLessThan(0.75);
  expect(most).toBeLessThan(0.7);
});

test('the fog banks drift downwind over time', () => {
  const w = { ...WEATHER.haze, windDir: 0 };
  // what sits at x now sits further right later
  let same = 0, n = 0;
  for (let x = 0; x < 1000; x += 23) for (let y = 0; y < 600; y += 31) {
    if (Math.abs(fogAt(x, y, 0, w) - fogAt(x + 80, y, 80 / (8 * (1 + 3 * w.windBase)), w)) < 0.12) same++;
    n++;
  }
  expect(same / n).toBeGreaterThan(0.6);
});
