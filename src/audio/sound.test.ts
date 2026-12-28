import { expect, test } from 'vitest';
import { LEVELS } from '../levels';
import { LOOPS, TRACKS } from '../world/levelSound';
import { LAYER_FILES, LOOP_FILES, MUSIC_FILES, SFX, TAKES } from './sound';

test('every sound file is a known effect or a level track (catches typos in file names)', () => {
  const known = new Set<string>([...Object.keys(SFX), ...LEVELS.flatMap((l) => (l.music ? [l.music] : []))]);
  for (const name of TAKES.keys()) expect(known, `src/audio/sounds/${name}: no effect or level uses this name`).toContain(name);
});

test('all the music and nature sounds a level can have are there', () => {
  expect(Object.keys(MUSIC_FILES).sort()).toEqual([...TRACKS].sort());
  expect(Object.keys(LOOP_FILES).sort()).toEqual([...LOOPS].sort());
});

test('every layer belongs to a piece, for a mood there is', () => {
  for (const name of Object.keys(LAYER_FILES)) expect(['theme', ...TRACKS.flatMap((t) => [`${t}-tense`, `${t}-fight`])]).toContain(name);
});

test('every effect has a sound', () => {
  expect(Object.keys(SFX).filter((k) => !TAKES.has(k as keyof typeof SFX))).toEqual([]);
});
