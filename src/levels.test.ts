import { expect, test, vi } from 'vitest';
import { levelById, levelFile, LEVELS, MADE, nextLevel, offRoute, type LevelDef } from './levels';
import { newLevel } from './world/levelFile';

const maps = Object.keys(import.meta.glob('/public/assets/maps/*.tmj')).map((p) => p.match(/([^/]+)\.tmj$/)![1]);

test('every level has a map or a level file, and ids are unique', () => {
  for (const l of LEVELS) l.map ? expect(maps).toContain(l.map) : levelFile(l.file!);
  const ids = [...LEVELS, ...MADE].map((l) => l.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('finishing a level unlocks the one after it, and a level off the route unlocks none', () => {
  expect(nextLevel(LEVELS[0])).toBe(LEVELS[1]);
  expect(nextLevel(LEVELS.at(-1)!)).toBeUndefined();
  expect(nextLevel({ id: 'made:x', file: 'x', name: 'X' })).toBeUndefined();
});

test('level files without a place on the route follow it, and a broken one is left out', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const route: LevelDef[] = [{ id: 'river', file: 'river', name: 'The River' }];
  const read = (file: string) => { if (file === 'broken') throw new Error('This is not a level.'); return newLevel(`Level ${file}`); };
  expect(offRoute(['river', 'broken', 'hill'], route, read)).toEqual([{ id: 'made:hill', file: 'hill', name: 'Level hill' }]);
  expect(error).toHaveBeenCalledOnce();
  error.mockRestore();
});

test('an unknown level is no level', () => {
  expect(levelById('made:nope')).toBeUndefined();
  expect(() => levelFile('toString')).toThrow('There is no level file');
});
