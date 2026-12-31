import { expect, test } from 'vitest';
import { MAX_HEIGHT, passable } from '../world/iso';
import { footprint, newPainterly, writeLevel, type Level } from '../world/levelFile';
import { DEFAULT_CLIMB, layClimb, lookRound, wayAlong } from './climb';
import { LevelDoc } from './document';
import { DEFAULT_MOUNTAIN, hillside, Mountain, raise } from './mountain';

const near = (l: Level) => () => l.things, text = (l: Level) => JSON.stringify(writeLevel(l)), N = 48;
const LINE = Array.from({ length: 12 }, (_, i) => ({ x: 18 + i, y: 22 })), look = { ...DEFAULT_MOUNTAIN, seed: 5 };
const flat = () => { const l = newPainterly('Flat', N); l.things = [{ kind: 'start', x: 3, y: 44 }]; return l; };
const top = (l: Level) => Math.max(...l.grid.tiles.map((t) => t.h));

test('drawn bit by bit it is the same as at once, and the same number gives the same one', () => {
  const [a, b, c] = [flat(), flat(), flat()], m = new Mountain(b, look, near(b));
  raise(a, LINE, look, near(a));
  for (const p of LINE) m.add([p]);
  m.done();
  expect(text(b)).toBe(text(a));
  raise(c, LINE, { ...look, seed: 6 }, near(c));
  expect(text(c)).not.toBe(text(a));
});

test('it is about as high as it was set, ends in the level land, and can be climbed on foot', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const l = flat(), { grid: g } = l;
    raise(l, LINE, { ...look, seed, grows: false }, near(l));
    expect(Math.abs(top(l) - look.high), `${seed}`).toBeLessThanOrEqual(3);
    for (let i = 0; i < N; i++) for (const k of [i, i * N, i * N + N - 1, (N - 1) * N + i]) expect(g.tiles[k].h).toBe(0);
    const seen = new Set([44 * N + 3]);
    for (const k of seen) { const x = k % N, y = (k - x) / N; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + i >= 0 && x + i < N && y + j >= 0 && y + j < N && passable(g, x, y, x + i, y + j)) seen.add((y + j) * N + x + i); }
    expect(Math.max(...[...seen].map((k) => g.tiles[k].h)), `${seed}`).toBeGreaterThanOrEqual(look.high / 2);
  }
});

test('water, stairs, protected ground and houses stay as they are', () => {
  const l = flat(), { tiles } = l.grid, at = (x: number, y: number) => tiles[y * N + x];
  for (let y = 0; y < N; y++) tiles[y * N + 26] = { h: 0, ground: 'water', water: true };
  at(18, 24).keep = true;
  const cabin = { kind: 'cabin' as const, x: 20, y: 26 };
  l.things.push(cabin);
  raise(l, LINE, { ...look, high: MAX_HEIGHT }, near(l));
  for (let y = 0; y < N; y++) expect(at(26, y)).toEqual({ h: 0, ground: 'water', water: true });
  expect(at(18, 24)).toMatchObject({ h: 0, keep: true });
  for (const [x, y] of footprint(cabin)) expect(at(x, y).h, `${x},${y}`).toBe(0);
  expect(top(l)).toBeLessThanOrEqual(MAX_HEIGHT);
});

test('the last one can be made again in another way, and one undo takes it all back', () => {
  const doc = new LevelDoc(flat()), was = text(doc.whole);
  const draw = (high: number) => { const m = new Mountain(doc.level, { ...look, high }, near(doc.level)); doc.touch(m.add(LINE)); m.done(), doc.touch(), doc.commit(); };
  doc.begin(), draw(5);
  const low = top(doc.whole);
  expect(doc.again()).toBe(true);
  expect(text(doc.whole)).toBe(was);
  draw(12);
  expect(top(doc.whole)).toBeGreaterThan(low);
  doc.undo();
  expect([text(doc.whole), doc.canUndo, doc.again()]).toEqual([was, false, false]);
});

test('land that is pulled up runs out as a hillside that can be walked up', () => {
  const l = flat(), { grid: g } = l, cells = [{ x: 20, y: 20 }, { x: 21, y: 20 }];
  hillside(l, cells, () => 4, near(l));
  expect([g.tiles[20 * N + 20].h, g.tiles[20 * N + 40].h]).toEqual([4, 0]);
  for (let x = 1; x < N; x++) expect(passable(g, x - 1, 20, x, 20), `${x}`).toBe(true);
});

test('a path that climbs goes up it, and all of the path can be walked', () => {
  let tried = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const l = flat(), { grid: g } = l;
    raise(l, LINE, { ...look, seed, grows: false }, near(l));
    const drawn = [...Array.from({ length: 24 }, (_, i) => ({ x: 8 + i, y: 40 })), ...Array.from({ length: 6 }, (_, i) => ({ x: 31, y: 39 - i })), ...Array.from({ length: 18 }, (_, i) => ({ x: 30 - i, y: 34 })), ...Array.from({ length: 6 }, (_, i) => ({ x: 13, y: 33 - i })), ...Array.from({ length: 10 }, (_, i) => ({ x: 14 + i, y: 28 }))];
    const way = wayAlong(l, drawn, DEFAULT_CLIMB, lookRound(l, drawn, DEFAULT_CLIMB, near(l), { small: new Set(), big: new Set() }))!;
    if (way.up < way.need) continue;
    tried++, layClimb(l, way, DEFAULT_CLIMB, near(l));
    const [first] = way.tiles.keys(), seen = new Set([first]);
    for (const k of seen) { const x = k % N, y = (k - x) / N; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const to = (y + j) * N + x + i; if (way.tiles.has(to) && passable(g, x, y, x + i, y + j)) seen.add(to); } }
    expect(seen.size, `${seed}`).toBe(way.tiles.size);
  }
  expect(tried).toBeGreaterThan(3);
});
