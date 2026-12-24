import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { seeded } from '../nature/grass';
import { ofWind, windFrame } from '../nature/wind';
import { DEFAULT_SKY, windOf, type LevelWeather } from './levelWeather';
import { rainfall, streaks } from './rain';
import { snowfall } from './snowfall';
import { RUSH, skyOf, TURN, TurningSky, TurningWind } from './turning';

beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(seeded(7)); });
afterEach(() => { vi.restoreAllMocks(); });

const WET: LevelWeather = { ...DEFAULT_SKY, rain: 'heavy', wind: 'storm' }, DRY: LevelWeather = { ...DEFAULT_SKY, rain: 'clear', wind: 'still', blows: 'left' };
const STEP = 1 / 60;

test('a level opens with its weather settled, and settles at once when nobody saw it change', () => {
  const sky = new TurningSky(WET);
  expect(sky.now).toEqual(skyOf(WET));
  expect(sky.step(DRY, Infinity)).toEqual(skyOf(DRY));
});

test('rain, clouds, wet ground and puddles turn without a jump, also when changed again on the way', () => {
  const sky = new TurningSky(WET);
  let was = sky.now;
  const go = (w: LevelWeather, s: number) => { for (let t = 0; t < s; t += STEP) { const now = sky.step(w, STEP); for (const k of ['rain', 'cloud', 'wet', 'pool'] as const) expect(Math.abs(now[k] - was[k]), k).toBeLessThan(0.02); was = now; } };
  go(DRY, 1);
  expect(was.rain).toBeGreaterThan(0.2);
  expect(was.rain).toBeLessThan(0.9);
  go(WET, 0.7), go({ ...WET, rain: 'drizzle' }, 0.5);
  go(DRY, TURN.puddles + 0.1);
  expect(sky.now).toEqual(skyOf(DRY));
});

test('the wind goes over into the new one without a jump, however fast one clicks', () => {
  const wind = new TurningWind(windOf(WET)), at = (t: number) => windFrame(t, wind.now)(300, 200);
  let t = 20, was = at(t);
  for (const w of [DRY, WET, DRY]) {
    wind.turn(windOf(w));
    for (let i = 0; i < 50; i++) { wind.step(STEP); const now = at((t += STEP)); expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(0.06); was = now; }
  }
  for (let i = 0; i < 160; i++) wind.step(STEP);
  expect(wind.now).toEqual(windOf(DRY));
  expect(ofWind({ ...windOf(DRY), mix: [{ wind: windOf(DRY), share: 0.5 }, { wind: windOf(WET), share: 0.5 }] }, (w) => w.windBase)).toBeCloseTo((windOf(DRY).windBase + windOf(WET).windBase) / 2);
});

test('showers that come by themselves are never held back', () => {
  for (let t = 0; t < 90; t += STEP) expect(Math.abs(rainfall(t + STEP, null) - rainfall(t, null))).toBeLessThan(RUSH * STEP);
});

test('when the rain stops, the last drops still fall to the ground; when it starts, they come from above', () => {
  const view = { x: 0, y: 0, width: 427, height: 240 }, fall = streaks(), px = () => fall(view, 1, 0, STEP).length;
  for (let i = 0; i < 60; i++) px();
  const full = px(), left = Array.from({ length: 60 }, () => fall(view, 0, 0, STEP).length);
  expect(left[0]).toBeGreaterThan(full * 0.8);
  expect(left[20]).toBeLessThan(left[5]);
  expect(left[59]).toBe(0);
  const first = fall(view, 1, 0, STEP);
  expect(first.every((d) => d.w === 1 && d.a < 0.2)).toBe(true); // none has landed, and they are still faint
});

test('snowflakes fade when it stops snowing', () => {
  const fall = snowfall(), view = { x: 0, y: 0, width: 427, height: 240 };
  let seen: number[] = [], a = 0;
  const pen = { fillStyle(_: number, alpha: number) { a = alpha; return pen; }, fillRect() { seen.push(a); return pen; } };
  const step = (amount: number) => { seen = []; fall(pen as never, view as never, amount, 0, STEP, 0, 0); return seen.reduce((n, v) => n + v, 0); };
  const full = step(1);
  expect(step(0)).toBeGreaterThan(full * 0.9);
  for (let i = 0; i < 90; i++) step(0);
  expect(seen).toEqual([]);
  expect(step(1)).toBeLessThan(full * 0.1);
});
