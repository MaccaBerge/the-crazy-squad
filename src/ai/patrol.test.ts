import { expect, test } from 'vitest';
import type { Vec } from '../movement';
import { Patrol } from './patrol';

/** Walks where the patrol says for `s` seconds at 30 px/s, and returns the stops it stood at, in order. */
function stroll(p: Patrol, at: Vec, s: number, stuck = false) {
  const stood: string[] = [];
  let walked = false;
  for (let i = 0; i < s * 60; i++) {
    const to = p.step(at, 1 / 60);
    if (!to) { if (walked) stood.push(`${Math.round(at.x / 100)}`); walked = false; continue; }
    walked = true;
    if (stuck) continue;
    const d = Math.hypot(to.x - at.x, to.y - at.y), k = Math.min(1, 0.5 / d);
    (at.x += (to.x - at.x) * k), (at.y += (to.y - at.y) * k);
  }
  return stood.join('');
}
const line = [0, 100, 200].map((x) => ({ x, y: 0 }));

test('it walks to the last stop and back the same way', () => {
  expect(stroll(new Patrol(line), { x: 0, y: 0 }, 24)).toMatch(/^12101/);
});

test('on a round it goes from the last stop to the first', () => {
  expect(stroll(new Patrol(line, true), { x: 0, y: 0 }, 24)).toMatch(/^1201/);
});

test('a dog with one spot stands, also when it is pushed, and walks back after a chase', () => {
  const p = new Patrol([line[0]]), at = { x: 30, y: 0 };
  expect(p.step(at, 1)).toBeUndefined();
  p.resume(at);
  stroll(p, at, 3);
  expect(at.x).toBeLessThan(9);
  expect(p.step({ x: 30, y: 0 }, 1)).toBeUndefined(); // home: it stands again
});

test('after a chase it goes on from the nearest stop', () => {
  const p = new Patrol(line);
  p.resume({ x: 190, y: 0 });
  expect(p.step({ x: 160, y: 0 }, 1 / 60)).toEqual(line[2]);
});

test('a stop it cannot get to is given up, so it never stands pushing', () => {
  const p = new Patrol(line), at = { x: 50, y: 0 };
  p.resume(at);
  const first = p.step(at, 1 / 60);
  stroll(p, at, 3.6, true);
  expect(p.step(at, 1 / 60)).not.toEqual(first);
});
