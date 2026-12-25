import { expect, test } from 'vitest';
import { readCard, toFlora } from '../../library/card';
import { TILE } from '../constants';
import { project, STEP } from '../iso';
import { newLevel, readLevel, writeLevel } from '../levelFile';
import type { Curtain } from './drops';
import { afloat, Ripples } from './ripples';
import { Leaves, shedOf, spotsIn, type Crown } from './leaves';
import { nearest } from './moment';
import { flora } from './pack';

const level = (h = 0) => { const l = newLevel('leaves', 16); for (const t of l.grid.tiles) t.h = h; return l.grid; };
const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const view = { x: -400, y: -200, w: 800, h: 700 };
const crown = (x: number, y: number, z = 0): Crown => { const p = project(x * TILE, y * TILE, z); return { ...p, z, shed: 1, spots: [{ x: 0, y: -60, c: 3 }] }; };
const run = (leaves: Leaves, grid: ReturnType<typeof level>, crowns: Crown[], wind: number, seconds: number, many = 1, splash?: Parameters<Leaves['step']>[6]) => { for (let t = 0; t < seconds; t += 0.05) leaves.step(0.05, grid, view, crowns, () => ({ x: wind, y: 0 }), many, splash); };

test('leaves come off trees that have them, and hardly off needles, stones and dead wood', () => {
  const lib = (id: string, group: string) => toFlora(readCard({ format: 1, id, name: id, group, frame: [96, 96], foot: [48, 90], blocks: [0.5, 0.5] }).card!);
  expect(shedOf(flora('twilight-old-oak'))).toBeGreaterThan(shedOf(flora('twilight-silver-birch')));
  expect(shedOf(flora('twilight-silver-birch'))).toBeGreaterThan(shedOf(flora('twilight-spruce')));
  for (const id of ['twilight-stump', 'twilight-moss-boulder', 'twilight-grass-tuft'] as const) expect(shedOf(flora(id))).toBe(0);
  expect(shedOf(lib('red-maple', 'tree'))).toBeGreaterThan(shedOf(lib('tall-pine', 'tree')));
  expect([shedOf(lib('dead-tree', 'tree')), shedOf(lib('old-well', 'prop'))]).toEqual([0, 0]);
});

test('a leaf has a colour of the crown it fell from, never of the trunk or of bark up in the crown', () => {
  const a = { ...flora('twilight-old-oak'), w: 4, h: 10, anchor: [2, 9], bounds: [0, 0, 4, 10] }, px = new Uint8Array(4 * 10 * 4);
  const paint = (x: number, y: number, c: number[]) => px.set([...c, 255], (y * 4 + x) * 4);
  for (let x = 0; x < 4; x++) paint(x, 1, [10, 30, 60]), paint(x, 2, [40, 140, 190]), paint(x, 3, [40, 140, 190]), paint(x, 7, [160, 70, 40]), paint(x, 8, [160, 70, 40]);
  paint(0, 3, [160, 70, 40]); // a branch
  expect(new Set(spotsIn(a, px, 4, 0).map((s) => s.c))).toEqual(new Set([nearest(0x288cbe)]));
  const l = new Leaves(seeded()), g = level(), red = nearest(0xa04628), gold = nearest(0xd5ae4e), own = (x: number, c: number) => ({ ...crown(x, 8), spots: [{ x: 0, y: -60, c }] });
  run(l, g, [own(4, red), own(12, gold)], 0, 20);
  for (const { dot } of l.drawn(g, view)) expect(dot.c).toBe(dot.x < 0 ? red : gold); // each its own tree's
});

test('they blow downwind, further in strong wind, and there are more of them', () => {
  const far = (wind: number) => { const l = new Leaves(seeded()), g = level(); run(l, g, [crown(8, 8)], wind, 30); const at = l.drawn(g, view).map((d) => d.dot.x); return { mean: at.reduce((a, b) => a + b, 0) / at.length, n: l.count }; };
  expect(far(0.8).mean).toBeGreaterThan(far(0.1).mean + 30);
  expect(far(-0.8).mean).toBeLessThan(-30);
  expect(far(0.8).n).toBeGreaterThan(far(0).n);
});

