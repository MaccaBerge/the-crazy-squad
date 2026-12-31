import { expect, it } from 'vitest';
import { finish } from '../../slices';
import type { IsoGrid } from '../iso';
import { flowOf, RUNS } from './flow';
import { likeOfWater, sameWater } from './waters';

const N = 40, inside = (x: number, y: number, r: number) => (i: number, j: number) => (i - x) ** 2 + (j - y) ** 2 < r * r;
function level(wet: (x: number, y: number) => boolean, high: (x: number, y: number) => number = () => 0) {
  const f = finish(flowOf({ w: N, h: N, tiles: Array.from({ length: N * N }, (_, k) => ({ h: high(k % N, Math.floor(k / N)), ground: 'grass', water: wet(k % N, Math.floor(k / N)) })) } as unknown as IsoGrid))!;
  return { flow: f, runs: f.subarray(0, 4 * N * N).filter((v, k) => k % 4 === 2 && v > 0).length, like: (x: number, y: number) => [...f.subarray(4 * (N * N + y * N + x), 4 * (N * N + y * N + x) + 4)] };
}

it('a pond lies still, whatever its size and also at the edge of the level', () => {
  for (const r of [1.5, 2.5, 3.2, 3.5, 3.9, 4.5, 6, 10]) for (const at of [20, 20.5, 0, 2]) expect([r, at, level(inside(at, 20, r)).runs]).toEqual([r, at, 0]);
  expect(level((x, y) => x > 9 && x < 30 && y > 9 && y < 30).runs).toBe(0); // nor do the corners of a lake run
  expect(level((x, y) => ((x - 20) / 7) ** 2 + ((y - 20) / 2.6) ** 2 < 1).runs).toBe(0);
});
/** How much it runs at a tile: 1 for a river as wide as it began. */
const runs = (wet: (x: number, y: number) => boolean, high?: (x: number) => number) => { const f = level(wet, high).flow; return (x: number, y: number) => f[4 * (y * N + x) + 2] / 255 / RUNS; };
const river = (_: number, y: number) => Math.abs(y - 20) < 2;
it('a river runs on through a pool, slower, and comes to rest in a lake', () => {
  const pool = runs((x, y) => river(x, y) || inside(20, 20, 4.6)(x, y)), lake = runs((x, y) => river(x, y) || inside(20, 20, 9)(x, y));
  expect(pool(20, 20)).toBeGreaterThan(0.2), expect(pool(20, 20)).toBeLessThan(0.8 * pool(4, 20));
  expect([lake(20, 20), lake(20, 27)]).toEqual([0, 0]);
  expect(lake(13, 20)).toBeGreaterThan(0.2), expect(lake(4, 20)).toBeCloseTo(1), expect(lake(36, 20)).toBeGreaterThan(0.9); // it runs out into the lake, and out of it again
});
it('it runs harder through a narrow place, and a broad river runs too', () => {
  const at = runs((x, y) => Math.abs(y - 20) < (Math.abs(x - 20) < 4 ? 1 : 3));
  expect(at(20, 20)).toBeGreaterThan(1.1), expect(at(5, 20)).toBeCloseTo(1, 1);
  expect(runs((_, y) => Math.abs(y - 20) < 5)(20, 20)).toBeCloseTo(1, 1);
});
it('it runs on both sides of an island', () => {
  const at = runs((x, y) => Math.abs(y - 20) < 5 && !(Math.hypot((x - 20) / 2, y - 20) < 2.2));
  for (const [x, y] of [[4, 16], [4, 24], [20, 16], [20, 24], [35, 20]]) expect(at(x, y)).toBeGreaterThan(0.6);
});
it('a bay beside it lies still, but a brook that joins it runs', () => {
  const bay = runs((x, y) => river(x, y) || (x > 16 && x < 23 && y > 20 && y < 29)), brook = runs((x, y) => river(x, y) || (x === 20 && y > 20 && y < 38));
  expect(bay(20, 20)).toBeGreaterThan(0.6), expect(bay(20, 28)).toBe(0), expect(brook(20, 30)).toBeCloseTo(1, 1);
});
it('a tarn lies still up to where it spills over', () => {
  const at = runs((x, y) => inside(8, 20, 5)(x, y) || (river(x, y) && x > 8 && x < 22) || inside(25, 20, 5)(x, y), (x) => (x < 18 ? 1 : 0));
  expect(at(7, 20)).toBe(0), expect(at(16, 20)).toBeGreaterThan(0.8), expect(at(30, 20)).toBeLessThan(0.1);
});
it('a river is faster the steeper and the narrower it is', () => {
  const pace = (wet: (x: number, y: number) => boolean, high?: (x: number) => number) => level(wet, high).like(20, 20)[0];
  const broad = pace((_, y) => Math.abs(y - 20) < 3), brook = pace((_, y) => y === 20), steep = pace((_, y) => Math.abs(y - 20) < 3, (x) => Math.floor(x / 10));
  expect(broad).toBeGreaterThan(0), expect(brook).toBeGreaterThan(broad), expect(steep).toBeGreaterThan(broad);
});
it('knows what each water is like, and so does the bank beside it', () => {
  const at = level((x, y) => inside(8, 8, 2)(x, y) || inside(28, 28, 8)(x, y));
  expect(at.like(28, 28)[1]).toBeGreaterThan(at.like(8, 8)[1]); // the wind gets hold of a lake
  expect(Math.min(...at.like(20, 28).slice(1))).toBeGreaterThan(0); // and the bank has numbers of the water beside it
  const pond = { reach: 2, high: 0, walls: 0, rock: 0, woods: 0, own: 0.5 }, like = likeOfWater(pond);
  expect(likeOfWater({ ...pond, high: 5 }).cold).toBeGreaterThan(like.cold);
  expect(likeOfWater({ ...pond, walls: 1 }).deep).toBeGreaterThan(like.deep), expect(likeOfWater({ ...pond, woods: 1 }).cold).toBeLessThan(like.cold);
});
it('sees where the water is no longer what it was', () => {
  const grid = (r: number) => ({ w: N, h: N, tiles: Array.from({ length: N * N }, (_, k) => ({ h: 0, ground: 'grass', water: inside(20, 20, r)(k % N, Math.floor(k / N)) })) }) as unknown as IsoGrid, all = { x0: 0, y0: 0, x1: N, y1: N };
  const flow = finish(flowOf(grid(3)));
  expect([sameWater(grid(3), flow, all), sameWater(grid(4), flow, all), sameWater(grid(2), flow, all), sameWater(grid(2), flow, { ...all, x1: 10 }), sameWater(grid(0), undefined, all)]).toEqual([true, false, false, true, true]);
});
