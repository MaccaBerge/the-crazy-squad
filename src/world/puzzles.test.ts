import { expect, test } from 'vitest';
import { type Door, isDoorLook, isPuzzleVerb, type Puzzle, puzzleAt, solve, tryWork, Work, WORK } from './puzzles';

const terminal = (): Puzzle => ({ id: 1, verb: 'hack', x: 100, y: 100, opens: [2], done: false });
const gate = (): Door => ({ id: 2, look: 'gate', x: 120, y: 80, w: 16, h: 48, open: false });

test('only the member with the puzzle verb can work it', () => {
  expect(tryWork(terminal(), 'hack')).toBe('work');
  expect(tryWork(terminal(), 'repair')).toBe('wrong');
  expect(tryWork(terminal(), undefined)).toBe('wrong');
  expect(tryWork({ ...terminal(), done: true }, 'hack')).toBe('done');
});

test('finds the nearest unsolved puzzle in reach', () => {
  const a = terminal(), b = { ...terminal(), id: 3, x: 110 }, c = { ...terminal(), id: 4, x: 104, done: true };
  expect(puzzleAt([a, b, c], { x: 108, y: 100 })).toBe(b);
  expect(puzzleAt([a, b, c], { x: 200, y: 100 })).toBeUndefined();
});

test('solving opens the linked door', () => {
  const p = terminal(), d = gate();
  expect(solve(p, [d])).toEqual([d]);
  expect(p.done && d.open).toBe(true);
  expect(solve(p, [d])).toEqual([]); // already open
  expect(solve({ ...terminal(), opens: [] }, [gate()])).toEqual([]);
});

test('work takes the verb’s time', () => {
  const w = new Work(terminal());
  let done = false, t = 0;
  while (!done) (done = w.tick(1 / 60)), (t += 1 / 60);
  expect(t).toBeCloseTo(WORK.hack, 1);
  expect(w.fraction).toBe(1);
});

test('map property checks', () => {
  expect(isPuzzleVerb('freeze')).toBe(true);
  expect(isPuzzleVerb('dance')).toBe(false);
  expect(isDoorLook('water')).toBe(true);
  expect(isDoorLook('wall')).toBe(false);
});
