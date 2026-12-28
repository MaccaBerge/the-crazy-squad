// @ts-expect-error the tests run in Node, whose types the game does without
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { tileAt } from '../iso';
import { DEFAULT_LIGHT, phaseAt } from '../lighting';
import { newLevel, newPainterly, readLevel, toIsoLevel, writeLevel, type Thing } from '../levelFile';
import { AIR_KINDS, fliesAt, readAir } from './air';
import { DEFAULT_GROVE, scatter } from './groves';
import { FLORA, FLORA_IDS, flora, groundCut, PASS, sheetFile, SHEETS, SQUAD_64, variation, type SheetName } from './pack';
import { placed, touched, trunksOf } from './place';
import { depthsAt, waterAt } from './river';
import { airAt, darkAt, hourAt, PRESETS, sample, TWILIGHT } from './sky';
import { FLAT, landOf } from './slabs';
import { layAt, sameSoil, soilAt } from './soil';

const round = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const none = { standing: [], taken: new Set<number>(), guarded: new Set<number>() };

test('every sheet is there in the size the game cuts it by', () => {
  for (const [name, size] of Object.entries(SHEETS)) {
    const png = readFileSync(`public/${sheetFile(name as SheetName)}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], name).toEqual(size);
  }
});

test('the 36 plants are the approved ones, inside their sheets', () => {
  expect([...FLORA.keys()].filter((k) => !k.startsWith('lib:'))).toEqual([...FLORA_IDS]);
  for (const a of FLORA.values()) {
    if (a.sheet === 'library') continue;
    const [w, h] = SHEETS[a.sheet];
    expect(a.sx + a.w <= w && a.sy + a.h <= h, a.id).toBe(true);
  }
  expect(new Set(SQUAD_64).size).toBe(64);
});

test('the ground picture follows the corners and the place, and stays inside its sheet', () => {
  expect(groundCut(0, 0, 0, 0, 0)).toEqual({ sheet: 'terrain-0', x: 0, y: 0 });
  const last = groundCut(5, 5, 5, 5, 7);
  expect(last).toEqual({ sheet: 'terrain-1', x: 32 * 53, y: 16 * 95 });
  const seen = new Set(Array.from({ length: 256 }, (_, i) => variation(i % 16, i >> 4)));
  expect(seen.size).toBe(8);
  expect(variation(5, 9)).toBe(variation(5, 9));
});

test('a brush stroke on a corner is saved, and comes back', () => {
  const l = newPainterly('Glade', 12);
  layAt(l.grid, 12, 12, 'rocky-ground');
  layAt(l.grid, 3, 4, 'trail');
  tileAt(l.grid, 2, 2)!.keep = true;
  l.things.push({ kind: 'twilight-fern', x: 3, y: 3, dx: 5, dy: -2, flip: true, made: 4, locked: true }, { kind: 'air-mist', x: 5, y: 5, dx: 2, air: { radius: 90, name: 'By the pond', on: false } });
  l.groves = [{ ...DEFAULT_GROVE, id: 4, version: 1, cells: [27, 28, 40] }];
  const file = writeLevel(l), back = readLevel(round(file));
  expect(file.format).toBe(12);
  expect(file.soil!.length).toBe(13);
  expect(back).toEqual(l);
  expect(soilAt(back.grid, 12, 12)).toBe(4);
});

test('levels in the older looks are written as before, and unknown looks are refused', () => {
  const l = newLevel('Old', 10), file = writeLevel(l);
  expect(file.format).toBe(1);
  expect(Object.keys(file)).not.toContain('soil');
  expect(() => readLevel({ ...round(file), look: 'autumn' })).toThrow(/newer/);
  expect(readLevel({ ...round(file), look: undefined }).look).toBe('valley');
  expect(() => readLevel({ ...writeLevel(newPainterly('Bad', 10)), soil: ['000'] })).toThrow(/ground/);
  expect(() => readLevel({ ...round(file), things: [{ kind: 'twilight-fern', x: 1, y: 1 }] })).toThrow(/unknown/);
});

test('a mirrored plant swaps its blockers, and small ones block nothing', () => {
  const log = flora('twilight-fallen-log'), a = placed(log, { x: 4, y: 4 }), b = placed(log, { x: 4, y: 4, flip: true });
  expect(a.blockers.map((p) => [p.x - a.x, p.y - a.y])).toEqual(b.blockers.map((p) => [p.y - b.y, p.x - b.x]));
  expect(touched(a.blockers).length).toBeGreaterThan(1);
  const l = newPainterly('T', 10);
  expect(trunksOf(l.grid, 'twilight-stump', { x: 2, y: 2 })[0].height).toBe(10);
  expect(trunksOf(l.grid, 'twilight-fern', { x: 2, y: 2 })).toEqual([]);
  l.things.push({ kind: 'twilight-spruce', x: 6, y: 6 } as Thing);
  expect(toIsoLevel(l).flora).toHaveLength(1);
});

test('fill stops at other ground and at a change of height', () => {
  const l = newPainterly('T', 10);
  for (let y = 0; y <= 10; y++) layAt(l.grid, 5, y, 'trail');
  expect(sameSoil(l.grid, 0, 0)).toHaveLength(5 * 11);
  for (let y = 0; y < 10; y++) tileAt(l.grid, 0, y)!.h = 1;
  expect(sameSoil(l.grid, 0, 0).every((c) => c.x < 1)).toBe(true);
});

test('the presets are exact at their hours, and midnight has no seam', () => {
  for (const p of PRESETS) {
    expect(sample(p.hour).style).toEqual(p.style);
    expect(hourAt(phaseAt(p.hour))).toBeCloseTo(p.hour);
  }
  expect(sample(23.9999).style.fog).toBeCloseTo(sample(0).style.fog, 3);
  const plain = airAt({ ...DEFAULT_LIGHT, time: 20.5 }, phaseAt(20.5));
  expect(plain.gain).toEqual(TWILIGHT.style.gain);
  expect(plain.lift).toEqual(TWILIGHT.style.lift);
});

test('the nature brush repeats itself, spares paths and protected ground, and changes with its number', () => {
  const l = newPainterly('T', 24), all = l.grid.tiles.map((_, i) => i);
  for (let x = 0; x <= 24; x++) layAt(l.grid, x, 12, 'trail');
  for (let i = 0; i < 25 * 8; i++) l.grid.soil![i] = 1;
  const guarded = new Set([24 * 5 + 5]), look = { ...DEFAULT_GROVE, solids: true, density: 150 };
  const once = scatter(l.grid, look, all, { ...none, guarded });
  expect(once.length).toBeGreaterThan(60);
  expect(scatter(l.grid, look, all, { ...none, guarded })).toEqual(once);
  expect(scatter(l.grid, { ...look, seed: 58 }, all, { ...none, guarded })).not.toEqual(once);
  expect(once.some((t) => t.y === 11 || t.y === 12)).toBe(false);
  expect(once.some((t) => t.x === 5 && t.y === 5)).toBe(false);
  expect(new Set(once.map((t) => t.y * 24 + t.x)).size).toBe(once.length);
});

test('air reads odd files safely, and fireflies keep within their count', () => {
  for (const k of AIR_KINDS) expect(readAir(k, { radius: 9999, power: 'much', seed: -4 }).radius).toBe(150);
  const spot = { ...readAir('air-flies', { count: 12 }), kind: 'air-flies' as const, x: 0, y: 0, z: 0 };
  expect(fliesAt(spot, 3, 1).length).toBeLessThanOrEqual(12);
  expect(fliesAt({ ...spot, on: false }, 3, 1)).toEqual([]);
});

test('land: flat ground first, faces where it drops, a river with its banks, a bridge with a rail in front', () => {
  const l = newPainterly('T', 10), g = l.grid;
  for (let y = 0; y < 10; y++) for (let x = 0; x < 4; x++) tileAt(g, x, y)!.h = 1;
  for (let y = 0; y < 10; y++) for (let x = 6; x < 9; x++) Object.assign(tileAt(g, x, y)!, { ground: 'water', water: true });
  for (let x = 6; x < 9; x++) (tileAt(g, x, 5)!.ground = 'bridge'), delete tileAt(g, x, 5)!.water;
  Object.assign(tileAt(g, 4, 5)!, { ramp: 'W', ground: 'stairs' });
  expect([6, 7, 8].map((x) => depthsAt(g, x, 2))).toEqual([[2, 1, 1, 2], [1, 1, 1, 1], [1, 2, 2, 1]]);
  const land = landOf(g), frames = (f: number) => land.filter((s) => s.sheet === 'twilight-pass' && Math.floor(s.sx / 32) === f);
  expect(frames(PASS.face)).toHaveLength(14); // ten to the east, four to the south at the edge of the map
  expect(frames(PASS.stairs)).toHaveLength(1);
  expect(frames(PASS.nearRail)).toHaveLength(3);
  expect(frames(PASS.nearRail)[0].depth).not.toBe(FLAT);
  expect(land.filter((s) => s.kind === 2)).toHaveLength(30);
});

test('falls: each piece knows its sides, its foot and how much falls above it', () => {
  const g = newPainterly('T', 6).grid;
  for (let y = 0; y < 6; y++) for (let x = 2; x < 4; x++) Object.assign(tileAt(g, x, y)!, { ground: 'water', water: true, h: y < 3 ? 2 : 0 });
  expect(landOf(g).filter((s) => s.kind === 3).map((s) => [s.tile % 6, s.lo / 16, s.phase])).toEqual([[2, 0, 2 + 8 + 16], [2, 1, 2], [3, 0, 4 + 8 + 16], [3, 1, 4]]);
});

test('water: deep away from the banks, and one tile of it still runs on', () => {
  const g = newPainterly('T', 14).grid, wet = (x: number, y: number) => Object.assign(tileAt(g, x, y)!, { ground: 'water', water: true });
  for (let y = 0; y < 14; y++) for (let x = 0; x < 6; x++) wet(x, y);
  for (let x = 6; x < 10; x++) wet(x, 7);
  expect(depthsAt(g, 0, 3)).toEqual([0, 0, 0, 0]); // a lake that leaves the level has no bank there
  expect(depthsAt(g, 4, 3)).toEqual([0, 1, 1, 0]);
  expect(depthsAt(g, 5, 3)).toEqual([1, 2, 2, 1]);
  const row = (x: number) => waterAt(g, x, 7).sy / 16;
  expect([4, 5, 6, 8, 9].map(row)).toEqual([0, 2, 3, 3, 1]);
  expect([4, 5, 9].map((x) => waterAt(g, x, 7).joined)).toEqual([false, true, true]);
});

test('puddles chosen for a level are saved, and only then ask for a newer editor', () => {
  const l = newPainterly('Wet', 10);
  expect(writeLevel(l).format).toBe(12);
  l.weather.puddles = 'always';
  const file = writeLevel(l);
  expect(file.format).toBe(14);
  expect(readLevel(round(file)).weather.puddles).toBe('always');
});
