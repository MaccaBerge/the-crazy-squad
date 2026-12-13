import { expect, test } from 'vitest';
import { fillHoles, inside, windAt } from './title.mjs';

test('fillHoles fills a hole with the colours round it and leaves the rest alone', () => {
  const w = 5, h = 5, rgb = new Uint8Array(w * h * 3), hole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) rgb.set(i % w < 2 ? [200, 0, 0] : [0, 0, 200], i * 3); // red left, blue right
  hole[2 * w + 2] = 1;
  rgb.set([0, 255, 0], (2 * w + 2) * 3); // the hole's own colour must not leak in
  const out = fillHoles(w, h, rgb, hole);
  expect(out[(2 * w + 2) * 3 + 1]).toBe(0);
  expect(out[(2 * w + 2) * 3] + out[(2 * w + 2) * 3 + 2]).toBeGreaterThan(150);
  expect([...out.subarray(0, 3)]).toEqual([200, 0, 0]);
});

test('windAt: nothing inside r0 or outside the fan, full past r1, moving across the fan', () => {
  const fans = [{ c: [0, 0], r0: 10, r1: 20, a0: 150, a1: 210, gain: 1 }]; // pointing left
  expect(windAt(fans, -5, 0)[0]).toBe(0);
  expect(windAt(fans, 30, 0)[0]).toBe(0);
  const [k, dx, dy] = windAt(fans, -30, 0);
  expect(k).toBe(1);
  expect(Math.abs(dx)).toBeCloseTo(0);
  expect(Math.abs(dy)).toBeCloseTo(1);
});

test('inside: a point in a triangle, one out', () => {
  expect(inside([[0, 0], [10, 0], [0, 10]], 2, 2)).toBe(true);
  expect(inside([[0, 0], [10, 0], [0, 10]], 8, 8)).toBe(false);
});
