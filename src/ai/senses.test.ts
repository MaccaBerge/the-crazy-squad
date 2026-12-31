import { expect, test } from 'vitest';
import { angleTo, Gaze, inView } from './senses';

const deg = Math.PI / 180;

test('a view has two edges, also where the angles begin again', () => {
  expect([39, 41].map((a) => inView(0, 40 * deg, a * deg))).toEqual([true, false]);
  expect([-150, 150, 100].map((a) => inView(180 * deg, 40 * deg, a * deg))).toEqual([true, true, false]);
  expect(inView(0, Math.PI, 180 * deg)).toBe(true);
  expect(angleTo({ x: 1, y: 1 }, { x: 1, y: 5 })).toBeCloseTo(90 * deg);
});

test('it turns the short way and looks to both sides of where it stands guard', () => {
  const g = new Gaze(170 * deg);
  g.step(0.05, -170 * deg, false);
  expect(Math.abs(g.at)).toBeGreaterThan(170 * deg);
  const seen: number[] = [], sweep = new Gaze(0);
  for (let i = 0; i < 600; i++) sweep.step(1 / 60, 0, true), seen.push(sweep.at);
  expect(Math.max(...seen)).toBeGreaterThan(40 * deg);
  expect(Math.min(...seen)).toBeLessThan(-40 * deg);
});
