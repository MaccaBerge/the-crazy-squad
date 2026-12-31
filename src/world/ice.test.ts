import { expect, test } from 'vitest';
import { freezeOver, HOLDS, openWater, ThinIce } from './ice';
import { fitsFeet, tileAt } from './iso';
import { makeTile, newPainterly, readLevel, writeLevel, type Level } from './levelFile';
import { everywhere, ICE, paintSnow } from './snow';
import { surveyWay } from './way';

const at = (x: number, y: number) => ({ x: (x + 0.5) * 16, y: (y + 0.5) * 16 }), feet = { w: 10, h: 6 };
/** A river at x 5 and 6, between the start and the exit. */
const river = (change: (l: Level) => void = () => {}) => {
  const l = newPainterly('River', 12);
  for (let y = 0; y < 12; y++) for (const x of [5, 6]) l.grid.tiles[y * 12 + x] = makeTile(0, '~')!;
  Object.assign(l.things[0], { x: 1, y: 5 }), l.things.push({ kind: 'exit', x: 10, y: 5 });
  change(l);
  return l;
};

test('a frozen river can be crossed, but not where it stays open', () => {
  expect(surveyWay(river()).stops.map((s) => s.why)).toEqual(['water']);
  expect(surveyWay(river((l) => { l.weather.ice = true; })).stops).toEqual([]);
  expect(surveyWay(river((l) => { l.weather.ice = true, paintSnow(l.grid, everywhere(l.grid), ICE); })).stops.map((s) => s.why)).toEqual(['water']);
  expect(surveyWay(river((l) => { paintSnow(l.grid, [{ x: 5, y: 2 }, { x: 6, y: 2 }], 12); })).stops).toEqual([]);
});

test('water takes ice and land takes snow, and both come back from the file', () => {
  const l = river((r) => { paintSnow(r.grid, everywhere(r.grid), 3), paintSnow(r.grid, [{ x: 5, y: 1 }, { x: 4, y: 1 }], 11); });
  expect([4, 5, 6].map((x) => tileAt(l.grid, x, 1)!.snow)).toEqual([3, 1, undefined]);
  const file = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(file.format).toBe(32);
  expect(readLevel(file)).toEqual(l);
  l.weather.ice = true;
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l))))).toEqual(l);
});

test('thin ice breaks under who lingers, never under who walks over it once, and Jonas mends it', () => {
  const { grid: g } = river((l) => paintSnow(l.grid, everywhere(l.grid), 11)), ice = new ThinIce(g), p = at(5, 5);
  freezeOver(g, false);
  expect(fitsFeet(g, p, feet)).toBe(true);
  for (let i = 0; i < 16; i++) ice.bear(p, 1 / 60); // a tile takes a walk of 0.27 s
  expect(openWater(g, p)).toBe(false);
  const seen = [];
  for (let s = 0; s < HOLDS; s += 1 / 60) seen.push(ice.bear(p, 1 / 60)?.how);
  expect(seen.filter(Boolean)).toEqual([2, 'breaks']);
  expect([openWater(g, p), openWater(g, at(6, 5)), fitsFeet(g, p, feet)]).toEqual([true, false, false]);
  expect(ice.mend(at(9, 9), 24)).toEqual([]);
  expect(ice.mend(at(4, 5), 24)).toEqual([{ x: 5, y: 5 }]);
  for (let i = 0; i < 200; i++) ice.bear(p, 1 / 60);
  expect(openWater(g, p)).toBe(false);
});
