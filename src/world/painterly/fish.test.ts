import { expect, test } from 'vitest';
import { TILE } from '../constants';
import { project, sortKey, type IsoGrid, type IsoTile } from '../iso';
import { Fish, FISH_CELL, FISH_KINDS, fishArt, roomy, swimming, type FishAround, type Rise } from './fish';
import { flora } from './pack';

const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** Grass with water where `wet` says, all at one height. */
const land = (wet: (x: number, y: number) => boolean, h = 0): IsoGrid => ({ w: 40, h: 40, tiles: Array.from({ length: 1600 }, (_, k): IsoTile => (wet(k % 40, Math.floor(k / 40)) ? { h, ground: 'water', water: true } : { h, ground: 'grass' })) });
const lake = (x: number, y: number) => x > 12 && x < 28 && y > 12 && y < 28;
const middle = project(20 * TILE, 20 * TILE), far = { x: 0, y: 0 };
const around = (more: Partial<FishAround> = {}): FishAround => ({ view: { x: middle.x - 240, y: middle.y - 135, w: 480, h: 270 }, squad: far, running: false, dogs: [], ...more });
const run = (fish: Fish, a: FishAround, seconds: number, each?: () => void) => { const all: Rise[] = []; for (let t = 0; t < seconds; t += 0.05) all.push(...fish.step(0.05, a)), each?.(); return all; };

test('fish keep to the water, at any height, and never grow too many', () => {
  for (const [wet, h] of [[lake, 0], [lake, 2], [(x: number) => x === 20 || x === 21, 0]] as const) {
    const g = land(wet, h), fish = new Fish(g, seeded());
    run(fish, around({ view: { ...around().view, y: middle.y - 135 - h * 16 } }), 120, () => { expect(fish.all.length).toBeLessThanOrEqual(16); for (const f of fish.all) expect(roomy(g, f.x, f.y, f.z, 4)).toBe(true); });
    expect(fish.all.length).toBeGreaterThan(2);
  }
  const dry = new Fish(land(() => false), seeded());
  expect(run(dry, around(), 20)).toEqual([]);
  expect(dry.drawn(around().view)).toEqual([]);
});

test('they shoot off from whoever comes to the bank and from what hits the water', () => {
  const fish = new Fish(land(lake), seeded());
  run(fish, around(), 5);
  const f = fish.all[0], from = { x: f.x + 12, y: f.y }, was = Math.hypot(f.x - from.x, f.y - from.y);
  fish.scare(from);
  run(fish, around(), 0.6);
  expect(Math.hypot(f.x - from.x, f.y - from.y)).toBeGreaterThan(was + 15);
  const squad = { x: 20 * TILE, y: 20 * TILE };
  run(fish, around({ squad }), 4);
  for (const o of fish.all) expect(Math.hypot(o.x - squad.x, o.y - squad.y)).toBeGreaterThan(1.5 * TILE);
});

test('in a river they face the current and hold their place', () => {
  const fish = new Fish(land((x) => x > 17 && x < 23), seeded()), a = around({ current: () => ({ x: 0, y: 1 }) });
  run(fish, a, 6);
  const was = fish.all.map((f) => ({ f, x: f.x, y: f.y }));
  run(fish, a, 5);
  expect(was.length).toBeGreaterThan(2);
  for (const { f, x, y } of was) { expect(Math.sin(f.dir)).toBeLessThan(-0.85); expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(40); }
});

test('now and then one leaps: a splash as it leaves the water and one as it falls back', () => {
  const g = land(lake), fish = new Fish(g, seeded());
  let shown = 0;
  const big = run(fish, around(), 240, () => { shown = Math.max(shown, fish.over(around().view).length); }).filter((r) => r.big);
  expect(big.length).toBeGreaterThan(5);
  expect(big.length).toBeLessThan(30);
  expect(shown).toBe(1); // the water mirrors it
  for (const r of big) expect(roomy(g, r.x, r.y, r.z, 4)).toBe(true);
});

test('every kind has its drawing, and only what suits the water comes', () => {
  for (const k of FISH_KINDS) { const a = flora(fishArt(k)); expect([k, a.w, a.h, a.anchor]).toEqual([k, FISH_CELL.w, FISH_CELL.h, [...FISH_CELL.foot]]); }
  const kinds = (wet: (x: number, y: number) => boolean, current?: FishAround['current']) => { const all = new Set<string>(); for (let n = 1; n < 12; n++) { const fish = new Fish(land(wet), seeded(n * 31)); run(fish, around({ current }), 20, () => { expect(fish.all.filter((f) => f.kind === 'pike').length).toBeLessThan(2); for (const f of fish.all) all.add(f.kind); }); } return all; };
  expect(kinds(lake)).toEqual(new Set(FISH_KINDS));
  // Half of it stands still, and the pike and the perch keep to that half.
  for (let n = 1; n < 8; n++) { const fish = new Fish(land(lake), seeded(n * 7)); fish.step(0.6, around({ current: (x) => (x > 20 * TILE ? { x: 0, y: 1 } : undefined) })); for (const f of fish.all) if (f.kind === 'pike') expect(f.x).toBeLessThanOrEqual(20 * TILE); }
  expect(kinds((x) => x > 17 && x < 23, () => ({ x: 0, y: 1 }))).toEqual(new Set(['minnow', 'trout', 'char']));
});

test('its strips hang together from nose to tail, whichever way it swims', () => {
  for (const kind of FISH_KINDS) for (let i = 0; i < 16; i++) {
    const strips = swimming({ x: 100, y: 80, z: 0, dir: i * 0.4, kind, beat: i, turn: 0, show: 1 }), [l, , r] = flora(fishArt(kind)).bounds;
    strips.forEach((q, n) => { const next = strips[n + 1]; if (!next) return; const back = (q.ox - 1) * q.scale!, a = (q.turn! * Math.PI) / 180; expect(q.x - Math.cos(a) * back).toBeCloseTo(next.x, 1); expect(q.y - Math.sin(a) * back).toBeCloseTo(next.y, 1); });
    expect(strips.reduce((n, q) => n + q.w, 0) - strips.length + 1).toBeCloseTo(r - l);
  }
});

test('they swim under water that has frozen over, are drawn under the ice and never break it', () => {
  for (const h of [0, 1]) {
    const g = land(lake, h), fish = new Fish(g, seeded(5)), view = { ...around().view, y: middle.y - 135 - h * 16 }, a = around({ view }), frozen = (x: number, y: number) => Math.floor(y / TILE) === 20 && lake(Math.floor(x / TILE), 20);
    run(fish, a, 5);
    for (let x = 13; x < 28; x++) g.tiles[20 * 40 + x].water = false; // as syncGate does
    const ice = (x: number) => (h ? sortKey((x + 0.5) * TILE, 20.5 * TILE, 0) + 0.03 : -2e6); // floorDepth in painterlyView.ts
    let under = 0;
    const rises = run(fish, a, 240, () => {
      for (const f of fish.all) if (frozen(f.x, f.y)) under++;
      for (const { quad, key } of fish.drawn(view)) {
        const sx = quad.x - Math.cos((quad.turn! * Math.PI) / 180) * 2, sy = quad.y - Math.sin((quad.turn! * Math.PI) / 180) * 2 + h * 16, x = sy + sx / 2, y = sy - sx / 2;
        if (!quad.flip && quad.exact && frozen(x, y)) expect(key).toBeLessThan(ice(Math.floor(x / TILE)));
      }
    });
    expect(under).toBeGreaterThan(20);
    for (const r of rises) expect(frozen(r.x, r.y)).toBe(false);
  }
});
