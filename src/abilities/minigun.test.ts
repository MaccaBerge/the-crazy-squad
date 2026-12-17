import { expect, test } from 'vitest';
import { Minigun, MINIGUN, scrapShot } from './minigun';

test('spins up, then fires at its rate', () => {
  const g = new Minigun();
  let shots = 0, first = -1;
  for (let i = 0; i < 60 * 4; i++) {
    const n = g.tick(1 / 60);
    if (n && first < 0) first = i / 60;
    shots += n;
  }
  expect(first).toBeGreaterThanOrEqual(MINIGUN.spinUp - 1 / 60);
  expect(shots).toBeGreaterThanOrEqual(Math.floor((4 - MINIGUN.spinUp) * MINIGUN.rate) - 1);
  expect(shots).toBeLessThanOrEqual(Math.ceil((4 - MINIGUN.spinUp) * MINIGUN.rate));
});

test('a long step still owes its shots', () => {
  const g = new Minigun();
  g.tick(MINIGUN.spinUp);
  expect(g.tick(0.5)).toBe(5);
});

test('shots hurt dogs, spread within the cone and fly their range', () => {
  for (const r of [0, 0.5, 1]) {
    const s = scrapShot({ x: 0, y: 0 }, { x: 1, y: 0 }, r);
    expect(s.back && s.scrap).toBe(true);
    expect(s.damage).toBe(MINIGUN.damage);
    expect(Math.abs((Math.atan2(s.vel.y, s.vel.x) * 180) / Math.PI)).toBeLessThanOrEqual(MINIGUN.spread + 1e-9);
    expect(Math.hypot(s.vel.x, s.vel.y) * s.life!).toBeCloseTo(MINIGUN.range);
  }
});
