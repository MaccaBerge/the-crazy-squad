import { expect, test } from 'vitest';
import { Runner } from '../story/runner';
import { newLevel, placeId, readLevel, toIsoLevel, writeLevel, type Level, type Thing } from './levelFile';
import { problems } from './way';
import { dress, gateRow, startStory, tidyStory, twin, unfinished, type Scene } from './story';
import { tileAt } from './iso';

/** A level 12 wide, cut in two by a cliff from north to south at x = 6 with one gap at y = 6. The exit is behind it. */
function split(): Level {
  const l = newLevel('x', 12);
  l.things = [{ kind: 'start', x: 2, y: 6 }, { kind: 'exit', x: 10, y: 6 }];
  for (let y = 0; y < 12; y++) if (y !== 6) l.grid.tiles[y * 12 + 6].h = 3;
  return l;
}
const add = (l: Level, t: Thing) => { l.things.push(dress(l.things, t)); return t; };
const scene = (s: Partial<Scene>): Scene => ({ start: 'walk', size: 1, steps: [], ...s });
const again = (l: Level) => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));

test('story things come back from the file exactly as they were, in format 2', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6, flip: true }), dog = add(l, { kind: 'bruiser', x: 9, y: 6, id: 40 });
  add(l, { kind: 'hack', x: 3, y: 3, opens: [gate.id!] });
  add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ size: 3, steps: [
    { do: 'say', who: 'jonas', text: 'Hei, “du”!' }, { do: 'look', x: dog.x, y: dog.y, on: 40 }, { do: 'look', x: 1, y: 1 }, { do: 'look' },
    { do: 'title', text: 'The dog mafia' }, { do: 'open', gate: gate.id }, { do: 'shake' }, { do: 'wait', s: 2 },
  ] }) });
  expect(writeLevel(l).format).toBe(2);
  expect(again(l)).toEqual(l);
});

test('a file with nonsense in a scene is refused, and small faults are put right', () => {
  const l = split();
  add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ steps: [{ do: 'dance' } as never] }) });
  expect(() => again(l)).toThrow('something unknown in a scene');
  l.things.pop();
  add(l, { kind: 'scene', x: 4, y: 6, scene: { start: 'later', size: 99, puzzle: 77, steps: [{ do: 'say', who: 'nobody I know', text: 'x'.repeat(500) }, { do: 'open', gate: 12 }] } as never });
  const read = again(l).things.at(-1)!.scene!;
  expect(read).toMatchObject({ start: 'walk', size: 1, steps: [{ who: '' }, { do: 'open' }] });
  expect((read.steps[0] as { text: string }).text).toHaveLength(140);
  expect(read.puzzle).toBeUndefined();
  expect(read.steps[1]).toEqual({ do: 'open' });
});

test('a closed gate stops the squad, unless they can reach what opens it', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 });
  const stuck = ["The squad can't walk from the start to the exit."];
  expect(problems(l)).toEqual(stuck);
  const puzzle = add(l, { kind: 'repair', x: 10, y: 2, opens: [gate.id!] }); // on the wrong side
  expect(problems(l)).toEqual(stuck);
  puzzle.x = 2;
  expect(problems(l)).toEqual([]);
  expect(tileAt(l.grid, 6, 6)!.gate).toBeUndefined(); // looking changes nothing
});

test('one thing can lead to the next: a puzzle, a scene, a gate, and water that freezes', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 });
  for (let y = 0; y < 12; y++) Object.assign(l.grid.tiles[y * 12 + 8], { ground: 'water', water: true, h: 0 });
  const ice = add(l, { kind: 'crossing', x: 8, y: 6 }), puzzle = add(l, { kind: 'hack', x: 3, y: 3 });
  add(l, { kind: 'scene', x: 11, y: 11, scene: scene({ start: 'solved', puzzle: puzzle.id, steps: [{ do: 'open', gate: gate.id }] }) });
  expect(problems(l)).toHaveLength(1);
  add(l, { kind: 'scene', x: 7, y: 6, scene: scene({ steps: [{ do: 'open', gate: ice.id }] }) });
  expect(problems(l)).toEqual([]);
});

test('Jonas can freeze a valve across water', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 });
  add(l, { kind: 'freeze', x: 9, y: 6, opens: [gate.id!] });
  expect(problems(l)).toEqual([]);
});

test('gates that touch open together', () => {
  const l = split(), a = add(l, { kind: 'gate', x: 6, y: 6 }), b = add(l, { kind: 'gate', x: 6, y: 7 }), far = add(l, { kind: 'gate', x: 6, y: 10 });
  add(l, { kind: 'hack', x: 3, y: 3, opens: [b.id!] });
  expect(gateRow(l.things, a.id)).toEqual([a, b]);
  const level = toIsoLevel(l), { story } = level.run!;
  startStory(story!, level.grid);
  expect([6, 7, 10].map((y) => tileAt(level.grid, 6, y)!.gate)).toEqual([true, true, true]);
  startStory(story!, level.grid, [story!.puzzles[0].id]);
  expect([6, 7, 10].map((y) => tileAt(level.grid, 6, y)!.gate)).toEqual([false, false, true]);
  expect(story!.doors.find((d) => d.id === placeId(far))!.open).toBe(false);
});

