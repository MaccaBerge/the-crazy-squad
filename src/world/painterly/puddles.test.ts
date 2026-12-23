import { expect, test } from 'vitest';
import { TILE } from '../constants';
import { tileAt } from '../iso';
import { newPainterly } from '../levelFile';
import { basinsOf, inPuddle } from './puddles';
import { layAt } from './soil';

const wetShare = (b: ReturnType<typeof basinsOf>, pool: number, inside: (tx: number, ty: number) => boolean) => {
  let wet = 0, all = 0;
  for (let y = 2; y < b.h * 4; y += 4) for (let x = 2; x < b.w * 4; x += 4) if (inside(Math.floor(x / TILE), Math.floor(y / TILE))) all++, (wet += +inPuddle(b, { x, y }, pool));
  return wet / all;
};

test('puddles spread as they fill, and trodden earth holds more than grass', () => {
  const l = newPainterly('P', 40);
  for (let y = 0; y <= 40; y++) for (let x = 0; x <= 20; x++) layAt(l.grid, x, y, 'trail');
  const b = basinsOf(l.grid), trail = (x: number) => x < 20, grass = (x: number) => x > 20;
  const shares = [0, 0.4, 0.7, 1].map((pool) => wetShare(b, pool, trail));
  expect(shares[0]).toBe(0);
  for (const i of [1, 2, 3]) expect(shares[i]).toBeGreaterThan(shares[i - 1]);
  expect(shares[3]).toBeLessThan(0.45); // there is dry ground left to walk on
  expect(wetShare(b, 1, grass)).toBeLessThan(shares[3]);
  expect(basinsOf(l.grid)).toEqual(b);
});

test('no puddle on water, bridges and stairs, or across the edge of a cliff', () => {
  const l = newPainterly('P', 24), g = l.grid;
  for (let i = 0; i < g.soil!.length; i++) g.soil![i] = 3;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 8; x++) tileAt(g, x, y)!.h = 1;
    Object.assign(tileAt(g, 16, y)!, { ground: 'water', water: true });
  }
  (tileAt(g, 16, 5)!.ground = 'bridge'), delete tileAt(g, 16, 5)!.water;
  Object.assign(tileAt(g, 8, 5)!, { ramp: 'W', ground: 'stairs' });
  const b = basinsOf(g);
  for (let y = 0.5; y < 24 * TILE; y++) {
    for (const x of [8 * TILE - 1, 8 * TILE + 1, 16 * TILE - 1, 16.5 * TILE, 17 * TILE + 1]) expect(inPuddle(b, { x, y }, 1), `${x},${y}`).toBe(false);
  }
  for (let x = 8 * TILE; x < 9 * TILE; x++) expect(inPuddle(b, { x, y: 5.5 * TILE }, 1)).toBe(false);
});
