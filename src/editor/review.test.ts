import { expect, test } from 'vitest';
import { FULL, START, type Listed, type Me } from '../../server/access';
import { newPainterly } from '../world/levelFile';
import { fileFor, reached, stageOf, waiting, wordFor } from './review';
import { sampleLevel } from './store';

const marcus: Me = { id: 'admin', name: 'Marcus', role: 'admin', access: FULL }, christian: Me = { id: 'c', name: 'Christian', role: 'builder', access: START };
const level = (more: Partial<Listed> = {}): Listed => ({ id: 'aaaaaaaa', name: 'Mill', version: 3, by: 'Christian', at: 0, away: false, mayEdit: true, ...more });
const says = (state: 'ready' | 'changes' | 'approved', by: string, note?: string) => level({ review: { state, version: 3, by, at: 0, note } });
const steps = (l: Listed, me: Me) => { const s = stageOf(l, me); return [s?.bar, ...(s?.steps ?? [])]; };

test('each has the steps that are theirs, and is told when it is their turn', () => {
  expect(steps(level(), christian)).toEqual([false, 'ready']);
  expect(steps(level(), marcus)).toEqual([false, 'approve', 'changes']);
  expect(steps(level({ by: 'Marcus' }), marcus)).toEqual([false, 'approve']);
  expect(steps(says('ready', 'Christian'), christian)).toEqual([false, 'unready']);
  expect(steps(says('ready', 'Christian'), marcus)).toEqual([true, 'approve', 'changes']);
  expect(steps(says('changes', 'Marcus', 'A bridge'), christian)).toEqual([true, 'ready']);
  expect(stageOf(says('changes', 'Marcus', 'A bridge'), christian)!.text).toBe('Marcus asks for changes: A bridge');
  expect(steps(says('changes', 'Marcus', 'A bridge'), marcus)).toEqual([false, 'approve', 'changes']);
  expect(steps(says('approved', 'Marcus'), christian)).toEqual([false]);
  expect(steps(says('approved', 'Marcus'), marcus)).toEqual([true, 'put', 'changes']);
  expect(steps({ ...says('approved', 'Marcus'), sent: { version: 3, file: 'mill', number: 4, at: 0 } }, marcus)).toEqual([false, 'changes', 'pull']);
  expect(steps(level({ mayEdit: false }), christian)).toEqual([false]);
  expect(stageOf(level(), { ...marcus, access: { levels: 'all', create: true, restore: true, away: true } as Me['access'] })).toBeUndefined();
});
test('Share counts the levels that wait for this person', () => {
  const list = [says('ready', 'Christian'), says('changes', 'Marcus', 'x'), level()];
  expect(waiting(list, marcus)).toEqual([list[0]]);
  expect(waiting(list, christian)).toEqual([list[1]]);
  expect(waiting([...list, says('approved', 'Marcus')], marcus)).toHaveLength(2);
  expect(waiting(list, undefined)).toEqual([]);
});
test('one word says how far a level has come', () => {
  const sent = { version: 3, file: 'mill', at: 0 }, all = [level(), says('changes', 'Marcus', 'x'), says('ready', 'Christian'), says('approved', 'Marcus'), { ...says('approved', 'Marcus'), sent }, { ...level(), sent: { ...sent, version: 2 } }, undefined, level({ sent: { ...sent, number: 4 } })];
  expect(all.map(wordFor)).toEqual(['Building', 'To change', 'Ready', 'Approved', 'In the game', 'Building', 'Building', 'Sent']);
  expect(all.map(reached)).toEqual([0, 0, 1, 2, 3, 0, 0, 3]);
});
test('a level becomes a file only when it can be played, and never takes another one\'s place unasked', () => {
  const good = sampleLevel(), bad = newPainterly('Empty');
  good.name = 'Old Mill!';
  expect(fileFor(good, level(), [], [])).toMatchObject({ file: 'old-mill', replaces: false });
  expect(fileFor(good, level(), [], ['old-mill']).replaces).toBe(true);
  const sent = level({ sent: { version: 1, file: 'mill', at: 0 } });
  expect(fileFor(good, sent, [sent], ['mill'])).toMatchObject({ file: 'mill', replaces: false }); // a new name, the same level
  expect(() => fileFor(good, level(), [level({ id: 'bbbbbbbb', sent: { version: 1, file: 'old-mill', at: 0 } })], [])).toThrow('name of its own');
  bad.things = [];
  expect(() => fileFor(bad, level(), [], [])).toThrow('Not sent.');
  good.things.push({ kind: 'lib:not-here', x: 3, y: 3 } as never);
  expect(() => fileFor(good, level(), [], [])).toThrow('Not sent.');
});
