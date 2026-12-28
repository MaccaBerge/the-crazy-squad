import { expect, it } from 'vitest';
import { newPainterly } from '../levelFile';
import { cliffOf, pick, stripAt } from './cliffs';
import { landOf } from './slabs';
import { addTileset, readTileset, tileset } from './tilesets';

const four = { id: 'test-cliff', name: 'Broken', kind: 'cliff', wall: 'test-rock', size: [240, 96], rows: [{ steps: 4, pieces: ['wide', 'wide', 'narrow', 'outside', 'inside'] }] };
const set = addTileset(readTileset(four, 'x.png').set!);
/** An L of high land: tiles 4 to 11 along the back, and 4 to 7 of those further down. */
const land = (h = 4) => {
  const g = newPainterly('x', 24).grid;
  for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) if (y < 8 || x < 8) Object.assign(g.tiles[y * 24 + x], { h, wall: 'test-cliff' });
  return g;
};
/** What stands where, as the piece and the part of it. */
const at = (g: ReturnType<typeof land>, x: number, y: number, east = false) => { const s = stripAt(g, set, x, y, east), px = s && s.sx - set.x; return s && `${set.rows[0].pieces[px! >> 6]}${(px! & 31) >> 4}`; };

it('says what is wrong with a set of pieces', () => {
  expect(readTileset(four, '').faults).toEqual([]);
  for (const bad of [{ ...four, size: [240, 80] }, { ...four, rows: undefined }, { ...four, rows: [{ steps: 15, pieces: ['wide'] }] }, { ...four, rows: [null] }, { ...four, rows: [{ steps: 4, pieces: ['tall'] }] }, { ...four, wall: 3 }, { ...four, rows: [four.rows[0], four.rows[0]] }]) expect(readTileset(bad, '').faults.length).toBeGreaterThan(0);
});
it('corners come first, pairs fill the rest, and one tile that is left gets a narrow piece', () => {
  const g = land();
  expect([at(g, 11, 7), at(g, 11, 7, true), at(g, 7, 11), at(g, 7, 11, true)]).toEqual(['outside0', 'outside1', 'outside0', 'outside1']);
  expect([at(g, 7, 8, true), at(g, 8, 7)]).toEqual(['inside0', 'inside1']);
  expect([9, 10].map((x) => at(g, x, 7))).toEqual(['narrow0', 'narrow0']);
  expect([4, 5, 6].map((x) => at(g, x, 11))).toEqual(['wide0', 'wide1', 'narrow0']);
  expect([5, 4].map((y) => at(g, 11, y, true))).toEqual(['wide0', 'wide1']);
});
it('the plain wall stands where no piece fits: another height, water, stairs, another rock, the end of the level', () => {
  expect(at(land(3), 5, 11)).toBeUndefined();
  for (const change of [{ water: true }, { ramp: 'N' as const }, { h: 1 }]) { const g = land(); Object.assign(g.tiles[12 * 24 + 5], change); expect([at(g, 5, 11), at(g, 4, 11)]).toEqual([undefined, 'narrow0']); }
  const g = land();
  g.tiles[11 * 24 + 5].wall = 'other';
  expect(at(g, 4, 11)).toBe('narrow0');
  expect(cliffOf('test-cliff')).toEqual({ pieces: set, wall: tileset('test-rock', 'wall') });
});
it('a piece takes the place of all the faces it covers, also where the land is worked out in parts', () => {
  const g = land(), all = landOf(g), of = (x: number, y: number) => all.filter((s) => s.tile === y * 24 + x && s.w === 16);
  expect(of(5, 11).map((s) => [s.h, s.lo, s.hi])).toEqual([[96, 0, 64]]);
  expect(of(7, 11).length).toBe(2);
  const parts = [0, 9].flatMap((x0) => [0, 9].flatMap((y0) => landOf(g, [], undefined, { x0, y0, x1: x0 ? 24 : 9, y1: y0 ? 24 : 9 })));
  const names = (l: typeof all) => l.map((s) => JSON.stringify(s)).sort();
  expect(names(parts)).toEqual(names(all));
  // The rim and the foot of a piece lie where those of the plain wall do.
  const flat = landOf({ ...g, tiles: g.tiles.map(({ wall: _, ...t }) => t) }).filter((s) => s.tile === 11 * 24 + 5 && s.w === 16), high = flat.find((s) => s.hi === 64)!, [piece] = of(5, 11);
  expect([piece.x, piece.z + piece.zy * (high.y - piece.y)]).toEqual([high.x, high.z]);
});
it('no piece stands beside one like it', () => {
  for (const n of [2, 3, 5]) for (let line = 0; line < 5; line++) for (let a = 0; a < 60; a++) expect(pick(n, a, line)).not.toBe(pick(n, a + 1, line));
});
