import { expect, test } from 'vitest';
import { project, sortKey } from '../iso';
import { layered, type Grown } from './layers';
import { flora, type FloraId } from './pack';
import { placed, type Planted } from './place';

const grown = (id: FloraId, t: Planted): Grown => {
  const a = flora(id), p = placed(a, t), at = project(p.x, p.y);
  return { a, x: at.x, y: at.y, z: 0, flip: t.flip, key: a.layer === 'ground' ? -1e6 + p.x + p.y : sortKey(p.x, p.y, 0) };
};
const stump = grown('twilight-stump', { x: 5, y: 5 });

test('a small plant in front of a stump covers its roots, one behind it does not', () => {
  const [s, front, behind] = layered([stump, grown('twilight-curled-fern', { x: 5, y: 5, dx: 7, dy: 7 }), grown('twilight-curled-fern', { x: 5, y: 5, dx: -7, dy: -7 })]);
  expect(s).toBe(stump.key);
  expect(front).toBeGreaterThan(s);
  expect(behind).toBeLessThan(0);
});

test('whoever walks past the front of the stump is still drawn over that plant', () => {
  const [, front] = layered([stump, grown('twilight-curled-fern', { x: 5, y: 5, dx: 7, dy: 7 })]);
  expect(front).toBeLessThan(sortKey(5.5 * 16 + 1, 5.5 * 16 + 1, 0));
});

test('small plants nobody stands behind stay under everything', () => {
  const alone = grown('twilight-pebbles', { x: 9, y: 2 });
  expect(layered([stump, alone])[1]).toBe(alone.key);
});

test('a plant that moves up takes along the one in front of it, and asking again changes nothing', () => {
  const all = [grown('twilight-grass-clump', { x: 6, y: 6, dx: -4, dy: -4 }), grown('twilight-curled-fern', { x: 5, y: 5, dx: 7, dy: 7 }), stump], keys = layered(all);
  expect(keys[1]).toBeGreaterThan(keys[2]);
  expect(keys[0]).toBeGreaterThan(keys[1]);
  expect(layered(all.map((g, i) => ({ ...g, key: keys[i] })))).toEqual(keys);
});
