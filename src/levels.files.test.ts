import { expect, it } from 'vitest';
import { levelFile, MADE } from './levels';
import { problems, readLevel, writeLevel } from './world/levelFile';

// The levels that come with the game open, can be finished, and lose nothing when they are saved again.
it.each(MADE.map((l) => l.file!))('%s can be played to the end and saved', (file) => {
  const l = levelFile(file), again = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(problems(l)).toEqual([]);
  expect(writeLevel(readLevel(again))).toEqual(again);
});
