import { expect, test } from 'vitest';
import { cardsOf, merged, Newer, noPlan, readPlan, type Card, type Plan } from './plan.ts';
import { PlanShelf } from '../src/plan/shelf.ts';

const card = (id: string, more: Partial<Card> = {}): Card => ({ id, t: 'level', name: id, what: '', where: '', who: [], learn: [], st: 'Idea', lv: null, notes: [], ...more });
const plan = (...eps: [string, ...Card[]][]): Plan => ({ ...noPlan(), eps: eps.map(([id, ...items]) => ({ id, name: id, place: '', goal: '', c: '#ffa62b', notes: [], items })) });
const base = () => plan(['a', card('one'), card('two'), card('three')], ['b', card('four')]);
/** What each of them has after one did `mine` and the other `theirs`. The same for both, or it would go back and forth. */
function both(mine: (p: Plan) => void, theirs: (p: Plan) => void, from = base) {
  const [b, m, t] = [from(), from(), from()];
  mine(m), theirs(t);
  const one = merged(b, m, t);
  expect(merged(t, one, t)).toEqual(one);
  return one;
}
const shape = (p: Plan) => p.eps.map((e) => `${e.id}: ${e.items.map((k) => k.id).join(' ')}`);
const move = (p: Plan, id: string, to: string, at: number) => { const from = p.eps.find((e) => e.items.some((k) => k.id === id))!, [k] = from.items.splice(from.items.findIndex((c) => c.id === id), 1); p.eps.find((e) => e.id === to)!.items.splice(at, 0, k); };

test('two people write on one card, and add beside each other', () => {
  const p = both((m) => { m.eps[0].items[0].what = 'A dark street'; m.eps[0].items.splice(1, 0, card('mine')); }, (t) => { t.eps[0].items[0].where = 'The city'; t.eps[0].items.push(card('theirs')); });
  expect(shape(p)).toEqual(['a: one mine two three theirs', 'b: four']);
  expect(p.eps[0].items[0]).toMatchObject({ what: 'A dark street', where: 'The city' });
});
test('one moves a card and the other writes on it: it is there once, moved and written on', () => {
  const p = both((m) => move(m, 'two', 'b', 0), (t) => { t.eps[0].items[1].what = 'A mill'; });
  expect(shape(p)).toEqual(['a: one three', 'b: two four']);
  expect(p.eps[1].items[0].what).toBe('A mill');
});
test('both move the same card: it is in one place', () => { expect(cardsOf(both((m) => move(m, 'one', 'b', 0), (t) => move(t, 'one', 'a', 2))).filter((k) => k.id === 'one')).toHaveLength(1); });
test('a card that is taken away stays when the other wrote on it', () => {
  expect(shape(both((m) => { m.eps[0].items.shift(); }, () => {}))).toEqual(['a: two three', 'b: four']);
  expect(shape(both((m) => { m.eps[0].items.shift(); }, (t) => { t.eps[0].items[0].what = 'New'; }))).toEqual(['a: two three one', 'b: four']);
  expect(shape(both((m) => { m.eps.splice(0, 1); }, (t) => { t.eps[0].items[0].what = 'New'; }))).toEqual(['b: four one']);
});
test('a new order and a new episode go together', () => { expect(shape(both((m) => { m.eps.reverse(); }, (t) => { t.eps.push(...plan(['c', card('five')]).eps); })).sort()).toEqual(['a: one two three', 'b: four', 'c: five']); });
test('people are ticked one by one, and one level is in one place', () => {
  const p = both((m) => { m.eps[0].items[0].who = ['Jonas', 'Somebody']; m.eps[0].items[0].lv = 'level-one'; }, (t) => { t.eps[0].items[0].who = ['Marcus']; t.eps[1].items[0].lv = 'level-one'; });
  expect([...p.eps[0].items[0].who].sort()).toEqual(['Jonas', 'Marcus', 'Somebody']);
  expect(cardsOf(p).filter((k) => k.lv === 'level-one')).toHaveLength(1);
});

