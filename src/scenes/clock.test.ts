import { expect, test, vi } from 'vitest';

vi.mock('phaser', () => ({ Scene: class {} }));
const { clock } = await import('./CompleteScene');

test('clock rounds to tenths before splitting minutes', () => {
  expect(clock(119.97)).toBe('2:00.0');
  expect(clock(8.76)).toBe('0:08.8');
  expect(clock(61.04)).toBe('1:01.0');
});
