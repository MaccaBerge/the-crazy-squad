import { expect, it } from 'vitest';
import { finish } from '../../slices';
import type { IsoGrid } from '../iso';
import { flowOf, RUNS } from './flow';

/** ~ water, a digit is water that high up, . is grass. */
function flow(...rows: string[]) {
  const w = rows[0].length, tiles = rows.flatMap((r) => [...r].map((c) => ({ h: c > '0' && c <= '9' ? +c : 0, ground: 'grass', water: c !== '.' })));
  const f = finish(flowOf({ w, h: rows.length, tiles } as unknown as IsoGrid));
  return f && ((x: number, y: number) => { const k = 4 * (y * w + x); return [Math.round((f[k] - 128) / 127), Math.round((f[k + 1] - 128) / 127), Math.round((100 * f[k + 2]) / 255 / RUNS) / 100]; });
}
const NONE = '............';

it('a river runs down the screen and out of the level', () => {
  const at = flow(NONE, '~~~~~~~~~~~~', '~~~~~~~~~~~~', NONE)!;
  expect([at(1, 1), at(6, 2), at(11, 1)]).toEqual([[1, 0, 1], [1, 0, 1], [1, 0, 1]]);
  expect(at(6, 0)).toEqual([1, 0, 1]); // and the bank has the numbers of the water beside it
});
it('but where it falls, it runs down', () => {
  const at = flow(NONE, '~~~~~~111111', NONE)!;
  expect([at(1, 1)[0], at(9, 1)[0]]).toEqual([-1, -1]);
});
it('it follows its bends', () => {
  const at = flow('.~..........', '.~..........', '.~..........', '.~..........', '.~..........', '.~~~~~~~~~~~', NONE)!;
  expect([at(1, 1).slice(0, 2), at(8, 5).slice(0, 2)]).toEqual([[0, 1], [1, 0]]);
});
it('a lake lies still and takes in the river, and so does a pond', () => {
  const shore = '.....................', lake = '..........~~~~~~~~~..', at = flow(shore, lake, lake, lake, '1111111111~~~~~~~~~..', lake, lake, lake, lake, shore)!;
  expect(at(2, 4)).toEqual([1, 0, 1]);
  expect(at(14, 5)[2]).toBe(0);
  expect(flow(NONE, '...~~~~.....', '...~~~~.....', NONE)!(4, 1)[2]).toBe(0);
  expect(flow(NONE, NONE)).toBeUndefined();
});
it('knows where falls land, and how far down', () => {
  const tiles = [3, 3, 1, 0].map((h) => ({ h, ground: 'water', water: true })), f = finish(flowOf({ w: 2, h: 2, tiles } as unknown as IsoGrid))!;
  expect([3, 7, 11, 15].map((k) => f[k])).toEqual([0, 0, 2, 3 + 16 * 1]);
});
