import { expect, test } from 'vitest';
import { cut, enlarge } from '../editor/enlarge';
import { nearestStand } from '../editor/edit';
import { landAt, LevelDoc } from '../editor/document';
import { TILE } from './constants';
import { glideFeet, moveFeet } from './iso';
import { newPainterly, readLevel, toIsoLevel, writeLevel, type Level } from './levelFile';
import { Limits, readLimits, steer, type Limit } from './limits';
import { surveyWay } from './way';

const box = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x: x * TILE, y: y * TILE }));
const level = (...limits: Limit[]): Level => ({ ...newPainterly('No go', 16), limits });
const FEET = { w: 12, h: 6 }, at = (x: number, y: number) => ({ x: x * TILE, y: y * TILE });

test('the squad stops at the edge, glides along a slanted one, and dogs go on', () => {
  const l = level({ at: box(10, 0, 16, 16), says: 'No.' }), limits = new Limits(l.limits!, 16, 16);
  const stop = glideFeet(l.grid, at(8, 8), 200, 0, FEET, [], limits);
  expect(stop.x).toBeLessThanOrEqual(10 * TILE);
  expect(stop.x).toBeGreaterThan(10 * TILE - 1.5);
  expect(moveFeet(l.grid, at(8, 8), 60, 0, FEET, [], limits).x).toBeLessThanOrEqual(10 * TILE); // thrown into it
  expect(moveFeet(l.grid, at(8, 8), 60, 0, FEET).x).toBe(8 * TILE + 60);
  const slanted = new Limits([{ at: [at(8, 0), at(16, 0), at(16, 16)], says: '' }], 16, 16);
  const p = glideFeet(l.grid, at(9, 5), 40, 0, FEET, [], slanted);
  expect(p.y).toBeGreaterThan(5 * TILE + 4);
});

test('whoever is in one can walk on in it and out, but not into another', () => {
  const a = { at: box(2, 2, 6, 6), says: 'a' }, b = { at: box(5, 2, 9, 6), says: 'b' }, limits = new Limits([a, b], 16, 16);
  expect(limits.into(at(3, 3), at(4, 3))).toBeUndefined();
  expect(limits.into(at(3, 3), at(1, 3))).toBeUndefined();
  expect(limits.into(at(3, 3), at(5.5, 3))).toBe(b);
  expect(limits.into(at(1, 3), at(3, 3))).toBe(a);
});

test('an area drawn past the edge of the level is not about the rooms that lie beside it', () => {
  const limits = new Limits([{ at: box(10, 0, 90, 16), says: '' }], 16, 16);
  expect(limits.into(at(50, 40), at(51, 5))).toBeUndefined();
});

test('the file keeps them, and older editors refuse it', () => {
  const l = level({ at: [{ x: 1.234, y: 2 }, { x: 90, y: 4 }, { x: 50, y: 88.88 }], who: 'marcus', says: 'Not there.' }, { at: box(1, 1, 3, 3), says: '' }), file = writeLevel(l);
  expect(file.format).toBe(22);
  expect(readLevel(JSON.parse(JSON.stringify(file))).limits).toEqual([{ at: [{ x: 1.2, y: 2 }, { x: 90, y: 4 }, { x: 50, y: 88.9 }], who: 'marcus', says: 'Not there.' }, l.limits![1]]);
  expect(toIsoLevel(l).limits).toBe(l.limits);
  const { limits: _, ...bare } = l;
  expect(writeLevel(bare)).not.toHaveProperty('limits');
  expect(writeLevel(bare).format).toBeLessThan(22);
});

test('what is no area is left out, and an unknown speaker is whoever is played', () => {
  expect(readLimits([null, { at: [[0, 0], [1, 1]] }, { at: [[0, 0], [1, 'x'], [2, 2]] }, { at: [[0, 0], [9, 0], [9, 9]], who: 'zorro', says: 4 }])).toEqual([{ at: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], says: '' }]);
  expect(readLimits('no')).toBeUndefined();
});

test('they go with the land when the level grows or shrinks, and one that is cut off goes', () => {
  const l = level({ at: box(1, 1, 3, 3), says: '' }, { at: box(9, 9, 12, 12), says: '' });
  enlarge(l, 'W', 4);
  expect(l.limits!.map((a) => a.at[0].x / TILE)).toEqual([5, 13]);
  cut(l, 'W', 7);
  expect(l.limits!.map((a) => a.at[0].x / TILE)).toEqual([6]);
});

test('undo takes the first one away again, and redo brings it back', () => {
  const doc = new LevelDoc(newPainterly('No go', 16)), limits = [{ at: box(1, 1, 3, 3), says: 'x' }];
  doc.begin(), (doc.level.limits = limits), doc.touch({ ...landAt([]), less: true }), doc.commit();
  doc.undo();
  expect(doc.level.limits).toBeUndefined();
  doc.redo();
  expect(doc.level.limits).toEqual(limits);
});

