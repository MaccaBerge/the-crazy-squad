import { expect, test } from 'vitest';
import { TILE } from '../constants';
import { project, type IsoGrid, type IsoTile } from '../iso';
import { Fish, roomy, shape, type FishAround, type Rise } from './fish';

const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** Grass with water where `wet` says, all at one height. */
const land = (wet: (x: number, y: number) => boolean, h = 0): IsoGrid => ({ w: 40, h: 40, tiles: Array.from({ length: 1600 }, (_, k): IsoTile => (wet(k % 40, Math.floor(k / 40)) ? { h, ground: 'water', water: true } : { h, ground: 'grass' })) });
const lake = (x: number, y: number) => x > 12 && x < 28 && y > 12 && y < 28;
const middle = project(20 * TILE, 20 * TILE), far = { x: 0, y: 0 };
const around = (more: Partial<FishAround> = {}): FishAround => ({ view: { x: middle.x - 240, y: middle.y - 135, w: 480, h: 270 }, squad: far, running: false, dogs: [], ...more });
const run = (fish: Fish, a: FishAround, seconds: number, each?: () => void) => { const all: Rise[] = []; for (let t = 0; t < seconds; t += 0.05) all.push(...fish.step(0.05, a)), each?.(); return all; };

test('fish keep to the water, at any height, and never grow too many', () => {
  for (const [wet, h] of [[lake, 0], [lake, 2], [(x: number) => x === 20 || x === 21, 0]] as const) {
    const g = land(wet, h), fish = new Fish(g, seeded());
    run(fish, around({ view: { ...around().view, y: middle.y - 135 - h * 16 } }), 120, () => { expect(fish.all.length).toBeLessThanOrEqual(16); for (const f of fish.all) expect(roomy(g, f.x, f.y, f.z, 4)).toBe(true); });
    expect(fish.all.length).toBeGreaterThan(2);
  }
  const dry = new Fish(land(() => false), seeded());
  expect(run(dry, around(), 20)).toEqual([]);
  expect(dry.drawn(around().view)).toEqual([]);
});

test('they shoot off from whoever comes to the bank and from what hits the water', () => {
  const fish = new Fish(land(lake), seeded());
  run(fish, around(), 5);
  const f = fish.all[0], from = { x: f.x + 12, y: f.y }, was = Math.hypot(f.x - from.x, f.y - from.y);
  fish.scare(from);
  run(fish, around(), 0.6);
  expect(Math.hypot(f.x - from.x, f.y - from.y)).toBeGreaterThan(was + 15);
  const squad = { x: 20 * TILE, y: 20 * TILE };
  run(fish, around({ squad }), 4);
  for (const o of fish.all) expect(Math.hypot(o.x - squad.x, o.y - squad.y)).toBeGreaterThan(1.5 * TILE);
});

test('in a river they face the current and hold their place', () => {
  const fish = new Fish(land((x) => x > 17 && x < 23), seeded()), a = around({ current: () => ({ x: 0, y: 1 }) });
  run(fish, a, 6);
  const was = fish.all.map((f) => ({ f, x: f.x, y: f.y }));
  run(fish, a, 5);
  expect(was.length).toBeGreaterThan(2);
  for (const { f, x, y } of was) { expect(Math.sin(f.dir)).toBeLessThan(-0.85); expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(40); }
});

test('now and then one leaps: a splash as it leaves the water and one as it falls back', () => {
  const g = land(lake), fish = new Fish(g, seeded());
  let shown = 0;
  const big = run(fish, around(), 240, () => { shown = Math.max(shown, fish.over(around().view).length); }).filter((r) => r.big);
  expect(big.length).toBeGreaterThan(5);
  expect(big.length).toBeLessThan(30);
  expect(shown).toBeGreaterThan(3); // the water mirrors it
  for (const r of big) expect(roomy(g, r.x, r.y, r.z, 4)).toBe(true);
});

test('its body is one piece of about its length, whichever way it swims', () => {
  for (let i = 0; i < 16; i++) {
    const way = project(Math.cos(i * 0.4), Math.sin(i * 0.4)), rows = shape(way, 16, Math.sin(i), Math.cos(i), 0, 1.7), px = rows.reduce((n, r) => n + r.w, 0);
    expect(px).toBeGreaterThan(18);
    expect(px).toBeLessThan(110);
    const ys = [...new Set(rows.map((r) => r.y))];
    expect(Math.max(...ys) - Math.min(...ys)).toBe(ys.length - 1);
  }
});
