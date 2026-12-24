import { expect, it } from 'vitest';
import { IsoNavigation } from '../ai/isoNavigation';
import { clearRay } from '../combat/isoShots';
import { readCard, toFlora, type Card } from '../library/card';
import type { Solid } from '../library/shapes';
import { apart, eachTile, feetGap, gap, nearest, onWay, shapeOf, type Body } from './blocks';
import { fitsFeet, glideFeet, moveTrunks, trunksNear } from './iso';
import { newPainterly } from './levelFile';
import { Actions } from './painterly/actions';
import { FLORA, shelve } from './painterly/pack';
import { trunksOf } from './painterly/place';

const on = (s: Solid, x = 0, y = 0, flip = false, turn = 0): Body => ({ x, y, shape: shapeOf(s, flip, turn) }), body = { w: 12, h: 6 }, grid = newPainterly('t', 32).grid;
const made = (id: string, more: object): Card => { const { card, wrong } = readCard({ format: 1, id, name: id, group: 'building', frame: [160, 140], foot: [80, 100], ...more }); expect(wrong).toEqual([]); return card!; };
const tiles = (b: Body, more = 0) => { const out: string[] = []; eachTile(b, more, (x, y) => out.push(`${x},${y}`)); return out.sort(); };

it('is as far away as it was drawn', () => {
  const b = on([-1, -0.5, 1, 0.5], 100, 100);
  expect([gap(b, 120, 100), gap(b, 100, 111), gap(b, 100, 100), gap(b, 119, 112)]).toEqual([4, 3, -8, 5]);
  expect(gap(on([-1, -0.5, 1, 0.5], 100, 100, true), 100, 120)).toBe(4);
  expect(nearest(b, { x: 119, y: 112 })).toEqual({ x: 116, y: 108 });
  expect(gap({ x: 0, y: 0 }, 8, 0)).toBe(3);
});
it('is solid where a wall crosses itself, and open in the middle of a ring', () => {
  const ring = on({ points: [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1.2]], wide: 0.4 });
  expect(gap(ring, -17, -15)).toBeLessThan(0);
  expect(gap(ring, 0, 0)).toBeGreaterThan(12);
});
it('knows what is on a way, and how deep two stand in each other', () => {
  const thin = on([-2, -0.05, 2, 0.05]);
  expect(onWay(thin, { x: 5, y: -20 }, { x: 5, y: 20 }, 0.01)).toBe(true);
  expect(onWay(thin, { x: 36, y: -20 }, { x: 36, y: 20 }, 3)).toBe(false);
  expect(apart(on([0, 0, 1, 1]), on([0, 0, 1, 1], 16, 0))).toBeCloseTo(0);
  expect(apart(on([0, 0, 1, 1]), on([0, 0, 1, 1], 12, 0))).toBeLessThan(-2);
  expect(apart(on([0, 0, 1, 1]), on([0, 0, 1, 1], 22, 0))).toBeCloseTo(6);
  expect(apart(thin, on([-0.05, -2, 0.05, 2]))).toBeLessThan(0);
});
it('is on the tiles it covers, and not on those it only touches', () => {
  expect(tiles(on([0, 0, 1, 1]))).toEqual(['0,0']);
  expect(tiles(on([-0.1, 0, 1, 1]))).toEqual(['-1,0', '0,0']);
  expect(tiles(on([0, 0, 3, 3]))).toHaveLength(9);
  expect(tiles(on([0, 0, 1, 1]), 5)).toHaveLength(9);
});
it('is met wherever it reaches, also far from its foot, and gone when it is taken away', () => {
  const a = toFlora(made('t-long', { solid: [[-4, -0.5, 4, 0.5]] }));
  FLORA.set(a.id, a);
  const trunks = trunksOf(grid, a.id, { x: 10, y: 10 }), end = { x: 168 + 62, y: 170 };
  expect(trunks).toHaveLength(1);
  expect(trunksOf(grid, a.id, { x: 20, y: 20 })[0].shape).toBe(trunks[0].shape);
  expect(fitsFeet(grid, end, body, trunks)).toBe(false);
  const old = trunks.splice(0);
  moveTrunks(trunks, old, []);
  expect(trunksNear(trunks, end)).toEqual([]);
  expect(fitsFeet(grid, end, body, trunks)).toBe(true);
  FLORA.delete(a.id);
});
it('nobody walks, looks or shoots through the thinnest wall, from any side, and shots go by just beside it', () => {
  const wall: Solid = { points: [[-3, -1, 1], [0, 1, 1], [3, -1, 1]], wide: 0.1 };
  for (const turn of [0, 30, 90, 135]) {
    const t = { ...on(wall, 256, 256, false, turn), z: 0, height: 32 }, nav = new IsoNavigation(grid, [t]);
    for (let i = 0; i < 36; i++) {
      const u = { x: Math.cos(i * Math.PI / 18), y: Math.sin(i * Math.PI / 18) }, from = { x: 256 - 90 * u.x, y: 256 - 90 * u.y }, to = { x: 256 + 90 * u.x, y: 256 + 90 * u.y };
      const met = onWay(t, from, to, 0);
      if (nav.sees(from, to)) expect(met && !grazes(t, from, to)).toBe(false);
      if (clearRay({ grid, trunks: [t] }, from, 9, to)) expect(met && !grazes(t, from, to)).toBe(false);
      let p = from;
      for (let k = 0; k < 120; k++) { p = glideFeet(grid, p, u.x, u.y, body, [t]); expect(feetGap(t, p)).toBeGreaterThanOrEqual(0); }
    }
  }
});
/** It is met for less than a step. */
const grazes = (t: Body, a: { x: number; y: number }, b: { x: number; y: number }) => { let deep = 0; for (let k = 0; k <= 1; k += 0.001) deep = Math.min(deep, gap(t, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)); return deep > -0.3; };
it('is opened from right beside it, on every side', () => {
  const a = shelve(made('t-chest', { blocks: [0.8, 0.8], action: { does: 'open' } })), trunks = trunksOf(grid, a.id, { x: 5, y: 5 }), act = new Actions([{ kind: a.id, x: 5, y: 5 }] as never, grid, trunks), nav = new IsoNavigation(grid, trunks);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let p = { x: 88 - dx * 40, y: 88 - dy * 40 };
    for (let i = 0; i < 25; i++) p = glideFeet(grid, p, dx, dy, body, trunks);
    expect(act.at(p, ['open'], 18)).toBe(act.all[0]);
    expect(nav.melee(p, act.beside(act.all[0], p))).toBe(true);
  }
  FLORA.delete(a.id);
});