test('what is read is a whole plan, and strange things are left out', () => {
  const p = readPlan({ format: 1, eps: [{ id: 'a', name: '<b>', c: 'red;x', items: [{ id: 'x"', t: 'cut' }, { id: 'x', t: 'cut', st: 'Lost', pages: [{ id: 'p', lay: 'two', lines: [[50, 40]], go: 'spin', shots: [{ pic: '"><img', zoom: 900 }] }, { id: 'q', lay: 'two', lines: [[[1, 2], [3, 4]]] }] }, { id: 'x' }] }] });
  expect(p.eps[0]).toMatchObject({ name: '<b>', c: '#ffa62b' });
  expect(p.eps[0].items).toMatchObject([{ id: 'x', st: 'Idea', pages: [{ lay: 'two', lines: [[50, 40]], go: 'fade', shots: [{ pic: null, zoom: 3 }] }, { id: 'q' }] }]);
  expect(p.eps[0].items[0].pages![1].lines).toBeUndefined();
  expect(readPlan(JSON.parse(JSON.stringify(p)))).toEqual(p);
  expect(() => readPlan({ format: 1 })).toThrow('not a game plan');
  expect(() => readPlan({ format: 2, eps: [] })).toThrow(Newer);
});

test('undo takes back what was done here, and leaves what someone else did', () => {
  const s = new PlanShelf(), theirs = base();
  s.take(JSON.stringify(base()), 1);
  s.begin('typing'), (s.now.eps[0].items[0].what = 'M'), (s.now.eps[0].items[0].what = 'Mine');
  s.begin('remove'), s.now.eps[0].items.splice(1, 1);
  theirs.eps[0].items[2].what = 'Theirs';
  s.take(JSON.stringify(theirs), 2);
  expect(s.changed).toBe(true);
  s.undo();
  expect(shape(s.now)[0]).toBe('a: one two three');
  s.undo();
  expect(s.now).toEqual(theirs);
  s.redo();
  expect(s.now.eps[0].items.map((k) => k.what)).toEqual(['Mine', '', 'Theirs']);
  expect(s.undo() && s.undo()).toBe(false);
});
test('it is kept with what the project last had, and a newer one is left alone', () => {
  const s = new PlanShelf();
  s.take(JSON.stringify(base()), 3);
  expect(new PlanShelf(s.text).changed).toBe(false);
  s.begin('name'), (s.now.eps[0].name = 'New');
  const again = new PlanShelf(s.text);
  expect([again.turn, again.changed, again.now.eps[0].name]).toEqual([3, true, 'New']);
  const theirs = base();
  theirs.eps[0].name = 'a';
  again.take(JSON.stringify(theirs), 4);
  expect(again.now.eps[0].name).toBe('New');
  expect(new PlanShelf(JSON.stringify({ plan: { format: 9, eps: [] }, turn: 1 })).newer).toContain('newer editor');
});
test('a clue keeps its thread when the other took the thread away', () => {
  const told = () => ({ ...base(), threads: [{ id: 'secret', name: 'The secret' }] }), clue = { id: 'clue', th: 'secret', k: 'clue' as const, text: 'A sign' };
  expect(both((m) => { m.threads = []; }, () => {}, told).threads).toEqual([]);
  const p = both((m) => { m.threads = []; }, (t) => { t.eps[0].items[0].learn.push(clue); }, told);
  expect([p.threads, cardsOf(p)[0].learn]).toEqual([[{ id: 'secret', name: 'The secret' }], [clue]]);
});
test('a plan file adds what is missing, brings the untouched up to date and leaves what was written', () => {
  const s = new PlanShelf(), file = base(), mine = base();
  file.eps[0].items[0].what = file.eps[0].items[1].what = 'From the file', file.eps[1].items.push(card('new'));
  mine.eps[0].items[0].what = 'Mine', mine.eps[0].items[1].lv = 'level-one', mine.eps[0].items.splice(2, 1), mine.eps.push(...plan(['own', card('five')]).eps);
  s.now = structuredClone(mine), s.add(file, base());
  expect(shape(s.now)).toEqual(['a: one two', 'b: four new', 'own: five']);
  expect(s.now.eps[0].items).toMatchObject([{ what: 'Mine' }, { what: 'From the file', lv: 'level-one' }]);
  s.undo(), expect(s.now).toEqual(mine);
  s.now = plan(['own', card('five')]), s.add(file, base()); // never had the plan the file was made from: all of it comes
  expect(shape(s.now).sort()).toEqual(['a: one two three', 'b: four new', 'own: five']);
});
