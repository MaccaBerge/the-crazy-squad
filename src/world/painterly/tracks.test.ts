import { expect, test } from 'vitest';
import { newPainterly } from '../levelFile';
import { coverOf } from './cover';
import { EVEN, TRACK, Tracks } from './tracks';

const made = (snow: number) => { const { grid } = newPainterly('Walk', 40), t = new Tracks(grid, () => coverOf({ snow, line: 0 })); return t; };
const go = (t: Tracks, from: number, to: number) => { const who = {}; for (let x = from; x <= to; x += 2) t.walk(who, { x, y: 300 }); };
const trodden = (t: Tracks) => [...t.squares.values()].reduce((n, s) => n + s.px.filter((v) => v > EVEN).length, 0);

test('feet leave prints where snow lies, a furrow where it is deep, and nothing on bare ground', () => {
  const [bare, snow, deep] = [0, 50, 100].map((n) => { const t = made(n); go(t, 100, 200); return trodden(t); });
  expect(bare).toBe(0);
  expect(snow).toBeGreaterThan(80);
  expect(deep).toBeGreaterThan(4 * snow);
});

test('tracks go on from one square to the next, and only what changed is sent on', () => {
  const t = made(60);
  go(t, TRACK - 40, TRACK + 40);
  expect([t.square(0, 0)!.fresh!.x1 > TRACK - 10, t.square(1, 0)!.fresh!.x0 < 10]).toEqual([true, true]);
  expect(t.square(0, 0)!.fresh!.y1 - t.square(0, 0)!.fresh!.y0).toBeLessThan(12);
});

test('new snow fills them slowly, and Jonas\' ice at once', () => {
  const t = made(60);
  go(t, 100, 200);
  const before = trodden(t);
  for (let i = 0; i < 100; i++) t.update(0.1);
  expect(trodden(t)).toBe(before); // it doesn't snow
  t.snows = 1;
  for (let i = 0; i < 100; i++) t.update(0.1);
  expect(trodden(t)).toBeGreaterThan(before * 0.5);
  for (let i = 0; i < 700; i++) t.update(0.1);
  expect(trodden(t)).toBe(0);
  go(t, 100, 200), t.freeze({ x: 150, y: 300 }, 80);
  expect(trodden(t)).toBeLessThan(before * 0.3);
  const b = made(0); b.freeze({ x: 150, y: 300 }, 30);
  expect([b.lies({ x: 150, y: 300 }), b.lies({ x: 250, y: 300 })]).toEqual([true, false]);
});

test('deep snow is hard to walk in, and a path through it is not', () => {
  expect(made(40).heavy({ x: 150, y: 300 })).toBe(0);
  const t = made(100), fresh = t.heavy({ x: 150, y: 300 });
  expect(fresh).toBeGreaterThan(0.5);
  go(t, 100, 200);
  expect(t.heavy({ x: 150, y: 300 })).toBeLessThan(fresh / 3);
  expect(t.heavy({ x: 150, y: 330 })).toBe(fresh);
});

test('a nose finds the footprints of the squad and follows them to the end, until new snow fills them', () => {
  const t = made(60), who = {}, dog = {};
  for (let x = 100; x <= 300; x += 2) t.walk(who, { x, y: 300 }, 1, true);
  for (let x = 100; x <= 300; x += 2) t.walk(dog, { x, y: 400 });
  expect(t.scent({ x: 150, y: 400 })).toBeUndefined();
  let p = { x: 110, y: 312 };
  for (let i = 0; i < 40; i++) { const to = t.scent(p)!; expect(to.x).toBeGreaterThanOrEqual(p.x - 2); p = to; }
  expect(p.x).toBeGreaterThan(290);
  t.snows = 1;
  for (let i = 0; i < 800; i++) t.update(0.1);
  expect(t.scent({ x: 150, y: 300 })).toBeUndefined();
});
