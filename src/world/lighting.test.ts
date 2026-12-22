import { expect, test } from 'vitest';
import { blendLamps, clockText, DEFAULT_LAMP, DEFAULT_LIGHT, flicker, glowShares, LAMP_COLOURS, lampAt, lampNumbers, lampPower, LIGHTS, lit, mistAt, moodSky, phaseAt, readLamp, readLight, READY_MOODS, moodLight, readyMood, TIMES, WARM, windowPower, writeLamp, writeLight, type Lamp } from './lighting';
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

test('lamps close together share one glow, a lamp alone keeps its own', () => {
  const shares = (...x: number[]) => glowShares(x.map((n) => ({ x: n, y: 0 })), () => 40, false);
  expect(shares(0, 100)).toEqual([1, 1]);
  const crowd = shares(0, 0, 0, 0);
  expect(crowd.reduce((a, b) => a + b)).toBeCloseTo(1);
  const [near] = shares(0, 20);
  expect(near).toBeGreaterThan(0.5);
  expect(near).toBeLessThan(1);
});

test('lamplight takes over from the sky', () => {
  expect(lit(0x487aca, 0)).toBe(0x487aca);
  expect(lit(0x487aca, 1)).toBe(WARM);
});

test('mist follows the hour unless the level says otherwise', () => {
  expect(mistAt('natural', 1).alpha).toBeGreaterThan(mistAt('natural', 0.25).alpha);
  expect([mistAt('none', 1).alpha, mistAt('natural', 0).alpha]).toEqual([0, 0]);
  expect(mistAt('thick', 0).alpha).toBeGreaterThan(2 * mistAt('natural', 1).alpha);
});

test('a flame flickers but never goes out', () => {
  for (let t = 0; t < 20; t += 0.1) expect(Math.abs(flicker(t, 3) - 1)).toBeLessThan(0.12);
});

const red = (c: number) => c >> 16, blue = (c: number) => c & 255;

test('the usual mood leaves every sky as it was', () => {
  for (let p = 0; p < 4; p += 0.25) expect(moodSky(DEFAULT_LIGHT, p)).toEqual(skyAt(p));
});

test('each mood setting does what its name says', () => {
  const plain = skyAt(2), mood = (change: object) => moodSky({ ...DEFAULT_LIGHT, ...change }, 2);
  const tone = (c: number) => red(c) / blue(c);
  expect(tone(mood({ warmth: 80 }).tint)).toBeGreaterThan(tone(plain.tint));
  expect(tone(mood({ warmth: -80 }).tint)).toBeLessThan(tone(plain.tint));
  expect(red(mood({ brightness: -50 }).tint)).toBeLessThan(red(plain.tint) * 0.7);
  expect(blue(mood({ brightness: 50 }).tint)).toBeGreaterThan(blue(plain.tint));
  expect(mood({ haze: 0 }).veil).toBe(0);
  expect(mood({ shadows: 50 }).shade).toBe(plain.shade / 2);
});

test('numbers outside the sliders are pulled back in', () => {
  expect(readLight({ day: 0, warmth: 900, haze: -5, motes: 'many', lamps: 'maybe' })).toEqual({ ...DEFAULT_LIGHT, day: 1, warmth: 100, haze: 0 });
});

test('lamps can burn all day or never, and come up when a level is darkened', () => {
  const noon = skyAt(1), night = skyAt(3), at = (s: typeof noon, change: object) => lampPower(s, { ...DEFAULT_LIGHT, ...change });
  expect(at(noon, { lamps: 'always' })).toBeGreaterThan(0.7);
  expect([at(night, { lamps: 'off' }), windowPower(night, { lamps: 'off' })]).toEqual([0, 0]);
  expect(at(noon, { brightness: -100 })).toBeGreaterThan(0.5);
  expect(at(night, {})).toBe(lampPower(night));
});

test('a lamp keeps only what is not as usual, and odd settings fall back', () => {
  expect(writeLamp(DEFAULT_LAMP)).toBeUndefined();
  expect(writeLamp({ colour: 'blue', reach: 100, bright: 9999 })).toEqual({ colour: 'blue', bright: 200 });
  expect(readLamp({ colour: 'toString', reach: null, steady: 1 })).toEqual(DEFAULT_LAMP);
});

test('reach stretches the pool, and the usual lamp is unchanged', () => {
  const wide = { ...lamp, look: { reach: 200 } };
  expect(lampAt(wide, 200, 100, 0)).toBeCloseTo(lampAt(lamp, 150, 100, 0));
  expect(lampNumbers(lamp)).toMatchObject({ ...LIGHTS.lantern, bright: 1, on: WARM });
});

test('where two lamps meet their colours mix by strength', () => {
  const { red: r, blue: b } = LAMP_COLOURS;
  expect(blendLamps([{ on: WARM, light: 0.3 }, { on: WARM, light: 0.1 }])).toBe(WARM);
  expect(blendLamps([{ on: r.on, light: 1 }, { on: b.on, light: 0 }])).toBe(r.on);
  expect(red(blendLamps([{ on: r.on, light: 0.5 }, { on: b.on, light: 0.5 }]))).toBe(Math.round((red(r.on) + red(b.on)) / 2));
});

test('a ready mood is known again until something about it is changed', () => {
  for (const m of READY_MOODS) for (const painted of [true, false]) expect(readyMood(readLight(writeLight(moodLight(m, painted))), painted)).toBe(m);
  expect(readyMood({ ...moodLight('twilight', true), haze: 61 }, true)).toBeUndefined();
});

test('the Twilight Clearing has the twilight mood', async () => {
  const { default: file } = await import('../../public/assets/levels/twilight-clearing.json?raw');
  expect(readyMood(readLight(JSON.parse(file).light), true)).toBe('twilight');
});
