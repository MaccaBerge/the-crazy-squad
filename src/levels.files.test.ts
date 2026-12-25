import { expect, it } from 'vitest';
import { levelFile, LEVELS, MADE } from './levels';
import { readLevel, writeLevel } from './world/levelFile';
import { problems } from './world/way';

// The levels that come with the game open, can be finished, and lose nothing when they are saved again.
it.each([...LEVELS, ...MADE].flatMap((l) => l.file ?? []))('%s can be played to the end and saved', (file) => {
  const l = levelFile(file), again = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(problems(l)).toEqual([]);
  expect(writeLevel(readLevel(again))).toEqual(again);
});
