import { expect, test } from 'vitest';
import { fillHoles } from './title.mjs';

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