test('they are in the air at once when a level opens. Those in the air still land when there shall be none, and new ones come one by one', () => {
  const l = new Leaves(seeded()), g = level(), crowns = Array.from({ length: 12 }, (_, i) => crown(i + 2, 8));
  run(l, g, crowns, 0.2, 0.05);
  expect(l.count).toBeGreaterThan(5);
  run(l, g, crowns, 0.2, 0.05, 0);
  expect(l.count).toBeGreaterThan(5);
  run(l, g, crowns, 0.2, 30, 0);
  expect(l.count).toBe(0);
  run(l, g, crowns, 0.2, 0.05);
  expect(l.count).toBeLessThan(3);
});

test('they land on the ground that is really there, and lie under whoever walks', () => {
  const high = level(2), l = new Leaves(seeded());
  for (let y = 0; y < 16; y++) for (let x = 10; x < 16; x++) high.tiles[y * 16 + x].h = 0; // a cliff, down to the right
  run(l, high, [crown(9.5, 8, 2 * STEP)], 0.9, 40);
  const live = (l as unknown as { live: { on: number; x: number; y: number; z: number }[] }).live;
  expect(new Set(live.map((b) => b.on))).toContain(0);
  for (const { dot, key } of l.drawn(high, view)) expect(Number.isFinite(key) && Number.isFinite(dot.y)).toBe(true);
  const flat = new Leaves(seeded()), g = level();
  run(flat, g, [crown(8, 8)], 0, 30);
  run(flat, g, [], 0, 3); // the last ones may still fall
  expect(flat.drawn(g, view).some((d) => d.key < -1e6)).toBe(true);
});

test('one that comes down on water makes a ring and is gone', () => {
  const g = level(), l = new Leaves(seeded());
  for (const t of g.tiles) (t.water = true), (t.ground = 'water');
  let rings = 0;
  run(l, g, [crown(8, 8)], 0.2, 30, 1, () => void rings++);
  expect(rings).toBeGreaterThan(3);
  expect((l as unknown as { live: { z: number }[] }).live.every((b) => b.z > 0)).toBe(true);
});

test('on clear water it floats inside the shore, is pushed away from what lands beside it, and goes under in the end', () => {
  const g = level(), water = new Ripples(g), l = new Leaves(seeded());
  g.tiles.forEach((t, i) => { const x = i % g.w, y = Math.floor(i / g.w); if (x > 2 && y > 2 && x < g.w - 3 && y < g.h - 3) (t.water = true), (t.ground = 'water'); });
  const live = (l as unknown as { live: { x: number; y: number; on: number; z: number; afloat?: object }[] }).live;
  run(l, g, [crown(8, 8)], 0.6, 25, 4, () => water);
  const on = live.filter((b) => b.afloat);
  expect(on.length).toBeGreaterThan(2);
  expect(on.every((b) => afloat(g, b.x, b.y, b.on))).toBe(true);
  const one = on[0], was = one.x;
  water.land(one.x - 8, one.y, 0, 5, 1.6);
  expect(water.drift(was, one.y, 0).x).toBeGreaterThan(3);
  run(l, g, [], 0, 40, 0, () => water);
  expect(live.length).toBe(0);
});

test('a waterfall makes ripples where it is in view, and each is handed on once', () => {
  const water = new Ripples(level(), [{ a: { x: 0, y: 50 }, b: { x: 40, y: 70 }, z: 0 } as Curtain], seeded());
  for (let i = 0; i < 100; i++) water.step(0.1, { ...view, x: 5000 });
  expect(water.take()).toEqual([]);
  for (let i = 0; i < 100; i++) water.step(0.1, view);
  expect(water.take().length).toBeGreaterThan(20);
  expect(water.take()).toEqual([]);
});

test('a level with its own number of leaves has format 18, and comes back the same', () => {
  const l = newLevel('x', 8);
  l.weather.leaves = 'many';
  const file = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(file.format).toBe(18);
  expect(readLevel(file)).toEqual(l);
});
