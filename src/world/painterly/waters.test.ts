import { expect, it } from 'vitest';
import { finish } from '../../slices';
import type { IsoGrid } from '../iso';
import { flowOf } from './flow';
import { likeOfWater, paceOf, sameWater } from './waters';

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
it('a bay beside a river lies still, but a brook that joins it runs', () => {
  const river = (_: number, y: number) => Math.abs(y - 10) < 2, fast = (wet: (x: number, y: number) => boolean) => { const f = level(wet); return (x: number, y: number) => f.flow[4 * (y * N + x) + 2]; };
  const bay = fast((x, y) => river(x, y) || (x > 16 && x < 23 && y > 10 && y < 19)), brook = fast((x, y) => river(x, y) || (x === 20 && y > 10 && y < 30));
  expect([bay(20, 10), bay(20, 18), brook(20, 25)]).toEqual([255, 0, 255]);
});
it('a river runs, and faster the steeper and the narrower it is', () => {
  const pace = (wet: (x: number, y: number) => boolean, high?: (x: number) => number) => level(wet, high).like(20, 20)[0];
  const broad = pace((_, y) => Math.abs(y - 20) < 3), brook = pace((_, y) => y === 20), steep = pace((_, y) => Math.abs(y - 20) < 3, (x) => Math.floor(x / 10));
  expect(broad).toBeGreaterThan(0), expect(brook).toBeGreaterThan(broad), expect(steep).toBeGreaterThan(broad);
  expect(paceOf({ tiles: 40, long: 40, drop: 0, ends: 0 })).toBeLessThan(paceOf({ tiles: 40, long: 40, drop: 0, ends: 1 })); // one from nowhere to nowhere is lazy
});
it('knows what each water is like, and so does the bank beside it', () => {
  const at = level((x, y) => inside(8, 8, 2)(x, y) || inside(28, 28, 8)(x, y));
  expect(at.like(28, 28)[1]).toBeGreaterThan(at.like(8, 8)[1]); // the wind gets hold of a lake
  expect(at.like(20, 28)[0]).toBe(at.like(28, 28)[0]), expect(at.like(20, 28).slice(2)).toEqual(at.like(28, 28).slice(2));
  const pond = { reach: 2, high: 0, walls: 0, rock: 0, woods: 0, own: 0.5 }, like = likeOfWater(pond);
  expect(likeOfWater({ ...pond, high: 5 }).cold).toBeGreaterThan(like.cold);
  expect(likeOfWater({ ...pond, walls: 1 }).deep).toBeGreaterThan(like.deep), expect(likeOfWater({ ...pond, woods: 1 }).cold).toBeLessThan(like.cold);
});
it('sees where the water is no longer what it was', () => {
  const grid = (r: number) => ({ w: N, h: N, tiles: Array.from({ length: N * N }, (_, k) => ({ h: 0, ground: 'grass', water: inside(20, 20, r)(k % N, Math.floor(k / N)) })) }) as unknown as IsoGrid, all = { x0: 0, y0: 0, x1: N, y1: N };
  const flow = finish(flowOf(grid(3)));
  expect([sameWater(grid(3), flow, all), sameWater(grid(4), flow, all), sameWater(grid(2), flow, all), sameWater(grid(2), flow, { ...all, x1: 10 }), sameWater(grid(0), undefined, all)]).toEqual([true, false, false, true, true]);
});
