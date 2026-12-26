import { expect, test } from 'vitest';
import { noPlan, type Plan } from '../../server/plan';
import { epNo, freshCard, levelNo, planned, putEpisode, putLevel, unplan } from './ask';

const plan = (): Plan => ({ ...noPlan(), eps: (['p', 'a', 'b'] as const).map((id) => ({ id, name: id, ...(id === 'p' ? { intro: true } : {}), place: '', goal: '', c: '#ffa62b', notes: [], items: [freshCard('cut', `${id} begins`), freshCard('level', `${id} one`, `${id}1`), freshCard('level', `${id} two`, `${id}2`)] })) });
const levels = (p: Plan) => p.eps.map((e) => e.items.flatMap((k) => k.lv ?? []).join(' '));

test('a level goes where it is dropped in the menu, and has one place', () => {
  const p = plan();
  putLevel(p, 'a1', 'a one', 'b', 'b2');
  expect(levels(p)).toEqual(['p1 p2', 'a2', 'b1 a1 b2']);
  putLevel(p, 'a1', 'a one', 'b', 'b2', true), putLevel(p, 'new', 'New', 'a'), putLevel(p, 'a2', 'a two', 'a'); // the last one is there already
  expect(levels(p)).toEqual(['p1 p2', 'a2 new', 'b1 b2 a1']);
  expect(levelNo(p, planned(p, 'a1')!)).toBe('2.3');
});
test('taken out of the plan, only what is written stays', () => {
  const p = plan();
  planned(p, 'a1')!.what = 'A mill';
  unplan(p, 'a1'), unplan(p, 'a2'), unplan(p, 'nowhere');
  expect(p.eps[1].items.map((k) => [k.name, k.lv])).toEqual([['a begins', null], ['a one', null]]);
});
test('episodes are numbered as they stand, and what is before the first has a P', () => {
  const p = plan();
  putEpisode(p, 'b', 'a');
  expect(p.eps.map((e) => e.id + epNo(p, e))).toEqual(['pP', 'b1', 'a2']);
});
