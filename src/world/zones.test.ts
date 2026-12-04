import { expect, test } from 'vitest';
import { inside, readZones, reviveHp } from './zones';

test('readZones keeps known zone classes only', () => {
  const zones = readZones([
    { id: 1, type: 'Checkpoint', x: 10, y: 20, width: 32, height: 16 },
    { id: 2, type: 'LevelExit', x: 0, y: 0, width: 8, height: 8 },
    { id: 3, type: 'Mystery', x: 0, y: 0, width: 8, height: 8 },
  ]);
  expect(zones.map((z) => z.kind)).toEqual(['Checkpoint', 'LevelExit']);
  expect(zones[0]).toEqual({ kind: 'Checkpoint', id: 1, x: 10, y: 20, w: 32, h: 16, props: {} });
});

test('inside counts the edges', () => {
  const z = { kind: 'LevelExit' as const, id: 1, x: 10, y: 10, w: 10, h: 10, props: {} };
  expect(inside(z, { x: 10, y: 20 })).toBe(true);
  expect(inside(z, { x: 15, y: 15 })).toBe(true);
  expect(inside(z, { x: 21, y: 15 })).toBe(false);
});

test('reviveHp: as at the checkpoint, the downed back at half', () => {
  expect(reviveHp([80, 0, 35, 0], [100, 100, 70, 75])).toEqual([80, 50, 35, 38]);
});
