import { beforeEach, expect, test } from 'vitest';
import { newLevel, type Level, type Thing } from '../world/levelFile';
import { LevelDoc } from './document';
import { brush, copyNear, paint, place, setHeights } from './edit';
import { answerEnemy, called, enemyAct, needs, turnDog, wrongSpot } from './enemyTool';
import { storyAct } from './storyTool';

let l: Level, dog: Thing, group: Thing;
beforeEach(() => { l = newLevel('x', 16); dog = place(l, 'k9-cop', 2, 2) as Thing; group = place(l, 'group', 5, 9) as Thing; });
const walk = (x: number, y: number) => answerEnemy(l, dog, { what: 'walk' }, { x, y });

test('stops are clicked one after another, and a click on one takes it away', () => {
  expect([walk(5, 2), walk(5, 5), walk(2, 2)]).toEqual([false, false, false]); // where it stands is no stop
  expect(dog.dog!.walk).toEqual([[5, 2], [5, 5]]);
  walk(5, 2);
  expect(dog.dog!.walk).toEqual([[5, 5]]);
  enemyAct(l, dog, 'sees', '4');
  enemyAct(l, dog, 'stay', '');
  expect(dog.dog).toEqual({ sees: 4 });
});

test('choosing a kind keeps where it looks and walks, and a patrol asks where to walk', () => {
  walk(5, 2), turnDog(dog);
  expect(enemyAct(l, dog, 'type', 'lookout')).toBeUndefined();
  expect(dog.dog).toEqual({ sees: 16, cone: 50, sweeps: true, wary: true, look: 45, walk: [[5, 2]] });
  enemyAct(l, dog, 'stay', '');
  expect(enemyAct(l, dog, 'type', 'patrol')).toEqual({ what: 'walk' });
  for (let i = 0; i < 7; i++) turnDog(dog);
  expect(dog.dog!.look).toBe(0);
});

test('a dog from before stays one until something new is set on it, and barks reach the dogs near it', () => {
  enemyAct(l, dog, 'sees', '4');
  expect(dog.dog).toEqual({ sees: 4 });
  enemyAct(l, dog, 'wary', '');
  expect(dog.dog).toEqual({ sees: 4, cone: 360, wary: true });
  place(l, 'bruiser', 8, 2), place(l, 'bruiser', 15, 15);
  expect(called(l.things, dog)).toBe(1);
});

test('it says why a dog cannot walk somewhere', () => {
  paint(l, brush(l.grid, { x: 10, y: 3 }, 3), 'water', 'auto');
  setHeights(l, [{ x: 5, y: 5 }], () => 2, 'auto');
  place(l, 'spruce', 4, 4);
  const why = (x: number, y: number) => wrongSpot(l, dog, { what: 'walk' }, { x, y });
  expect(why(10, 3)).toContain('stand here');
  expect(why(5, 5)).toContain('walk there');
  expect(why(4, 4)).toContain('in the way');
  expect(why(6, 2)).toBeUndefined();
  walk(6, 2);
  expect(needs(l, dog)).toBeUndefined();
  setHeights(l, [{ x: 6, y: 2 }], () => 1, 'auto');
  expect(needs(l, dog)).toContain('all of its stops');
});

test('a group is counted up and down within its limits, and says what is missing', () => {
  expect(needs(l, group)).toContain('where they come from');
  for (let i = 0; i < 9; i++) enemyAct(l, group, 'more:bruiser', '');
  enemyAct(l, group, 'less:k9-cop', '');
  expect(group.group!.who).toEqual({ 'k9-cop': 2, bruiser: 6 });
  answerEnemy(l, group, { what: 'from' }, { x: 12, y: 12 });
  expect(needs(l, group)).toBeUndefined();
  setHeights(l, [{ x: 12, y: 12 }], () => 3, 'auto');
  expect(needs(l, group)).toContain("can't walk");
  for (const k of ['bruiser', 'k9-cop']) for (let i = 0; i < 9; i++) enemyAct(l, group, `less:${k}`, '');
  expect(needs(l, group)).toContain('Nobody');
});

test('a group can come after a puzzle, a scene or another group, and lets go when that is gone', () => {
  const puzzle = place(l, 'hack', 9, 12) as Thing, doc = new LevelDoc(l);
  const aim = enemyAct(l, group, 'comes', 'after')!;
  expect(aim).toEqual({ what: 'after' });
  expect(needs(l, group)).toContain('comes after');
  expect(wrongSpot(l, group, aim, dog, dog)).toContain('Not a puzzle');
  expect(wrongSpot(l, group, aim, group, group)).toContain('itself');
  expect(answerEnemy(l, group, aim, puzzle, puzzle)).toBe(true);
  expect(group.group!.after).toBe(puzzle.id);
  expect(needs(l, puzzle)).toBeUndefined(); // it does something now
  doc.edit((k) => k.things.splice(k.things.indexOf(puzzle), 1));
  expect(group.group!.after).toBeUndefined();
});

test('a copy of a group is its own', () => {
  const copy = copyNear(l, group)!;
  enemyAct(l, copy, 'more:bruiser', '');
  expect(copy.id).not.toBe(group.id);
  expect(group.group!.who.bruiser).toBeUndefined();
});

test('a scene can wait for a group to be beaten', () => {
  const scene = place(l, 'scene', 9, 9) as Thing;
  expect(storyAct(l, scene, 'start', 'beaten')).toBeUndefined(); // the only group is chosen by itself
  expect(scene.scene!.group).toBe(group.id);
  storyAct(l, scene, 'start', 'walk');
  expect(scene.scene!.group).toBeUndefined();
});
