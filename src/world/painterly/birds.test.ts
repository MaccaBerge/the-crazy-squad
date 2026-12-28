import { expect, test } from 'vitest';
import { TILE } from '../constants';
import { project } from '../iso';
import { shelve, SQUAD_64 } from './pack';
import { readCard } from '../../library/card';
import { hasArt, paintBirds } from './birdSheet';
import { Birds, topsOf, type Around, type Call } from './birds';

const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const at = (x: number, y: number) => ({ x: x * TILE, y: y * TILE });
/** A wood with a tree on every third tile, seen from its middle, where the squad stands. */
const wood = (more: Partial<Around> = {}): Around => {
  const random = seeded(11), view = { left: -210, right: 210, top: 360, bottom: 600 };
  return { view, night: 0, rough: 0, hush: 0, squad: at(30, 30), running: false, dogs: [], perch: (r, ground) => { const root = at(3 * Math.floor(random() * 20), 3 * Math.floor(random() * 20)), p = project(root.x, root.y); return p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom ? undefined : { ...p, up: ground ? 0 : 60, key: 0, root }; }, ...more };
};
const run = (birds: Birds, a: Around, seconds: number) => { const calls: Call[] = []; for (let t = 0; t < seconds; t += 0.05) calls.push(...birds.step(0.05, a)); return calls; };
const heard = (calls: Call[]) => new Set(calls.map((c) => c.what));

test('birds sit in the trees when a level opens, never too many, and sing one at a time', () => {
  const birds = new Birds(seeded()), a = wood();
  run(birds, a, 1);
  expect(birds.count).toBeGreaterThan(3);
  const calls = run(birds, a, 120), songs = calls.filter((c) => c.what !== 'wings');
  expect(birds.count).toBeLessThanOrEqual(9);
  expect(songs.length).toBeGreaterThan(8);
  expect(songs.length).toBeLessThan(45);
  expect(heard(calls)).not.toContain('alarm');
  expect(heard(calls)).not.toContain('owl');
});

test('owls come at night, one at a time, and the others sleep', () => {
  const birds = new Birds(seeded());
  expect(heard(run(birds, wood({ night: 1 }), 200))).toEqual(new Set(['owl']));
  expect(birds.count).toBe(1);
});

test('as danger comes near they cry out, fly off and stay away, and come back when it is over', () => {
  const birds = new Birds(seeded());
  run(birds, wood(), 10);
  const calls = heard(run(birds, wood({ hush: 1 }), 6));
  expect(calls.has('alarm') || calls.has('crow')).toBe(true);
  expect(calls).toContain('wings');
  expect(birds.count).toBe(0);
  expect(run(birds, wood({ hush: 1 }), 30)).toEqual([]);
  run(birds, wood(), 40);
  expect(birds.count).toBeGreaterThan(3);
});

test('a dog drives off those near it, away from itself', () => {
  const birds = new Birds(seeded()), a = wood();
  run(birds, a, 30);
  const sat = birds.drawn(a.view).find((b) => b.pose < 4 && b.x > -100 && b.x < 100)!, tree = [0, 60].map((up) => ({ x: sat.y + up + sat.x / 2, y: sat.y + up - sat.x / 2 }));
  for (const side of [1, -1]) { // from the right, and then those that are left from the left
    const dogs = tree.map((p) => ({ x: p.x + side * TILE, y: p.y - side * TILE })), sits = birds.drawn(a.view).some((b) => b.x === sat.x && b.y === sat.y);
    run(birds, { ...a, dogs }, 0.5);
    const off = birds.drawn(a.view).filter((b) => b.pose >= 4 && Math.hypot(b.x - sat.x, b.y - sat.y) < 60);
    if (sits) expect(off.length).toBeGreaterThan(0), expect(off.some((b) => b.flip === side > 0 && (b.x - sat.x) * side <= 0)).toBe(true);
  }
});

test('the squad only makes one move out of the way, and rain and storm keep them home', () => {
  const birds = new Birds(seeded()), a = wood();
  run(birds, a, 20);
  const n = birds.count, sat = birds.drawn(a.view).find((b) => b.pose < 4)!, tree = { ...sat }, under = [0, 60].map((up) => ({ x: (2 * (tree.y + up) + tree.x) / 2, y: (2 * (tree.y + up) - tree.x) / 2 }));
  for (const squad of under) { const calls = run(birds, { ...a, squad }, 1); expect(heard(calls)).not.toContain('alarm'); }
  expect(birds.count).toBeGreaterThanOrEqual(n - 1);
  expect(birds.drawn(a.view).some((b) => b.x === sat.x && b.y === sat.y && b.pose < 4)).toBe(false);
  const wet = new Birds(seeded());
  run(wet, wood({ rough: 1 }), 30);
  expect(wet.count).toBe(0);
});

test('they sit on top of a picture, not on its edges or low down', () => {
  const tops = topsOf({ w: 20, h: 40, anchor: [10, 39], bounds: [0, 0, 20, 40] }, (x, y) => y >= (x < 10 ? 5 : 35)); // tall on the left, low on the right
  expect(tops.length).toBeGreaterThan(4);
  for (const p of tops) expect([p.x < 0, p.y]).toEqual([true, -34]);
});

test('shapes stand in for a bird until its eight poses are in the art library, in Squad 64 colours', () => {
  const used = new Set<string>(), drawn: unknown[][] = [], ctx = { set fillStyle(c: string) { used.add(c); }, fillRect() {}, drawImage: (...a: unknown[]) => drawn.push(a) } as never;
  paintBirds(ctx, () => undefined);
  for (const c of used) expect(SQUAD_64).toContain(c);
  shelve(readCard({ format: 1, id: 'bird-crow', name: 'Crow', group: 'prop', frame: [32, 32], frames: 8, speed: 6, foot: [15, 23], blocks: [0, 0] }).card!);
  expect([hasArt('crow'), hasArt('robin')]).toEqual([true, false]);
  paintBirds(ctx, (k) => k as never);
  expect(drawn.map((d) => d[0])).toEqual(Array(8).fill('crow'));
});
