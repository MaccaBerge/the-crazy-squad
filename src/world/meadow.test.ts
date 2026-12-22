import { expect, test } from 'vitest';
import { BANDS, bandAt, meadowPixels, noise } from './meadow';

test('noise is deterministic and stays in 0..1', () => {
  for (let i = 0; i < 200; i++) {
    const n = noise(i * 13, i * 7, 56, 1);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThanOrEqual(1);
    expect(noise(i * 13, i * 7, 56, 1)).toBe(n);
  }
});

test('a field has shade, sun and the bands between', () => {
  const seen = new Set<number>();
  for (let y = 0; y < 800; y += 8) for (let x = 0; x < 800; x += 8) seen.add(bandAt(x, y));
  expect([...seen].sort()).toEqual([0, 1, 2, 3]);
});

test('the meadow is deterministic and only uses its band colours', () => {
  const a = meadowPixels(96, 64), b = meadowPixels(96, 64);
  expect(a).toEqual(b);
  const allowed = new Set<number>(BANDS.flat());
  for (const c of new Set(a)) expect(allowed.has(c)).toBe(true);
});
