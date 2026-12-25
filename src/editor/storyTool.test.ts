import { beforeEach, expect, test } from 'vitest';
import { newLevel, type Level, type Thing } from '../world/levelFile';
import { LevelDoc } from './document';
import { blocked, brush, copyNear, paint, place, remove } from './edit';
import { answer, storyAct, wrongAim } from './storyTool';

let l: Level, scene: Thing;
beforeEach(() => { l = newLevel('x', 16); scene = place(l, 'scene', 2, 2) as Thing; });
const steps = () => scene.scene!.steps;

test('steps are added, written in, moved and taken out', () => {
  storyAct(l, scene, 'add', 'say');
  storyAct(l, scene, 'words:0', 'Hello');
  storyAct(l, scene, 'who:0', 'jonas');
  storyAct(l, scene, 'add', 'wait');
  storyAct(l, scene, 'secs:1', '4');
  storyAct(l, scene, 'up', '1');
  expect(steps()).toEqual([{ do: 'wait', s: 4 }, { do: 'say', who: 'jonas', text: 'Hello' }]);
  storyAct(l, scene, 'down', '1'); // already last
  storyAct(l, scene, 'drop', '0');
  expect(steps()).toEqual([{ do: 'say', who: 'jonas', text: 'Hello' }]);
});

test('a step that is dragged lands beside the one it was let go on', () => {
  const order = (from: number, by: number, after: 0 | 1) => {
    scene.scene!.steps = [1, 2, 3, 4].map((s) => ({ do: 'wait', s }));
    storyAct(l, scene, `sort:${from}`, `${by} ${after}`);
    return steps().map((s) => (s.do === 'wait' ? s.s : 0)).join('');
  };
  expect([order(0, 2, 1), order(0, 2, 0), order(3, 0, 0), order(3, 1, 1), order(1, 0, 1), order(1, 2, 0)]).toEqual(['2314', '2134', '4123', '1243', '1234', '1234']);
});

test('several steps are moved, copied and removed together, in the order they had', () => {
  const after = (what: string, v = '') => {
    scene.scene!.steps = [1, 2, 3, 4, 5].map((s) => ({ do: 'wait', s }));
    storyAct(l, scene, what, v);
    return steps().map((s) => (s.do === 'wait' ? s.s : 0)).join('');
  };
  expect([after('sort:0,2', '4 1'), after('sort:0,2', '3 0'), after('sort:3,4', '0 0'), after('sort:0,1', '1 1')]).toEqual(['24513', '21345', '45123', '12345']);
  expect([after('drop:0,2,4'), after('twice:0,2')]).toEqual(['24', '1231345']);
  scene.scene!.steps = Array.from({ length: 39 }, () => ({ do: 'wait', s: 1 }));
  storyAct(l, scene, 'twice:0,1,2', '');
  expect(steps()).toHaveLength(40);
});

test('a camera step asks where to look, and follows what is clicked', () => {
  const dog = place(l, 'bruiser', 9, 9) as Thing, aim = storyAct(l, scene, 'add', 'look')!;
  expect(aim).toEqual({ what: 'look', step: 0 });
  expect(answer(l, scene, aim, { x: 5, y: 5 })).toBe(true);
  expect(steps()[0]).toEqual({ do: 'look', x: 5, y: 5 });
  answer(l, scene, aim, { x: 9, y: 9 }, dog);
  expect(steps()[0]).toEqual({ do: 'look', x: 9, y: 9, on: dog.id });
  storyAct(l, scene, 'squad', '0');
  expect(steps()[0]).toEqual({ do: 'look' });
});

test('one gate is chosen by itself; with two, the editor asks', () => {
  const a = place(l, 'gate', 5, 5) as Thing;
  place(l, 'gate', 5, 6); // the same gate, two tiles wide
  expect(storyAct(l, scene, 'add', 'open')).toBeUndefined();
  expect(steps()[0]).toEqual({ do: 'open', gate: a.id });
  place(l, 'gate', 9, 9);
  expect(storyAct(l, scene, 'add', 'open')).toEqual({ what: 'gate', step: 1 });
  expect(wrongAim({ what: 'gate', step: 1 }, scene)).toBe('Not a gate');
});

test('clicking a gate links it to the puzzle, clicking any part of it again lets go', () => {
  const p = place(l, 'hack', 3, 6) as Thing, a = place(l, 'gate', 5, 5) as Thing, b = place(l, 'gate', 5, 6) as Thing;
  expect(answer(l, p, { what: 'opens' }, a, a)).toBe(false); // more can follow
  expect(p.opens).toEqual([a.id]);
  answer(l, p, { what: 'opens' }, b, b);
  expect(p.opens).toEqual([]);
});

test('ice paths go on water and leave with it', () => {
  expect(blocked(l, 'crossing', 5, 5)).toContain('go on water');
  paint(l, brush(l.grid, { x: 5, y: 5 }, 3), 'water', 'auto');
  const ice = place(l, 'crossing', 5, 5) as Thing;
  expect(blocked(l, 'bridge', 5, 5)).toContain('already here');
  paint(l, [{ x: 5, y: 5 }], 'water', 'auto');
  expect(l.things).toContain(ice);
  paint(l, [{ x: 5, y: 5 }], 'grass', 'auto');
  expect(l.things).not.toContain(ice);
});

test('a gate beside a turned gate turns too, and a copy gets an id of its own', () => {
  const a = place(l, 'gate', 5, 5) as Thing;
  a.flip = true;
  expect((place(l, 'gate', 5, 6) as Thing).flip).toBe(true);
  expect(copyNear(l, a)!.id).not.toBe(a.id);
});

test('undo brings a removed gate back with its links', () => {
  const p = place(l, 'hack', 3, 6) as Thing, a = place(l, 'gate', 5, 5) as Thing, doc = new LevelDoc(l);
  p.opens = [a.id!];
  doc.edit((k) => remove(k, a));
  expect(p.opens).toEqual([]);
  doc.undo();
  expect(doc.level.things.find((t) => t.kind === 'hack')!.opens).toEqual([a.id]);
});
