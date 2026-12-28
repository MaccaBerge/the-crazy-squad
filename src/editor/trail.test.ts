import { describe, expect, it } from 'vitest';
import { isSolidFlora } from '../world/painterly/pack';
import { newPainterly, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { surveyWay } from '../world/way';
import { pack, unpack } from '../../server/pack';
import type { Trail } from '../world/trails';
import { cut, enlarge } from './enlarge';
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
      const { l, line } = across(44, seed), { things } = withTrail(l, { ...DEFAULT_TRAIL, seed }, line), of = (...kinds: string[]) => things.filter((t) => kinds.includes(t.kind)), cut = of('twilight-stump', 'twilight-fallen-log').filter((t) => !t.dy); // those deep in the woods grow off the middle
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

/** Tiles in a line from a to b, side by side. */
function from(l: Level, [x, y]: [number, number], [a, b]: [number, number]) { const out = [at(l, x, y)]; while (x !== a || y !== b) { if (Math.abs(a - x) >= Math.abs(b - y)) x += Math.sign(a - x); else y += Math.sign(b - y); out.push(at(l, x, y)); } return out; }
/** What a level is, whatever the order things stand in. */
const same = (l: Level) => { const f = writeLevel(l); return JSON.stringify({ ...f, things: f.things.map((t) => JSON.stringify(t)).sort() }); };

describe('trails that were made before', () => {
  const spot = (n: number, seed: number) => 5 + Math.floor(dice(n, seed, 9) * 46);
  it('grow as one where they meet, whatever they look like, and nobody gets out', () => {
    for (let seed = 1; seed < 25; seed++) {
      let l = newPainterly('A', 56), was: number[] = [];
      const all = new Set<number>(), look = { room: seed % 4, soft: (seed >> 1) % 5, land: [0, 50, 100][seed % 3], depth: 14, seed }, first: [number, number] = [spot(0, seed), spot(1, seed)];
      l.things = [{ kind: 'start', x: first[0], y: first[1] }, { kind: 'exit', x: first[0], y: first[1] }];
      for (let n = 0; n < 3; n++) { // each from somewhere on the one before it
        const k = was.length ? was[Math.floor(dice(n, seed, 4) * was.length)] : at(l, ...first), line = from(l, [k % 56, Math.floor(k / 56)], [spot(n * 2 + 2, seed), spot(n * 2 + 3, seed)]);
        for (const c of line) all.add(c);
        (l = withTrail(l, { ...look, seed: seed + n }, new Set(line))), (was = line);
      }
      const way = surveyWay(l);
      expect(l.trails).toHaveLength(1), expect(way.findings).toEqual([]);
      for (const k of all) expect(way.reach(k % 56, Math.floor(k / 56))).toBe('here');
      expect(strays(l, all)).toBeLessThanOrEqual(look.room + Math.max(5, look.soft + 3));
    }
  });
  it.each([3, 7, 11, 15, 20, 26])('stay open and shut when one is made %i tiles from it', (apart) => { // each by itself: together they take GitHub longer than a test may
    for (let seed = 1; seed < 8; seed++) {
      const l = newPainterly('A', 56), one = new Set(from(l, [4, 12], [51, 14])), two = new Set(from(l, [4, 12 + apart], [51, 14 + apart]));
      l.things = [{ kind: 'start', x: 4, y: 12 }];
      const look = { ...DEFAULT_TRAIL, land: seed % 2 ? 50 : 100, seed }, m = withTrail(withTrail(l, look, one), { ...look, seed: seed + 50 }, two), way = surveyWay(m), joined = m.trails!.length === 1;
      expect(joined).toBe(apart < 17);
      for (const k of one) expect(way.reach(k % 56, Math.floor(k / 56))).toBe('here');
      if (!joined) expect(strays(m, one)).toBeLessThanOrEqual(5 + DEFAULT_TRAIL.soft);
      const there = { ...m, things: m.things.map((t) => (t.kind === 'start' ? { ...t, y: 12 + apart } : t)) }; // and from the other one
      const back = surveyWay(there);
      for (const k of two) expect(back.reach(k % 56, Math.floor(k / 56))).toBe('here');
      if (!joined) expect(strays(there, two)).toBeLessThanOrEqual(5 + DEFAULT_TRAIL.soft);
    }
  });
  it('are gone without a trace when they are taken away, and can be made anew', () => {
    for (let seed = 1; seed < 12; seed++) {
      const l = landscape(newPainterly('A', 48), lookFor(seed % 2 ? 'River valley' : 'Highlands', seed, false)), one = new Set(from(l, [6, 10], [40, 12])), two = new Set(from(l, [6, 34], [40, 36])), gap = new Set(from(l, [20, 34], [24, 42])), look = { ...DEFAULT_TRAIL, seed };
      const a = withTrail(l, look, one), both = withTrail(a, look, two, gap), [first, second] = both.trails!;
      expect([first.id, both.trails!.length]).toEqual([a.trails![0].id, 2]);
      expect(same(withTrail(both, look, new Set(), new Set(), second.id))).toBe(same(a));
      expect(same(withTrail(withTrail(both, look, new Set(), new Set(), first.id), look, new Set(), new Set(), second.id))).toBe(same(l));
      expect(same(withTrail(both, second.look, new Set(second.line), new Set(second.gaps), second.id))).toBe(same(both)); // as it is, it comes out the same
      expect(same(withTrail(a, { ...look, land: 0 }, one, undefined, first.id))).toBe(same(withTrail(l, { ...look, land: 0 }, one)));
    }
  });
  it('leave alone what was done there by hand since', () => {
    const { l, line } = across(44, 3), m = withTrail(l, DEFAULT_TRAIL, line), [{ id }] = m.trails!, own = m.things.filter((t) => t.made === id), mine: Thing = { kind: 'twilight-old-oak', x: 2, y: 2 };
    (own[0].locked = true), delete own[1].made, m.things.push(mine);
    const bare = withTrail(m, DEFAULT_TRAIL, new Set(), new Set(), id), { made: _, ...kept } = own[0];
    expect(bare.trails).toBeUndefined();
    for (const t of [kept, own[1], mine]) expect(bare.things).toContainEqual(t);
    expect(bare.things.some((t) => t.made === id)).toBe(false);
  });
  it('are kept in the file, also of a gigantic level, and go with the land', () => {
    for (const size of [44, 160]) {
      const { l, line } = across(size, 5), m = withTrail(landscape(l, lookFor('River valley', 3, false)), DEFAULT_TRAIL, line), file = JSON.parse(plain(m)), back = readLevel(file);
      const order = (t: Trail) => ({ ...t, line: [...t.line].sort((a, b) => a - b), soil: [...t.soil].sort((a, b) => a[0] - b[0]), gone: t.gone.map((g) => JSON.stringify({ made: g.made, ...g })).sort() });
      expect(file.format).toBe(23), expect(back.trails!.map(order)).toEqual(m.trails!.map(order)), expect(same(back)).toBe(same(m));
      expect(JSON.parse(unpack(pack(plain(m))))).toEqual(file);
      const bare = (l: Level) => same(withTrail(l, DEFAULT_TRAIL, new Set(), new Set(), l.trails![0].id)), was = bare(back);
      enlarge(back, 'N', 4), enlarge(back, 'W', 3), cut(back, 'W', 3), cut(back, 'N', 4);
      expect(bare(back)).toBe(was);
    }
    expect(readLevel({ ...JSON.parse(plain(withTrail(newPainterly('A', 40), DEFAULT_TRAIL, new Set([820])))), trails: [{ id: 1 }, 'x'] }).trails).toBeUndefined();
  });
});
