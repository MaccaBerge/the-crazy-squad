import { expect, test } from 'vitest';
import { newPainterly, type Thing } from '../world/levelFile';
import { namesOf, readShown, signAt, specials, writeShown } from './special';

const level = (...things: Thing[]) => { const l = newPainterly('special', 32); l.things = things; return l; };
const all = (...things: Thing[]) => { const l = level(...things); return specials(l, things, things.filter((t) => t.kind === 'lantern')); };

test('finds what is special, and nothing else', () => {
  const found = all({ kind: 'bruiser', x: 3, y: 3 }, { kind: 'treat', x: 4, y: 3 }, { kind: 'air-mist', x: 5, y: 3 }, { kind: 'sound-river', x: 6, y: 3 }, { kind: 'lantern', x: 7, y: 3 }, { kind: 'cabin', x: 12, y: 12 }, { kind: 'stairs' as Thing['kind'], x: 1, y: 1 });
  expect(found.map((s) => s.sort)).toEqual(['enemies', 'finds', 'air', 'sounds', 'lamps']);
});

test('a wide gate and a long hidden path are one each', () => {
  const gates = [3, 4, 5].map((x): Thing => ({ kind: 'gate', x, y: 8, id: x })), path = [3, 4].map((x): Thing => ({ kind: 'hidden', x, y: 12 }));
  expect(all(...gates, ...path).map((s) => s.t)).toEqual([gates[0], path[0]]);
});

test('two of a kind have numbers in the list', () => {
  const things: Thing[] = [{ kind: 'k9-cop', x: 1, y: 1 }, { kind: 'bruiser', x: 3, y: 3 }, { kind: 'k9-cop', x: 5, y: 5 }];
  expect(namesOf(all(...things), things, 'painterly')).toEqual(['K9 cop 1', 'Bruiser', 'K9 cop 2']);
});

test('a sign is hit where it is drawn, unless its kind is hidden', () => {
  const dog: Thing = { kind: 'bruiser', x: 3, y: 3 }, on = all(dog), cam = { scale: 4, dpr: 2 }, origin = { x: 100, y: 50 }, at = { x: (100 + on[0].x * 4) / 2, y: (50 + on[0].y * 4) / 2 - 32 };
  expect(signAt(at, on, () => true, origin, cam)).toBe(dog);
  expect(signAt(at, on, () => false, origin, cam)).toBeUndefined();
  expect(signAt({ x: at.x + 20, y: at.y }, on, () => true, origin, cam)).toBeUndefined();
});

test('what is switched off is remembered, and nonsense is not', () => {
  let kept = '';
  writeShown({ setItem: (_, v) => { kept = v; } }, { on: true, off: new Set(['lamps']) });
  expect(readShown({ getItem: () => kept })).toEqual({ on: true, off: new Set(['lamps']) });
  expect(readShown({ getItem: () => '{"on":1,"off":["cars"]}' })).toEqual({ on: false, off: new Set() });
  expect(readShown({ getItem: () => 'no' })).toEqual({ on: false, off: new Set() });
});
