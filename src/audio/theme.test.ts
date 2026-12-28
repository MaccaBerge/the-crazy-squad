import { expect, test } from 'vitest';
import { FITS, untilFit, Whisper } from './theme';

test('the theme waits for a bar where it fits, also over the end of the piece', () => {
  const fit = { bar: 2, on: [1, 5], move: 0 };
  expect(untilFit(fit, 0, 16)).toBe(2);
  expect(untilFit(fit, 3, 16)).toBe(7);
  expect(untilFit(fit, 11, 16)).toBe(7);
  expect(untilFit(FITS.woods!, 1, 24 * FITS.woods!.bar)).toBeCloseTo(6 * FITS.woods!.bar - 1);
});

test('it comes after a while of calm, then seldom', () => {
  const w = new Whisper(() => 0), count = (s: number, calm: boolean) => { let n = 0; for (let i = 0; i < s; i++) if (w.step(1, calm)) n++; return n; };
  expect(count(500, false)).toBe(0);
  expect(count(49, true)).toBe(0);
  expect(count(2, true)).toBe(1);
  expect(count(240, true)).toBe(2);
});
