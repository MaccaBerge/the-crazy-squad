import { expect, it } from 'vitest';
import { newPainterly, readLevel, writeLevel } from '../levelFile';
import { bendAt, MOST_DOWN, MOST_UP, pick, stripAt } from './cliffs';
import { landOf } from './slabs';
import { addTileset, cliffOf, readTileset, shaped, tileset, unshaped } from './tilesets';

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
  expect(cliffOf('test-cliff')).toEqual({ pieces: set, wall: tileset('test-rock', 'wall'), bent: 0 });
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

/** A long ridge of `h` steps that runs in and out, `shape` for each tile of it. */
const ridge = (shape: (x: number) => string, h = 4) => {
  const g = newPainterly('x', 48).grid;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 44; x++) if (y < 20 + ((x >> 2) % 3)) Object.assign(g.tiles[y * 48 + x], { h, wall: `test-cliff${shape(x)}` });
  return g;
};
/** The rim from left to right: how far each side that shows goes down at its left end, its middle and its right end. */
const rim = (g: ReturnType<typeof ridge>) => {
  const out: { x: number; y: number; bend: readonly number[]; ends: [number, number] }[] = [];
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) for (const east of [false, true]) if (stripAt(g, set, x, y, east)) out.push({ x, y, bend: bendAt(g, set, x, y, east) ?? [0, 0, 0], ends: east ? [x - y, x - y + 1] : [x - y - 1, x - y] });
  return out.sort((a, b) => a.ends[0] - b.ends[0]);
};
it('a cliff stays straight without a shape, and a wild one bends more than a natural one', () => {
  const most = (s: string) => rim(ridge(() => s)).reduce((n, r) => n + Math.abs(r.bend[1]), 0);
  expect([most(''), most('--structured'), most('--nonsense')]).toEqual([0, 0, 0]);
  expect(most('--natural')).toBeGreaterThan(20);
  expect(most('--wild')).toBeGreaterThan(1.5 * most('--natural'));
});
it('the rim hangs together from side to side, also between two shapes, and stays near the tiles', () => {
  for (const shape of [() => '--wild', () => '--natural', (x: number) => (x < 15 ? '' : x < 30 ? '--natural' : '--wild')]) {
    const all = rim(ridge(shape));
    expect(all.length).toBeGreaterThan(44);
    for (let i = 1; i < all.length; i++) if (all[i].ends[0] === all[i - 1].ends[1]) expect(all[i].bend[0], `${all[i].x}, ${all[i].y}`).toBe(all[i - 1].bend[2]);
    for (const { bend, x } of all) { expect(Math.min(...bend)).toBeGreaterThanOrEqual(-MOST_UP); expect(Math.max(...bend)).toBeLessThanOrEqual(MOST_DOWN); if (!shape(x)) expect(bend).toEqual([0, 0, 0]); }
  }
});
it('a change far away leaves a bent cliff alone, water and a narrow shelf hold it still, and it is the same in parts', () => {
  const g = ridge(() => '--wild'), was = rim(g).filter((r) => r.x < 14);
  Object.assign(g.tiles[10 * 48 + 24], { water: true }), (g.tiles[30 * 48 + 30].h = 2);
  for (let y = 20; y < 30; y++) g.tiles[y * 48 + 24].water = true;
  expect(rim(g).filter((r) => r.x < 14)).toEqual(was);
  expect(rim(g).flatMap((r) => (r.x === 23 && r.y >= 19 ? [r.bend[2]] : r.x === 25 ? [r.bend[0]] : [])).every((n) => !n)).toBe(true);
  const names = (l: ReturnType<typeof landOf>) => l.map((s) => JSON.stringify(s)).sort();
  expect(names([0, 17].flatMap((y0) => [0, 21].flatMap((x0) => landOf(g, [], undefined, { x0, y0, x1: x0 ? 48 : 21, y1: y0 ? 48 : 17 }))))).toEqual(names(landOf(g, [])));
  // Only the outermost tile of the ridge is left at its height, and the land behind it is higher.
  const all = ridge(() => '--wild'), shelf = { ...all, tiles: all.tiles.map((t, i) => (t.h && all.tiles[i + 48]?.h ? { ...t, h: 8 } : t)) };
  expect([rim(shelf).length > 40, rim(shelf).flatMap((r) => r.bend).every((n) => !n)]).toEqual([true, true]);
});
it('the shape is a part of the name, so a level keeps it as it keeps the wall', () => {
  expect(unshaped(shaped('test-cliff', 'wild'))).toEqual({ id: 'test-cliff', shape: 'wild' });
  const l = newPainterly('x', 12);
  l.grid.tiles[14].wall = shaped('test-cliff', 'natural');
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))).grid.tiles[14].wall).toBe('test-cliff--natural');
  expect(readTileset({ ...four, id: 'a--b' }, '').faults.length).toBe(1);
});
