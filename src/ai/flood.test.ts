import { expect, it } from 'vitest';
import type { IsoGrid } from '../world/iso';
import { Flood, Sheet } from './flood';
import { IsoNavigation, IsoPursuit } from './isoNavigation';
import { cellFeet, findPath, type Cell } from './path';

const dice = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
const land = (w: number, h: number, wet: (x: number, y: number) => boolean): IsoGrid => ({ w, h, tiles: Array.from({ length: w * h }, (_, i) => (wet(i % w, Math.floor(i / w)) ? { h: 0, ground: 'water', water: true } : { h: 0, ground: 'grass' })) });
const wetIn = (g: IsoGrid) => (x: number, y: number) => x < 0 || y < 0 || x >= g.w || y >= g.h || !!g.tiles[y * g.w + x].water;
const steps = (p: readonly Cell[]) => p.slice(1).reduce((n, c, i) => n + (c.x !== p[i].x && c.y !== p[i].y ? 7 : 5), 0);
const feet = (x: number, y: number) => cellFeet({ x, y }, 6);

it('finds a way wherever there is one, as short alone as for a pack, and never through what is closed', () => {
  let ways = 0, none = 0;
  const sheet = new Sheet(24 * 24);
  for (let seed = 1; seed <= 40; seed++) {
    const roll = dice(seed), wet = Array.from({ length: 576 }, () => roll() < 0.35), g = land(24, 24, (x, y) => wet[y * 24 + x]), shut = wetIn(g), open = [...g.tiles.keys()].filter((k) => !wet[k]).map((k) => ({ x: k % 24, y: Math.floor(k / 24) }));
    const to = open[Math.floor(roll() * open.length)], pack = new Flood(g, shut, [to]);
    for (let n = 0; n < 12; n++) {
      const from = open[Math.floor(roll() * open.length)], old = findPath(shut, from, to), alone = new Flood(g, shut, [to], from, sheet), there = alone.reach(from);
      expect(there).toBe(!!old);
      expect(pack.reach(from)).toBe(there);
      if (!there) none++; else {
        const a = pack.path(from), b = alone.path(from);
        expect([a[0], a.at(-1)]).toEqual([from, to]);
        expect(steps(a)).toBe(steps(b));
        expect(steps(a)).toBeLessThanOrEqual(steps(old!));
        a.slice(1).forEach((c, i) => { const p = a[i]; expect(shut(c.x, c.y) || shut(p.x, c.y) || shut(c.x, p.y)).toBe(false); });
        ways++;
      }
      sheet.clean();
    }
  }
  expect(Math.min(ways, none)).toBeGreaterThan(30);
});

it('goes on where it stopped', () => {
  const f = new Flood(land(60, 60, () => false), () => false, [{ x: 1, y: 1 }]);
  let goes = 1;
  while (f.reach({ x: 58, y: 40 }, 100) === undefined) goes++;
  expect(goes).toBeGreaterThan(5);
  expect(f.path({ x: 58, y: 40 })).toHaveLength(58);
});

// A river right through, with one bridge at the far end: the way round is over 200 tiles.
const river = land(100, 100, (x, y) => x === 50 && y !== 99);

it('a pack gets to the squad over a bridge far away, a little work in every step', () => {
  const nav = new IsoNavigation(river, []), dogs = Array.from({ length: 12 }, (_, n) => ({ at: feet(44, 2 + n), chase: new IsoPursuit(nav) })), prey = feet(56, 5);
  let looks = 0, most = 0, first = 0;
  const fits = nav.fits.bind(nav);
  nav.fits = (p) => (looks++, fits(p));
  for (let i = 0; i < 60; i++) {
    looks = 0, nav.tick(1 / 60);
    for (const d of dogs) d.chase.steer(d.at, prey, 1 / 60, prey);
    most = Math.max(most, looks);
    if (!first && dogs.every((d) => d.chase.path.length)) first = i + 1;
  }
  expect(first).toBeGreaterThan(1);
  expect(first).toBeLessThan(20);
  expect(most).toBeLessThan(2000);
});

it('a pack that cannot get there looks only once a while', () => {
  const nav = new IsoNavigation(land(60, 60, (x) => x === 30), []), prey = feet(40, 30), dogs = Array.from({ length: 12 }, (_, n) => ({ at: feet(20, 20 + n), chase: new IsoPursuit(nav) }));
  let looks = 0;
  const fits = nav.fits.bind(nav);
  nav.fits = (p) => (looks++, fits(p));
  for (let i = 0; i < 60; i++) { nav.tick(1 / 60); for (const d of dogs) expect(d.chase.steer(d.at, prey, 1 / 60, prey)).toEqual(d.at); }
  expect(looks).toBeLessThan(4000); // the squad's side of the river once, not twelve dogs three times a second
});

it('a shared search is not used after the land changed for long', () => {
  const g = land(20, 20, (x) => x === 10), nav = new IsoNavigation(g, []), a = feet(5, 5), b = feet(15, 5);
  nav.tick(0);
  expect(nav.hunt(a, b)).toEqual([]);
  Object.assign(g.tiles[5 * 20 + 10], { water: false, ground: 'bridge' });
  for (let i = 0; i < 90; i++) nav.tick(1 / 60);
  expect(nav.hunt(a, b)!.length).toBeGreaterThan(5);
});
