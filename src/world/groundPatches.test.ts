import { expect, test } from 'vitest';
import { noise, patchAt } from './groundPatches';

test('noise is deterministic and stays in 0..1', () => {
  for (let i = 0; i < 200; i++) {
    const n = noise(i * 13, i * 7, 96, 1);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThanOrEqual(1);
    expect(noise(i * 13, i * 7, 96, 1)).toBe(n);
  }
});

test('a field gets both dark and light patches, and plain ground between them', () => {
  const seen = new Set<string>();
  for (let y = 0; y < 800; y += 8) for (let x = 0; x < 800; x += 8) seen.add(patchAt(x, y));
  expect([...seen].sort()).toEqual(['dark', 'light', 'none']);
});

test('patches are chunky: both pixels of a 2 px block agree', () => {
  for (let y = 0; y < 200; y += 2) for (let x = 0; x < 200; x += 2) expect(patchAt(x + 1, y + 1)).toBe(patchAt(x, y));
});
