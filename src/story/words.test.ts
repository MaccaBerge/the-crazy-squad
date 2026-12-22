import { expect, test, vi } from 'vitest';
vi.mock('phaser', () => ({}));
import { plain } from '../ui/font';
import { wrap } from './words';

test('lines break between words, and a word too long for a line is cut', () => {
  expect(wrap('Who let the dogs out', 8)).toEqual(['Who let', 'the dogs', 'out']);
  expect(wrap('  Aaaaaaaaaah! Run ', 6)).toEqual(['Aaaaaa', 'aaaah!', 'Run']);
  expect(wrap('', 6)).toEqual([]);
});

test('typed text turns into letters the pixel font has', () => {
  expect(plain('“Hør her” – café…')).toBe('"Hør her" - cafe...');
  expect(plain('Øl & kos 🐶\nJa')).toBe('Øl & kos  Ja');
});
