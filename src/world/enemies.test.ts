import { expect, test } from 'vitest';
import { BREEDS, withSight } from '../dogs/breeds';
import type { DogKind } from '../dogs/kinds';
import { Arrivals, asType, groupRuns, sensesOf, typeOf, room, waitsForItself, type Group } from './enemies';
import { newLevel, placeId, readLevel, toIsoLevel, writeLevel, type Level, type Thing } from './levelFile';
import { problems } from './way';
import { dress, tidyStory, type Scene } from './story';

/** 12 by 12, cut in two by a cliff at x = 6 with a shut gate in its one gap. The exit is behind it. */
function split(): Level {
  const l = newLevel('x', 12);
  l.things = [{ kind: 'start', x: 2, y: 6 }, { kind: 'exit', x: 10, y: 6 }];
  for (let y = 0; y < 12; y++) if (y !== 6) l.grid.tiles[y * 12 + 6].h = 3;
  return l;
}
const add = (l: Level, t: Thing) => { l.things.push(dress(l.things, t)); return t; };
const group = (g: Partial<Group> = {}): Group => ({ who: { bruiser: 1, 'k9-cop': 2 }, start: 'walk', size: 3, from: { x: 1, y: 1 }, ...g });
const scene = (s: Partial<Scene>): Scene => ({ start: 'walk', size: 1, steps: [{ do: 'shake' }], ...s });
const again = (l: Level) => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));
const STUCK = ["The squad can't walk from the start to the exit."];

test('enemies come back from the file as they were, in format 5, and a plain dog changes no format', () => {
  const l = split(), dog = add(l, { kind: 'bruiser', x: 3, y: 3 });
  expect(writeLevel(l).format).toBe(1);
  dog.dog = { sees: 4, walk: [[4, 3], [4, 8]], round: true };
  const g = add(l, { kind: 'group', x: 4, y: 6, group: group() });
  add(l, { kind: 'group', x: 4, y: 9, group: group({ start: 'after', after: g.id }) });
  expect(writeLevel(l).format).toBe(5);
  expect(again(l)).toEqual(l);
});

test('a dog that looks one way keeps all that is set, needs format 28, and nonsense is put right', () => {
  const l = split(), dog = add(l, { kind: 'bruiser', x: 3, y: 3, dog: asType({ look: 90, walk: [[4, 3]] }, 'sleeping') });
  expect([writeLevel(l).format, typeOf(dog.dog)]).toEqual([28, 'sleeping']);
  expect(again(l)).toEqual(l);
  dog.dog = { cone: 9000, look: -90, ears: 0.2, wary: 'yes', sees: 9 } as never;
  expect(again(l).things.at(-1)!.dog).toEqual({ cone: 360, look: 270, wary: true });
  dog.dog = { look: 90, wary: true, ears: 5 }; // without a view it is a dog from before
  expect(again(l).things.at(-1)!.dog).toBeUndefined();
  expect(sensesOf({ sees: 4 })).toBeUndefined();
  expect(sensesOf({ cone: 90, ears: 2 })).toMatchObject({ look: 0, half: Math.PI / 4, ears: 32 });
});

test('small faults in a file are put right', () => {
  const l = split();
  add(l, { kind: 'bruiser', x: 3, y: 3, dog: { sees: 900, walk: [[99, 1], [4, 4], 'x' as never], round: true } });
  add(l, { kind: 'group', x: 4, y: 6, group: { who: { bruiser: 99, 'k9-cop': 99, 'long-shot': 3, cat: 4 }, start: 'later', size: 77, from: { x: 1, y: 80 } } as never });
  const [dog, g] = again(l).things.slice(-2);
  expect(dog.dog).toEqual({ walk: [[4, 4]] });
  expect(g.group).toEqual({ who: { 'k9-cop': 6, 'long-shot': 3, bruiser: 3 }, start: 'walk', size: 3 });
});

test('the game gets a dog with its settings, and a group that knows who, where and when', () => {
  const l = split();
  add(l, { kind: 'long-shot', x: 3, y: 3, dog: { sees: 14 } });
  const g = add(l, { kind: 'group', x: 4, y: 6, group: group() });
  add(l, { kind: 'group', x: 1, y: 9, group: group({ from: undefined }) }); // unfinished: never comes
  const { dogs, run } = toIsoLevel(l);
  expect(dogs).toEqual([{ kind: 'long-shot', tx: 3, ty: 3, sees: 14 }]);
  expect(run!.groups).toEqual([{ id: placeId(g), who: ['k9-cop', 'k9-cop', 'bruiser'], from: { x: 1, y: 1 }, last: false, area: { x: 48, y: 80, w: 48, h: 48 } }]);
});

test('its own sight keeps the lead a dog has before it loses you', () => {
  const b = withSight(BREEDS.bruiser, 70).brain, usual = BREEDS.bruiser.brain;
  expect([b.sight, b.lose]).toEqual([70, 70 * usual.lose / usual.sight]);
  expect(b.reach).toBe(usual.reach);
});

