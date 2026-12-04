import { expect, test } from 'vitest';
import { LEVELS } from './levels';

const maps = Object.keys(import.meta.glob('/public/assets/maps/*.tmj')).map((p) => p.match(/([^/]+)\.tmj$/)![1]);

test('every level has a map, and ids are unique', () => {
  for (const l of LEVELS) expect(maps).toContain(l.map);
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
});