test('Checks: one across the way is told, land behind one is not, and one round the start keeps nobody in', () => {
  const l = level({ at: box(10, 0, 11, 16), says: '' });
  expect(surveyWay(l).reach(10, 5)).toBe('closed');
  expect(surveyWay(l).reach(12, 5)).toBe('ends');
  expect(surveyWay(l).behindTrees(12, 5)).toBe(true);
  l.things.push({ kind: 'exit', x: 14, y: 8 });
  const [f] = surveyWay(l).findings;
  expect([f.text, f.stops[0].why, f.stops[0].spots[0].x]).toEqual(['A no-go area blocks the way from the start to the exit.', 'limit', 10]);
  l.limits = [{ at: box(6, 6, 11, 11), says: '' }];
  expect(surveyWay(l).findings).toEqual([]);
});

test('Play in the middle of one starts beside it, unless the level itself starts in there', () => {
  const inIt = (c: { x: number; y: number }, x0: number, x1: number) => c.x >= x0 && c.x < x1;
  expect(inIt(nearestStand(level({ at: box(10, 0, 14, 16), says: '' }), { x: 12, y: 8 }), 10, 14)).toBe(false);
  expect(nearestStand(level({ at: box(4, 0, 14, 16), says: '' }), { x: 12, y: 8 })).toEqual({ x: 12, y: 8 });
});

test('sent into one they stop before it, nearly beside it they walk on along it, and away from it nothing changes', () => {
  const limits = new Limits([{ at: box(10, 0, 16, 16), says: '' }], 16, 16), p = { x: 10 * TILE - 2, y: 8 * TILE }, to = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
  for (const deg of [0, 30, 45, -45]) expect(steer(limits, p, to(deg), 3)).toEqual({ limit: expect.anything() });
  const along = steer(limits, p, to(70), 6)!.go!;
  expect(p.x + along.x * 6).toBeLessThanOrEqual(10 * TILE);
  expect(along.y).toBeGreaterThan(0.9);
  for (const deg of [90, 180, -90]) expect(steer(limits, p, to(deg), 6)).toBeUndefined();
  expect(steer(limits, p, { x: 0, y: 0 }, 6)).toBeUndefined();
  expect(steer(limits, { x: 8 * TILE, y: 8 * TILE }, to(0), 6)).toBeUndefined();
});

test('in one to stay inside they stop before its edge, walk on into the next one, and whoever is outside is free', () => {
  const a = { at: box(2, 2, 8, 8), says: 'a', stay: true }, b = { at: box(7, 4, 14, 6), says: 'b', stay: true }, no = { at: box(3, 3, 4, 4), says: 'no' }, limits = new Limits([a, b, no], 16, 16);
  expect(limits.into(at(5, 7), at(9, 7))).toBe(a);
  expect(limits.into(at(7.5, 5), at(9, 5))).toBeUndefined();
  expect(limits.into(at(10, 5), at(10, 7))).toBe(b);
  expect(limits.into(at(1, 1), at(1, 2))).toBeUndefined();
  expect(limits.into(at(1, 5), at(3, 5))).toBeUndefined();
  expect(limits.into(at(5, 3.5), at(3.5, 3.5))).toBe(no);
  expect(limits.into(at(5, 40), at(5, 41))).toBeUndefined(); // in a room beside the level
  expect(steer(limits, { x: 8 * TILE - 2, y: 7 * TILE }, { x: 1, y: 0 }, 3)).toEqual({ limit: a });
});

test('one drawn past the end of the level holds them just before the land ends', () => {
  const l = level({ at: box(-3, -3, 20, 20), says: '', stay: true }), p = glideFeet(l.grid, at(14, 8), 200, 0, FEET, [], new Limits(l.limits!, 16, 16));
  expect(p.x).toBeGreaterThan(15.4 * TILE);
  expect(p.x).toBeLessThanOrEqual(15.5 * TILE);
  expect(surveyWay(l).reach(15, 15)).toBe('here');
});

test('one to stay inside is kept in the file, and an editor that would keep the squad out of it refuses', () => {
  const l = level({ at: box(1, 1, 9, 9), says: '', stay: true }), file = writeLevel(l);
  expect(file.format).toBe(25);
  expect(readLevel(JSON.parse(JSON.stringify(file))).limits).toEqual(l.limits);
});

test('Checks and Play know one to stay inside, unless the squad starts beside it', () => {
  const l = level({ at: box(0, 0, 10, 16), says: '', stay: true });
  l.things.push({ kind: 'exit', x: 14, y: 8 });
  expect(surveyWay(l).findings[0].text).toBe('The edge of an area blocks the way from the start to the exit.');
  expect(nearestStand(l, { x: 13, y: 8 }).x).toBe(9);
  l.limits = [{ at: box(12, 0, 16, 5), says: '', stay: true }];
  expect(surveyWay(l).findings).toEqual([]);
});
