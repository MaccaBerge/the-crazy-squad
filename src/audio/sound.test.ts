import { expect, test } from 'vitest';
import { LEVELS } from '../levels';
import { FILES, SFX } from './sound';

test('every sound file is a known effect or a level track (catches typos in file names)', () => {
  const known = new Set<string>([...Object.keys(SFX), ...LEVELS.flatMap((l) => (l.music ? [l.music] : []))]);
  for (const name of Object.keys(FILES)) expect(known, `src/audio/sounds/${name}: no effect or level uses this name`).toContain(name);
});
