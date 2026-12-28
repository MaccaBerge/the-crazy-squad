import { expect, test } from 'vitest';
import { levelFile } from '../levels';
import { TILE } from '../world/constants';
import { toIsoLevel } from '../world/levelFile';
import { footDown, stepOn } from './steps';

test('each kind of ground in Twilight Crossing sounds like itself', () => {
  const { grid } = toIsoLevel(levelFile('twilight-crossing')), on = (x: number, y: number) => stepOn(grid, { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
  expect(on(20, 8)).toBe('step-wood'); // the north bridge
  expect(on(3, 38)).toBe('step-leaves'); // under the trees
  expect(on(2, 14)).toBe('step-earth'); // the trail
  expect(on(22, 4)).toBe('step-stone');
  expect(on(15, 29)).toBe('step-grass');
});

test('two steps to a round of the walk and the run, also when frames were skipped', () => {
  for (const n of [6, 8]) expect(Array.from({ length: n }, (_, i) => footDown(n, i, (i + 1) % n)).filter(Boolean)).toHaveLength(2);
  expect(footDown(6, 0, 3)).toBe(true);
  expect(footDown(6, 3, 3)).toBe(false);
});
