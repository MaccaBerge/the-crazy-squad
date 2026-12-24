import { expect, test } from 'vitest';
import { TILE } from '../world/constants';
import { project, STEP } from '../world/iso';
import { newLevel } from '../world/levelFile';
import { Camera, glide, swipe } from './camera';

const camera = () => Object.assign(new Camera(), { w: 1600, h: 1000, dpr: 2, scale: 4, y: 120 });
/** Where the middle of a tile at some height is in the window. */
const spot = (c: Camera, x: number, y: number, h = 0) => { const p = project((x + 0.5) * TILE, (y + 0.5) * TILE, h * STEP), o = c.origin; return { x: (o.x + p.x * c.scale) / c.dpr, y: (o.y + p.y * c.scale) / c.dpr }; };

test('finds the tile under the pointer, on raised land too', () => {
  const g = newLevel('x', 16).grid, c = camera();
  g.tiles[6 * 16 + 6].h = 2;
  expect(c.pick(g, spot(c, 3, 9))).toMatchObject({ x: 3, y: 9 });
  expect(c.pick(g, spot(c, 6, 6, 2))).toMatchObject({ x: 6, y: 6 });
  expect(c.pick(g, spot(c, 6, 6, 0.5))).toMatchObject({ x: 6, y: 6 }); // its cliff face
  expect(c.pick(g, { x: -400, y: -400 })).toBeUndefined();
});

test('zooming keeps what is under the pointer in place', () => {
  const c = camera(), at = { x: 300, y: 200 }, before = c.toLevel(at);
  c.zoom(1, at);
  expect(c.scale).toBe(6);
  expect(Math.hypot(c.toLevel(at).x - before.x, c.toLevel(at).y - before.y)).toBeLessThan(0.5);
  c.zoom(-99, at);
  expect(c.scale).toBe(0.5);
});

test.each([16, 128])('Fit shows every corner of a level of %i tiles, clear of the panels', (size) => {
  const g = newLevel('x', size).grid, c = camera();
  c.fit(g, { l: 100, r: 260, t: 60, b: 60 });
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
    const p = spot(c, x, y);
    expect(p.x > 100 && p.x < 540 && p.y > 60 && p.y < 440).toBe(true);
  }
});

test('zooming goes on from between two steps', () => {
  const g = newLevel('x', 128).grid, c = camera(), at = { x: 300, y: 200 };
  c.fit(g, { l: 100, r: 260, t: 60, b: 60 });
  expect(c.scale).toBeLessThan(0.5);
  c.zoom(-1, at);
  expect(c.scale).toBeLessThan(0.5);
  c.zoom(1, at);
  expect(c.scale).toBe(0.5);
});

test('close up a swipe goes further, and a held arrow key starts slowly and never faster than two windows a second', () => {
  expect([0.5, 1, 2].map(swipe)).toEqual([1, 1, 1]);
  expect(swipe(6)).toBeCloseTo(1.73, 2);
  expect(glide(0, 1440)).toBe(0.6);
  for (let t = 0; t < 3000; t += 100) expect(glide(t + 100, 1440)).toBeGreaterThanOrEqual(glide(t, 1440));
  expect(glide(5000, 1440)).toBeCloseTo(2.88);
  expect(glide(5000, 200)).toBe(0.6);
});
