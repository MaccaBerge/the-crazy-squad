import { expect, test } from 'vitest';
import { CUTSCENES } from './cutscenes';
import { type CutsceneStep, Runner } from './runner';

const steps: CutsceneStep[] = [{ do: 'pan', to: 'target', ms: 100 }, { do: 'wait', ms: 50 }, { do: 'back', ms: 100 }];
const record = () => {
  const log: string[] = [];
  return { log, act: { play: (s: CutsceneStep) => log.push(`play ${s.do}`), finish: (s: CutsceneStep) => log.push(`finish ${s.do}`) } };
};

test('plays each step for its time, in order', () => {
  const { log, act } = record();
  const r = new Runner(steps, act);
  r.tick(99);
  expect(log).toEqual(['play pan']);
  r.tick(1);
  expect(log).toEqual(['play pan', 'finish pan', 'play wait']);
  r.tick(200); // a long frame runs through several steps
  expect(log).toEqual(['play pan', 'finish pan', 'play wait', 'finish wait', 'play back', 'finish back']);
  expect(r.done).toBe(true);
});

test('skip finishes the rest without playing them', () => {
  const { log, act } = record();
  const r = new Runner(steps, act);
  r.skip();
  expect(log).toEqual(['play pan', 'finish pan', 'finish wait', 'finish back']);
  expect(r.done).toBe(true);
});

test('a line of text stays until the player goes on, and then the next step gets its full time', () => {
  const { log, act } = record();
  const r = new Runner([{ do: 'say', who: 'marcus', text: 'Hi', ms: Infinity }, { do: 'wait', ms: 50 }], act);
  r.tick(1e7);
  expect(log).toEqual(['play say']);
  r.next();
  expect(log).toEqual(['play say', 'finish say', 'play wait']);
  r.tick(49);
  expect(r.done).toBe(false);
  r.tick(1);
  expect(r.done).toBe(true);
});

test('river reveal returns to the squad after eight seconds or a skip in any shot', () => {
  const steps = CUTSCENES.river;
  const { log, act } = record();
  const runner = new Runner(steps, act);
  runner.tick(7999);
  expect(runner.done).toBe(false);
  runner.tick(1);
  expect(runner.done).toBe(true);
  expect(log[log.length - 1]).toBe('finish back');

  let elapsed = 0;
  for (const step of steps) {
    const skipped = record();
    const playback = new Runner(steps, skipped.act);
    playback.tick(elapsed);
    playback.skip();
    playback.tick(8000);
    expect(playback.done).toBe(true);
    expect(skipped.log.filter(entry => entry.startsWith('finish')))
      .toEqual(log.filter(entry => entry.startsWith('finish')));
    elapsed += step.ms;
  }
});
