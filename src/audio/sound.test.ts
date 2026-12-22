import { expect, test } from 'vitest';
import { LEVELS } from '../levels';
import { LOOPS, TRACKS } from '../world/levelSound';
import { FILES, LOOP_FILES, MUSIC_FILES, SFX } from './sound';

test('every sound file is a known effect or a level track (catches typos in file names)', () => {
  const known = new Set<string>([...Object.keys(SFX), ...LEVELS.flatMap((l) => (l.music ? [l.music] : []))]);
  for (const name of Object.keys(FILES)) expect(known, `src/audio/sounds/${name}: no effect or level uses this name`).toContain(name);
});

test('all the music and nature sounds a level can have are there', () => {
  expect(Object.keys(MUSIC_FILES).sort()).toEqual([...TRACKS].sort());
  expect(Object.keys(LOOP_FILES).sort()).toEqual([...LOOPS].sort());
});
