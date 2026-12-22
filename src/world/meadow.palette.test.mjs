// The meadow's colours are palette colours (docs/art-style.md rule 1).
import { expect, test } from 'vitest';
import { colors } from '../../art/palette.mjs';
import { BANDS } from './meadow';

test('every meadow band colour is in the palette', () => {
  for (const c of BANDS.flat()) expect(colors).toContain(c);
});