test('after a restart, what a played scene opened is still open', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 }), s = add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ steps: [{ do: 'open', gate: gate.id }] }) });
  const level = toIsoLevel(l);
  startStory(level.run!.story!, level.grid, [], new Set([placeId(s)]));
  expect(tileAt(level.grid, 6, 6)!.gate).toBe(false);
});

test('a scene becomes steps: a rest on what the camera shows, the dog it follows, and always the way back', () => {
  const l = split();
  add(l, { kind: 'k9-cop', x: 1, y: 1 });
  const dog = add(l, { kind: 'bruiser', x: 9, y: 6, id: 40 });
  add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ size: 3, steps: [{ do: 'look', x: 9, y: 6, on: dog.id }, { do: 'say', who: 'bruiser', text: ' Woof. ' }, { do: 'say', who: '', text: '  ' }, { do: 'look', x: 1, y: 1 }] }) });
  const { story, zones } = toIsoLevel(l).run!, steps = story!.scenes[0].steps;
  expect(steps.map((s) => s.do)).toEqual(['look', 'say', 'look', 'wait', 'back']);
  expect(steps[0]).toMatchObject({ at: { x: 152, y: 104, dog: 1 } });
  expect(steps[1]).toMatchObject({ text: 'Woof.', ms: Infinity });
  expect(zones.find((z) => z.kind === 'Trigger')).toMatchObject({ x: 48, y: 80, w: 48, h: 48 });
  const done: string[] = [], r = new Runner(steps, { play: () => {}, finish: (s) => done.push(s.do) });
  r.skip();
  expect(done.at(-1)).toBe('back');
});

test('an empty scene does nothing in the game', () => {
  const l = split();
  add(l, { kind: 'scene', x: 4, y: 6 });
  expect(toIsoLevel(l).run!.story!.scenes).toEqual([]);
  expect(toIsoLevel(l).run!.zones.some((z) => z.kind === 'Trigger')).toBe(false);
});

test('links follow what moves and let go of what is gone', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 }), dog = add(l, { kind: 'bruiser', x: 9, y: 6, id: 40 });
  const p = add(l, { kind: 'hack', x: 3, y: 3, opens: [gate.id!] }), s = add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ start: 'solved', puzzle: p.id, steps: [{ do: 'look', x: 9, y: 6, on: 40 }, { do: 'open', gate: gate.id }] }) });
  dog.x = 8;
  tidyStory(l.things);
  expect(s.scene!.steps[0]).toEqual({ do: 'look', x: 8, y: 6, on: 40 });
  l.things = l.things.filter((t) => t !== dog && t !== gate && t !== p);
  tidyStory(l.things);
  expect(s.scene).toEqual({ start: 'solved', size: 1, steps: [{ do: 'look', x: 8, y: 6 }, { do: 'open' }] });
});

test('a copy has its own id and its own steps', () => {
  const l = split(), s = add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ steps: [{ do: 'shake' }] }) }), c = twin(l.things, s, 5, 6);
  expect(c.id).not.toBe(s.id);
  c.scene!.steps.pop();
  expect(s.scene!.steps).toHaveLength(1);
});

test('says what a story thing still needs', () => {
  const l = split(), gate = add(l, { kind: 'gate', x: 6, y: 6 }), p = add(l, { kind: 'hack', x: 3, y: 3 }), s = add(l, { kind: 'scene', x: 4, y: 6 });
  const need = (t: Thing) => unfinished(l.things, t);
  expect(need(gate)).toContain('stays shut');
  expect(need(p)).toContain('Choose what it opens');
  expect(need(s)).toContain('Nothing happens');
  p.opens = [gate.id!];
  expect([need(gate), need(p)]).toEqual([undefined, undefined]);
  s.scene!.steps.push({ do: 'say', who: 'marcus', text: ' ' });
  expect(need(s)).toContain('no text');
  s.scene = scene({ start: 'clear', steps: [{ do: 'shake' }] });
  expect(need(s)).toContain('no enemies');
});

test('any width and any wait is kept, in a format older editors refuse', () => {
  const l = newLevel('x', 16), format = () => writeLevel(l).format, was = format();
  const s = add(l, { kind: 'scene', x: 4, y: 6, scene: scene({ size: 3, steps: [{ do: 'wait', s: 2 }] }) });
  expect(format()).toBeLessThan(24);
  s.scene!.size = 17, s.scene!.steps = [{ do: 'wait', s: 7.5 }];
  expect(was).toBeLessThan(24), expect(format()).toBe(24);
  expect(readLevel(writeLevel(l)).things.find((t) => t.kind === 'scene')!.scene).toMatchObject({ size: 17, steps: [{ s: 7.5 }] });
});
