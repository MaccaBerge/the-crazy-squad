import { expect, test } from 'vitest';
import { DEFAULT_LIGHT, phaseAt } from '../lighting';
import { readCard, toFlora } from '../../library/card';
import { findGlows, glowsOf, lampsOn, shines } from './glow';
import { glowPower, poolsOf, tintOn } from './moment';
import { airAt, PRESETS, sample } from './sky';

const at = (hour: number, more = {}) => airAt({ ...DEFAULT_LIGHT, time: hour, ...more }, phaseAt(hour));
const sum = (c: readonly number[]) => c[0] + c[1] + c[2];
const asset = (id: string, group: string, more = {}) => toFlora(readCard({ format: 1, id, name: id.replace(/-/g, ' '), group, frame: [40, 40], foot: [20, 35], blocks: [1, 1], ...more }).card!);
/** A dark picture with a lit window of so many px a side. */
const window = (side: number) => { const px = new Uint8Array(40 * 40 * 4); for (let i = 0; i < px.length; i += 4) px.set([63, 27, 46, 255], i); for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) px.set([252, 197, 73, 255], ((10 + y) * 40 + 20 + x) * 4); return px; };

test('what stands takes the light of the hour: as painted at twilight, brighter by day, darkest at night', () => {
  expect([at(20.5).stand, at(20.5).raise, at(20.5).open]).toEqual([[1, 1, 1], [0, 0, 0], 0]);
  expect(at(13).open).toBeGreaterThan(0.5);
  expect(sum(at(13).stand)).toBeGreaterThan(3);
  expect(sum(at(23).stand)).toBeLessThan(2);
  expect(sum(at(23).gain)).toBeLessThan(sum(at(20.5).gain));
});

test('the evening is golden, and the night lasts until the first light', () => {
  expect(PRESETS.map((p) => p.name)).toEqual(['Dawn', 'Daylight', 'Golden evening', 'Painterly Twilight', 'Moonlit night']);
  const [r, , b] = at(18.5).stand;
  expect(r / b).toBeGreaterThan(1.5);
  for (const h of [23, 0, 1.5, 3, 4]) expect(sample(h).style.stand).toEqual(sample(23).style.stand);
  expect(sample(5.2).style.dark).toBeLessThan(1);
});

test('lamps and windows come on as it gets dark, unless the level says otherwise', () => {
  const power = (h: number, more = {}) => glowPower({ ...DEFAULT_LIGHT, ...more }, phaseAt(h));
  expect([13, 18.5, 20.5, 23].map((h) => power(h))).toEqual([0, 0.2, 0.5, 1].map((n) => expect.closeTo(n)));
  expect(power(23, { lamps: 'off' })).toBe(0);
  expect(power(13, { lamps: 'always' })).toBeGreaterThan(0.7);
  expect(power(13, { brightness: -100 })).toBeGreaterThan(0.5);
});

test('houses and lamps shine where their picture shows it, and other things do not', () => {
  const hut = asset('ranger-hut', 'building'), cone = asset('traffic-cone', 'prop');
  expect([shines(hut), shines(cone), shines(asset('camp-lantern', 'prop')), shines(asset('golden-larch', 'tree'))]).toEqual([true, false, true, false]);
  findGlows(hut, window(4), 40);
  expect(glowsOf(hut)).toHaveLength(1);
  expect(glowsOf(hut)[0]).toMatchObject({ at: [22, 12], steady: true, always: false });
  expect(lampsOn(hut, { x: 100, y: 100, z: 0 })).toHaveLength(1);
  findGlows(hut, window(2), 40); // too small to be a window
  expect(glowsOf(hut)).toEqual([]);
  const own = asset('ranger-hut', 'building', { lights: [{ at: [5, 5], colour: 'blue' }] });
  findGlows(own, window(4), 40);
  expect(glowsOf(own)).toMatchObject([{ colour: 'blue' }]);
});

test('the squad is darker at night, but never lost, and warm beside a lamp', () => {
  const rgb = (n: number) => [n >> 16, (n >> 8) & 255, n & 255], here = { x: 0, y: 0, z: 0 }, light = { ...DEFAULT_LIGHT, time: 23 };
  expect(tintOn(at(20.5), [], here)).toBe(0xffffff);
  const [r, , b] = rgb(tintOn(at(23), [], here));
  expect(b).toBeGreaterThan(r);
  expect(r).toBeGreaterThan(80);
  const [r2, , b2] = rgb(tintOn(at(23), poolsOf([{ ...here, kind: 'lantern', look: { steady: true } }], light, phaseAt(23), 0), here));
  expect(r2).toBeGreaterThan(b2);
});
