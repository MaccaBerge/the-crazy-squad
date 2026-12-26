import { expect, test } from 'vitest';
import { WEATHER, type WindParams } from '../../nature/weather';
import { windAt } from '../../nature/wind';
import { gustLines } from './gusts';
import { flora, FLORA_IDS } from './pack';
import { leanOf } from './poses';

const at = { x: 40, y: 70 }, times = Array.from({ length: 400 }, (_, i) => i * 0.31);
const leans = (id: (typeof FLORA_IDS)[number], p: WindParams) => times.map((t) => leanOf(flora(id), windAt(at.x, at.y, t, p).x, t, at)).sort((a, b) => a - b);
const middle = (l: number[]) => l[l.length >> 1];

test('a storm bends trees all the time and lashes them in gusts, while a breeze hardly moves them', () => {
  const storm = leans('twilight-spruce', WEATHER.storm), breeze = leans('twilight-spruce', WEATHER.sunny);
  expect(Math.max(...breeze)).toBeLessThan(5);
  expect(middle(storm)).toBeGreaterThan(5);
  expect(storm[Math.floor(storm.length * 0.95)]).toBeGreaterThan(2 * middle(storm));
  expect(storm[0]).toBeGreaterThan(0); // and never against the wind
});

test('nothing bends to the ground, stones stand still, and feet push plants either way', () => {
  for (const id of FLORA_IDS) { const a = flora(id), tall = a.anchor[1] - a.bounds[1], top = leanOf(a, 1, 3, at, 3) * (tall / a.anchor[1]) ** 2; expect(top, id).toBeLessThanOrEqual(0.6 * tall + 0.5); if (!a.wind) expect(top, id).toBe(0); }
  expect(leanOf(flora('twilight-grass-clump'), 0, 0, { x: 0, y: 0 }, 6)).toBe(-leanOf(flora('twilight-grass-clump'), 0, 0, { x: 0, y: 0 }, -6));
});

test('lines of wind show in a storm and not in a breeze, only over the level, and stay with it when the view moves', () => {
  const lines = (p: WindParams, x: number, t = 7) => { const out = new Set<string>(); gustLines({ w: 40, h: 40 }, { x, y: 200, w: 400, h: 240 }, t, (a, b) => windAt(a, b, t, p), (a, b) => { out.add(`${a},${b}`); expect(Math.abs(a)).toBeLessThanOrEqual(2 * b + 2); }); return out; };
  expect(times.some((t) => lines(WEATHER.sunny, -200, t).size > 0)).toBe(false);
  const here = lines(WEATHER.storm, -200), moved = lines(WEATHER.storm, -100);
  expect(here.size).toBeGreaterThan(10);
  for (const p of moved) if (+p.split(',')[0] < 190) expect(here.has(p)).toBe(true);
});
