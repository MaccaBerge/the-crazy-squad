import { expect, test } from 'vitest';
import { sum, type Beat } from './numbers';

const steady = (n: number, gap = 1000 / 60, work = 4): Beat[] => Array.from({ length: n }, () => ({ gap, work }));

test('a steady picture is smooth, on a fast screen too', () => {
  expect(sum([])).toBeUndefined();
  expect(sum(steady(300))).toMatchObject({ fps: 60, says: 'Smooth', work: 4 });
  expect(sum(steady(300))!.why).toBeUndefined();
  expect(sum(steady(600, 1000 / 120))).toMatchObject({ fps: 120, says: 'Smooth' });
});

test('one long frame is a stutter, and stays the longest after the last second', () => {
  const s = sum([...steady(100), { gap: 90, work: 80 }, ...steady(150)])!;
  expect(s).toMatchObject({ fps: 60, says: 'Small stutters', longest: 90, why: 'code' });
});

test('it tells our code from what is waited for', () => {
  expect(sum(steady(100, 50, 45))).toMatchObject({ fps: 20, says: 'Not smooth', why: 'code' });
  expect(sum(steady(100, 50, 5))).toMatchObject({ fps: 20, says: 'Not smooth', why: 'graphics' });
});
