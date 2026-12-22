import { expect, test } from 'vitest';
import { clockText, DEFAULT_LIGHT, flicker, lampAt, lampPower, LIGHTS, lit, mistAt, phaseAt, readLight, TIMES, WARM, writeLight, type Lamp } from './lighting';
import { skyAt } from './valleyClock';

const lamp: Lamp = { kind: 'lantern', x: 100, y: 100, z: 0 };

test('each named time shows its own sky at its fullest', () => {
  expect(TIMES.map((t) => phaseAt(t.hour))).toEqual([0, 1, 2, 3]);
  expect(phaseAt(DEFAULT_LIGHT.time)).toBe(2); // where the clock has always started
});

test('the hours run on without a jump, also past midnight', () => {
  for (let h = 0; h < 24; h += 0.25) {
    const step = (phaseAt(h + 0.25) - phaseAt(h) + 4) % 4;
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(0.06);
  }
  expect(phaseAt(-1)).toBe(phaseAt(23));
});

test('times read as a clock', () => {
  expect([0, 5.5, 19, 23.999, 24].map(clockText)).toEqual(['00:00', '05:30', '19:00', '00:00', '00:00']);
});

test('odd light in a file falls back, the usual light is left out', () => {
  expect(readLight(undefined)).toEqual(DEFAULT_LIGHT);
  expect(readLight({ time: NaN, moves: 'yes', mist: 'purple' })).toEqual(DEFAULT_LIGHT);
  expect(readLight({ time: 25 }).time).toBe(1);
  expect(writeLight(readLight({}))).toBeUndefined();
  expect(writeLight({ ...DEFAULT_LIGHT, mist: 'none' })?.mist).toBe('none');
});

test('lamps shine at night and are lost in the midday sun', () => {
  const [dawn, noon, evening, night] = [0, 1, 2, 3].map((p) => lampPower(skyAt(p)));
  expect(night).toBe(1);
  expect(noon).toBeLessThan(0.05);
  for (const p of [dawn, evening]) { expect(p).toBeGreaterThan(noon); expect(p).toBeLessThan(0.5); }
});

test('lamplight fades with distance, twice as fast up the screen as along it', () => {
  const on = (dx: number, dy: number) => lampAt(lamp, 100 + dx, 100 + dy, 0);
  expect(on(0, 0)).toBeGreaterThan(0.9);
  expect(on(40, 0)).toBeCloseTo(on(0, 20));
  expect(on(20, 0)).toBeGreaterThan(on(40, 0));
  expect(on(LIGHTS.lantern.reach, 0)).toBe(0);
});

test('a terrace above the flame gets less light than the ground beside it', () => {
  // The same spot on the ground plan, drawn 32 px higher.
  expect(lampAt(lamp, 120, 100 - 32, 32)).toBeLessThan(lampAt(lamp, 120, 100, 0) * 0.5);
});

test('the top of a tree is darker than its foot', () => {
  expect(lampAt(lamp, 110, 100 - 60, 0, 60)).toBeLessThan(lampAt(lamp, 110, 100, 0, 0));
});

test('lamplight takes over from the sky', () => {
  expect(lit(0x487aca, 0)).toBe(0x487aca);
  expect(lit(0x487aca, 1)).toBe(WARM);
});

test('mist follows the hour unless the level says otherwise', () => {
  expect([mistAt('natural', 0.25), mistAt('none', 1), mistAt('thick', 0)]).toEqual([0.25, 0, 1.8]);
});

test('a flame flickers but never goes out', () => {
  for (let t = 0; t < 20; t += 0.1) expect(Math.abs(flicker(t, 3) - 1)).toBeLessThan(0.12);
});
