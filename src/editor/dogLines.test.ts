import { expect, test } from 'vitest';
import { newPainterly, type Level } from '../world/levelFile';
import { closerLook, dogRoutes } from '../world/checks';
import { surveyWay } from '../world/way';
import { ownParts } from './dogLines';
import { paint } from './edit';

/** A level with a river through it and one bridge at the far end. */
function river(bridge: boolean): Level {
  const l = newPainterly('A', 128);
  l.things = [{ kind: 'start', x: 20, y: 4 }, { kind: 'exit', x: 4, y: 20 }, ...[[90, 4], [100, 60], [110, 120], [60, 8]].map(([x, y]) => ({ kind: 'bruiser' as const, x, y }))];
  paint(l, Array.from({ length: 128 }, (_, y) => ({ x: 40, y })), 'water', 'auto');
  if (bridge) Object.assign(l.grid.tiles[120 * 128 + 40], { water: false, ground: 'bridge' });
  return l;
}
const stuck = (l: Level) => closerLook(l, surveyWay(l), dogRoutes(l)).filter((f) => f.stops.some((s) => s.why === 'stuck'));

test('every dog shows its way, however far away, and none is said to be stuck', () => {
  const l = river(true), routes = dogRoutes(l);
  expect(routes.map((r) => !!r.far)).toEqual([true, true, true, false]);
  expect(routes.every((r) => r.path.length > 100)).toBe(true);
  expect(stuck(l)).toEqual([]);
});

test('without the bridge none has a way', () => {
  const l = river(false);
  expect(dogRoutes(l).every((r) => !r.path.length)).toBe(true);
  expect(stuck(l)).toHaveLength(1);
});

test('where ways meet, one line is drawn', () => {
  const l = river(true), routes = dogRoutes(l), parts = ownParts(routes, l.grid.w), all = routes.reduce((n, r) => n + r.path.length, 0);
  expect(parts).toHaveLength(4);
  expect(parts.reduce((n, p) => n + p.length, 0)).toBeLessThan(all * 0.6);
});
