import { describe, expect, it } from 'vitest';
import { isSolidFlora } from '../world/painterly/pack';
import { newPainterly, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { surveyWay } from '../world/way';
import { landscape, lookFor } from './landscape';
import { dice, flow } from './terrain';
import { DEFAULT_TRAIL, withTrail } from './trail';

const plain = (l: Level) => JSON.stringify(writeLevel(l));
const at = (l: Level, x: number, y: number) => y * l.grid.w + x;
/** A trail across the level that bends, with the start at one end and the exit at the other. */
function across(size: number, seed: number, l = newPainterly('A', size)) {
  const line = new Set<number>();
  let was = 0;
  for (let x = 4; x < size - 4; x++) { const y = Math.round(size * (0.25 + 0.5 * flow(x, 3, 9, seed, 5))); for (let j = Math.min(y, was || y); j <= Math.max(y, was || y); j++) line.add(at(l, x, j)); was = y; }
  const ends = [...line], put = (kind: 'start' | 'exit', k: number): Thing => ({ kind, x: k % size, y: Math.floor(k / size) });
  l.things = [...l.things.filter((t) => t.kind !== 'start' && t.kind !== 'exit'), put('start', ends[0]), put('exit', ends[ends.length - 1])];
  return { l, line };
}
/** How far from the trail the squad gets. */
function strays(l: Level, line: ReadonlySet<number>) {
  const { reach } = surveyWay(l), { w, h } = l.grid, on = [...line];
  let most = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (reach(x, y) === 'here') most = Math.max(most, Math.min(...on.map((k) => Math.hypot(k % w - x, Math.floor(k / w) - y))));
  return most;
}

describe('a trail through the forest', () => {
  it('lets nobody out, and through to the end', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) for (const room of [0, 2, 5]) {
      const { l, line } = across(44, seed), was = plain(l), m = withTrail(l, { ...DEFAULT_TRAIL, room, seed }, line);
      expect(strays(m, line)).toBeLessThanOrEqual(room + 3 + DEFAULT_TRAIL.soft);
      expect(surveyWay(m).findings).toEqual([]);
      expect(plain(l)).toBe(was); // the level itself is left alone
      expect(plain(readLevel(JSON.parse(plain(m))))).toBe(plain(m));
    }
  });
  it('lets nobody out where there was forest, water and hills', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { l, line } = across(48, seed, landscape(newPainterly('A', 48), lookFor(seed % 2 ? 'River valley' : 'Highlands', seed, false)));
      expect(strays(withTrail(l, { ...DEFAULT_TRAIL, seed }, line), line)).toBeLessThanOrEqual(DEFAULT_TRAIL.depth + 2);
    }
  });
  it('closes with any mix of forest, banks and water', () => {
    let banks = 0, water = 0;
    for (let seed = 1; seed < 40; seed++) {
      const { l, line } = across(48, seed), look = { room: seed % 6, soft: (seed >> 1) % 7, land: [0, 50, 100][seed % 3], depth: 5 + (seed % 16), seed }, m = withTrail(l, look, line), way = surveyWay(m);
      expect(strays(m, line)).toBeLessThanOrEqual(look.room + Math.max(5, look.soft + 3));
      expect(way.findings).toEqual([]);
      for (const k of line) expect(way.reach(k % 48, Math.floor(k / 48))).toBe('here');
      for (const t of m.grid.tiles) (banks += t.h), (water += t.water ? 1 : 0);
      if (!look.land) expect(m.grid.tiles).toEqual(l.grid.tiles);
    }
    expect(banks).toBeGreaterThan(200), expect(water).toBeGreaterThan(200);
  });
  it('looks grown: bushes at its feet, and never a row of logs or stumps', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { l, line } = across(44, seed), { things } = withTrail(l, { ...DEFAULT_TRAIL, seed }, line), of = (...kinds: string[]) => things.filter((t) => t.made === undefined && kinds.includes(t.kind)), cut = of('twilight-stump', 'twilight-fallen-log');
      for (const a of cut) for (const b of cut) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThan(5);
      expect(of('twilight-fern', 'twilight-juniper', 'twilight-blueberry', 'twilight-berry-bush').length).toBeGreaterThan(20);
    }
  });
  it('opens a hidden way where one is drawn, now or later, with only bushes in it', () => {
    const l = newPainterly('A', 40), line = new Set<number>(), gap = new Set<number>();
    for (let x = 3; x < 37; x++) line.add(at(l, x, 20));
    for (let n = 1; n <= 8; n++) gap.add(at(l, 20 + n, 20 - n)); // corner to corner
    Object.assign(l.things.find((t) => t.kind === 'start')!, { x: 5, y: 20 });
    const shut = withTrail(l, DEFAULT_TRAIL, line);
    expect(surveyWay(shut).reach(28, 12)).not.toBe('here');
    for (let seed = 1; seed < 25; seed++) for (const m of [withTrail(l, { ...DEFAULT_TRAIL, seed }, line, gap), withTrail(shut, { ...DEFAULT_TRAIL, seed }, new Set(), gap)]) {
      expect(surveyWay(m).reach(28, 12)).toBe('here');
      expect(strays(m, new Set([...line, ...gap]))).toBeLessThanOrEqual(5 + DEFAULT_TRAIL.soft);
      expect(m.things.filter((t) => gap.has(at(m, t.x, t.y)) && isSolidFlora(t.kind))).toEqual([]);
    }
  });
  it('leaves room to walk in hidden ways of every shape', () => {
    for (let seed = 1; seed < 40; seed++) {
      const l = newPainterly('A', 40), line = new Set<number>(), gap = new Set<number>();
      for (let x = 3; x < 37; x++) line.add(at(l, x, 24));
      Object.assign(l.things.find((t) => t.kind === 'start')!, { x: 5, y: 24 });
      let x = 20;
      for (let y = 23; y > 13; y--) { gap.add(at(l, x, y)); const to = x + Math.floor(dice(y, seed, 3) * 5) - 2; while (x !== to) (x += Math.sign(to - x)), gap.add(at(l, x, y)); }
      expect(surveyWay(withTrail(l, { ...DEFAULT_TRAIL, seed }, line, gap)).reach(x, 14)).toBe('here');
    }
  });
  it('joins a trail that was made before, and leaves both open', () => {
    const l = newPainterly('A', 56), one = new Set<number>(), two = new Set<number>();
    for (let n = 4; n < 52; n++) one.add(at(l, n, 28)), two.add(at(l, 28, n));
    l.things = [{ kind: 'start', x: 5, y: 28 }, { kind: 'exit', x: 28, y: 50 }, { kind: 'checkpoint', x: 50, y: 28 }];
    const m = withTrail(withTrail(l, DEFAULT_TRAIL, one), { ...DEFAULT_TRAIL, seed: 9 }, two);
    expect(surveyWay(m).findings).toEqual([]);
    expect(strays(m, new Set([...one, ...two]))).toBeLessThanOrEqual(6 + DEFAULT_TRAIL.soft);
  });
  it('keeps what was placed, with a way to it, and protected ground as it was', () => {
    const { l, line } = across(44, 3), k = [...line][18], x = k % 44, y = Math.floor(k / 44);
    const own: Thing[] = [{ kind: 'treat', x, y: y - 6 }, { kind: 'bruiser', x: x + 6, y: y + 6 }, { kind: 'twilight-spruce', x: x - 5, y: y - 6, locked: true }];
    l.things.push(...own), (l.grid.tiles[at(l, x - 8, y + 6)].keep = true);
    const m = withTrail(l, DEFAULT_TRAIL, line), way = surveyWay(m);
    for (const t of own) expect(m.things).toContainEqual(t);
    expect([way.reach(x, y - 6), way.reach(x + 6, y + 6)]).toEqual(['here', 'here']);
    expect(m.things.some((t) => t.x === x - 8 && t.y === y + 6)).toBe(false);
  });
});
