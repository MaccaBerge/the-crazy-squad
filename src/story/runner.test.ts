import { expect, test } from 'vitest';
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