type Dog = { out: boolean; kind: DogKind };
const arrive = (a: Arrivals<Dog>, s: number, dogs: Dog[]) => { const done: number[] = []; for (let i = 0; i < s * 60; i++) done.push(...a.step(1 / 60, (_, kind) => { const d = { out: false, kind }; dogs.push(d); return d; })); return done; };

test('a group comes in one after another when the squad walks there, once, and the next comes when it is beaten', () => {
  const l = split(), first = add(l, { kind: 'group', x: 4, y: 6, group: group() });
  add(l, { kind: 'group', x: 1, y: 9, group: group({ who: { 'mad-bomber': 1 }, start: 'after', after: first.id }) });
  const a = new Arrivals<Dog>(groupRuns(l.things, placeId)), dogs: Dog[] = [];
  a.reach({ x: 8, y: 8 });
  arrive(a, 1, dogs);
  expect(dogs).toHaveLength(0);
  expect(a.ahead({ x: 4.5 * 16, y: 6.5 * 16 })).toBe(0);
  expect(a.ahead({ x: 4.5 * 16, y: 10 * 16 })).toBeGreaterThan(16);
  a.reach({ x: 4.5 * 16, y: 6.5 * 16 });
  arrive(a, 0.1, dogs);
  expect(dogs).toHaveLength(1);
  expect(a.ahead({ x: 4.5 * 16, y: 10 * 16 })).toBe(Infinity); // sprung, and the next only comes after it
  a.reach({ x: 4.5 * 16, y: 6.5 * 16 });
  arrive(a, 3, dogs);
  expect(dogs.map((d) => d.kind)).toEqual(['k9-cop', 'k9-cop', 'bruiser']);
  dogs[0].out = dogs[1].out = true;
  expect(arrive(a, 1, dogs)).toEqual([]);
  dogs[2].out = true;
  expect(arrive(a, 1, dogs)).toEqual([placeId(first)]);
  expect(dogs[3].kind).toBe('mad-bomber');
  expect(a.waiting).toBe(true);
  dogs[3].out = true;
  arrive(a, 1, dogs);
  a.reach({ x: 4.5 * 16, y: 6.5 * 16 });
  arrive(a, 1, dogs);
  expect([a.waiting, dogs.length]).toEqual([false, 4]);
});

test('after a restart a beaten group stays away, and what comes after it still comes', () => {
  const l = split(), first = add(l, { kind: 'group', x: 4, y: 6, group: group() });
  add(l, { kind: 'group', x: 1, y: 9, group: group({ who: { bruiser: 1 }, start: 'after', after: first.id }) });
  const a = new Arrivals<Dog>(groupRuns(l.things, placeId), [placeId(first)]), dogs: Dog[] = [];
  a.reach({ x: 4.5 * 16, y: 6.5 * 16 });
  a.after(placeId(first));
  arrive(a, 2, dogs);
  expect(dogs.map((d) => d.kind)).toEqual(['bruiser']);
});

test('groups that wait for the last enemy, or for each other, hold nothing up', () => {
  const l = split(), end = add(l, { kind: 'scene', x: 1, y: 3, scene: scene({ start: 'clear' }) });
  const a = add(l, { kind: 'group', x: 1, y: 5, group: group({ start: 'after', after: end.id }) }), b = add(l, { kind: 'group', x: 1, y: 7, group: group({ start: 'after' }) }), c = add(l, { kind: 'group', x: 1, y: 9, group: group({ start: 'after', after: b.id }) });
  b.group!.after = c.id;
  expect(groupRuns(l.things, placeId).map((g) => g.last)).toEqual([true, true, true]);
  expect([a, b, c].map((t) => waitsForItself(l.things, t))).toEqual([false, true, true]);
});

test('a dog comes in on tiles it can walk from, never past a cliff', () => {
  const { grid } = split();
  const cells = room(grid, { x: 5, y: 3 }, 5, () => true);
  expect(new Set(cells.map((c) => `${c.x},${c.y}`)).size).toBe(5);
  expect(cells.every((c) => c.x < 6)).toBe(true);
  expect(room(grid, { x: 5, y: 3 }, 2, () => false)).toEqual([{ x: 5, y: 3 }, { x: 5, y: 3 }]);
});

test('beating a group can open the way on, if the squad can get to it', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 }), g = add(l, { kind: 'group', x: 4, y: 6, group: group() });
  const s = add(l, { kind: 'scene', x: 1, y: 3, scene: scene({ start: 'beaten', group: g.id, steps: [{ do: 'open', gate: gate.id }] }) });
  expect(problems(l)).toEqual([]);
  expect(toIsoLevel(l).run!.story!.scenes[0]).toMatchObject({ start: 'beaten', cause: placeId(g) });
  expect(again(l)).toEqual(l);
  g.x = 9;
  expect(problems(l)).toEqual(STUCK);
  l.things = l.things.filter((t) => t !== g);
  tidyStory(l.things);
  expect(s.scene!.group).toBeUndefined();
});
