import { expect, test } from 'vitest';
import { newPainterly, readLevel, writeLevel } from '../levelFile';
import { paintSnow } from '../snow';
import { coverOf, partOf, snowAt, snowsAt } from './cover';

const at = (x: number, y: number) => ({ x: (x + 0.5) * 16, y: (y + 0.5) * 16 });

test('more snow in the level is more snow everywhere, and most on high land', () => {
  const l = newPainterly('Winter', 12), { grid: g } = l;
  g.tiles[5 * 12 + 5].h = 8;
  const deep = [0, 5, 30, 60, 100].map((snow) => snowAt(g, coverOf({ snow, line: 0 }), at(1, 1)));
  expect(deep).toEqual([...deep].sort((a, b) => a - b));
  expect(deep[0]).toBeLessThan(-1);
  expect(deep[4]).toBeGreaterThan(1);
  const c = coverOf({ snow: 20, line: 0 });
  expect(snowAt(g, c, at(5, 5))).toBeGreaterThan(snowAt(g, c, at(1, 1)));
});

test('below the snow line it is green and rains, above it is white and snows', () => {
  const { grid: g } = newPainterly('Peak', 12), w = { snow: 70, line: 5 }, c = coverOf(w);
  g.tiles[5 * 12 + 5].h = 6;
  expect(snowAt(g, c, at(1, 1))).toBeLessThan(0);
  expect(snowAt(g, c, at(5, 5))).toBeGreaterThan(0.4);
  expect([snowsAt(w, false, 0), snowsAt(w, false, 96), snowsAt({ snow: 0, line: 5 }, true, 0), snowsAt({ snow: 0, line: 0 }, false, 0)]).toEqual([false, true, true, false]);
});

test('a painted spot keeps its snow, or stays bare, whatever the level has', () => {
  const l = newPainterly('Camp', 12), { grid: g } = l;
  paintSnow(g, [{ x: 3, y: 3 }], 0);
  paintSnow(g, [{ x: 8, y: 8 }], 3);
  expect(snowAt(g, coverOf({ snow: 100, line: 0 }), at(3, 3))).toBeLessThan(0);
  expect(snowAt(g, coverOf({ snow: 0, line: 0 }), at(8, 8))).toBeGreaterThan(1);
  l.weather.snow = 55, l.weather.line = 3;
  const file = JSON.parse(JSON.stringify(writeLevel(l)));
  expect([file.format, file.weather.snow, file.weather.line, file.snow[3][3], file.snow[8][8]]).toEqual([30, 55, 3, '0', '3']);
  expect(readLevel(file)).toEqual(l);
  paintSnow(g, [{ x: 3, y: 3 }], undefined);
  expect(g.tiles[3 * 12 + 3].snow).toBeUndefined();
});

test('snow builds up from none to all of it, and what was painted lies there all along', () => {
  const l = newPainterly('Storm', 12), { grid: g } = l, all = coverOf({ snow: 60, line: 0 });
  paintSnow(g, [{ x: 8, y: 8 }], 3);
  const deep = [0, 0.3, 0.7, 1].map((share) => snowAt(g, partOf(all, share), at(1, 1)));
  expect(deep).toEqual([...deep].sort((a, b) => a - b));
  expect([deep[0] < 0, deep[3]]).toEqual([true, snowAt(g, all, at(1, 1))]);
  expect(snowAt(g, partOf(all, 0), at(8, 8))).toBeGreaterThan(1);
});

test('blizzards, drifts and snow that builds up come back from the file, and make it format 31', () => {
  const made = (w: object) => { const l = newPainterly('Peak', 12); Object.assign(l.weather, { snow: 50 }, w); const file = JSON.parse(JSON.stringify(writeLevel(l))); expect(readLevel(file)).toEqual(l); return file.format; };
  expect([{}, { rain: 'blizzard' }, { drift: 0 }, { builds: true }].map(made)).toEqual([30, 31, 31, 31]);
  expect([coverOf({ snow: 50, line: 0, drift: 80, blows: 'left' }).drift, coverOf({ snow: 50, line: 0, drift: 80, blows: 'right' }).drift]).toEqual([-0.8, 0.8]);
});
