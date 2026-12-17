import { expect, test } from 'vitest';
import { BLADE, Cooldown, Guard } from './blade';

const hold = (g: Guard, s: number, held: boolean) => { for (let t = 0; t < s - 1e-9; t += 1 / 60) g.tick(1 / 60, held); };

test('a fresh raise deflects for the window, then only blocks', () => {
  const g = new Guard();
  hold(g, 1 / 60, true);
  expect(g.deflecting).toBe(true);
  hold(g, BLADE.deflect + 0.05, true);
  expect(g.deflecting).toBe(false);
  expect(g.meetT).toBeGreaterThan(BLADE.deflect);
});

test('mashing the guard can’t keep a deflect window open', () => {
  const g = new Guard();
  hold(g, 0.1, true);
  hold(g, 0.1, false); // down for less than rearm
  hold(g, 1 / 60, true);
  expect(g.deflecting).toBe(false);
  expect(g.meetT).toBe(Infinity); // still blocks
  hold(g, 1 / 60, false);
  hold(g, BLADE.rearm + 0.05, false);
  hold(g, 1 / 60, true);
  expect(g.deflecting).toBe(true);
});

test('dropping it counts as lowering it', () => {
  const g = new Guard();
  hold(g, 0.5, true);
  g.drop();
  expect(g.up).toBeUndefined();
  hold(g, 1 / 60, true);
  expect(g.deflecting).toBe(false);
});

test('cooldowns count down', () => {
  const c = new Cooldown();
  expect(c.ready).toBe(true);
  c.start(1);
  c.tick(0.6);
  expect(c.ready).toBe(false);
  c.tick(0.6);
  expect(c.ready).toBe(true);
});
