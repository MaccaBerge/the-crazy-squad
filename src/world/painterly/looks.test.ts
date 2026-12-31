import { afterEach, expect, it } from 'vitest';
import { cardText, readCard, type Card } from '../../library/card';
import { newPainterly } from '../levelFile';
import { DEFAULT_GROVE, scatter, type Around } from './groves';
import { FLORA, headOf, looksFacing, looksOf, nextWay, shelve, type FloraId } from './pack';

const made = (id: string, more: object = {}): Card => { const { card, wrong } = readCard({ format: 1, id, name: id, group: 'bush', frame: [20, 20], foot: [10, 18], blocks: [0, 0], ...more }); expect(wrong).toEqual([]); return card!; };
const none: Around = { standing: [], taken: new Set(), guarded: new Set() }, l = newPainterly('t', 24), all = Array.from({ length: 24 * 24 }, (_, i) => i), look = { ...DEFAULT_GROVE, density: 300, cluster: 0 };
const count = (id: FloraId) => scatter(l.grid, look, all, none).filter((s) => headOf(s.kind) === id);
const put = (...cards: Card[]) => cards.forEach(shelve);
afterEach(() => { for (const k of [...FLORA.keys()]) if (k.startsWith('lib:t-')) FLORA.delete(k); });

it('knows the looks of a thing, from any of them', () => {
  put(made('t-oak'), made('t-oak-c', { of: 't-oak' }), made('t-oak-b', { of: 't-oak' }), made('t-lost', { of: 't-gone' }), made('t-old', { of: 't-oak', retired: true }));
  for (const k of ['lib:t-oak', 'lib:t-oak-b'] as const) expect(looksOf(k)).toEqual(['lib:t-oak', 'lib:t-oak-b', 'lib:t-oak-c']);
  expect(headOf('lib:t-lost')).toBe('lib:t-lost');
  expect(looksOf('twilight-spruce')).toEqual(['twilight-spruce']);
  expect(readCard({ format: 1, id: 'a', name: 'a', group: 'bush', frame: [20, 20], foot: [10, 18], blocks: [0, 0], of: 'a' }).wrong).toHaveLength(1);
  const c = made('t-x', { of: 't-oak', grows: { on: ['wet-ground', 'trail'], often: 50, apart: 3 } });
  expect(readCard(JSON.parse(cardText(c))).card).toEqual(c);
});
it('leaves the brush as it was until something of the library grows', () => {
  const before = scatter(l.grid, look, all, none);
  put(made('t-oak'));
  expect(scatter(l.grid, look, all, none)).toEqual(before);
  put(made('t-oak', { grows: { on: ['trail'] } }));
  expect(scatter(l.grid, look, all, none)).toEqual(before); // there is no trail
});
it('plants it with all its looks, more when it is said to, and as far apart as it is said to', () => {
  const grows = { on: ['forest-grass'], often: 100 }, looks = [made('t-oak-b', { of: 't-oak' })];
  put(made('t-oak', { grows }), ...looks);
  const some = count('lib:t-oak');
  expect(new Set(some.map((s) => s.kind))).toEqual(new Set(['lib:t-oak', 'lib:t-oak-b']));
  put(made('t-oak', { grows: { ...grows, often: 500 } }));
  const many = count('lib:t-oak');
  expect(many.length).toBeGreaterThan(some.length * 1.4);
  put(made('t-oak', { grows: { ...grows, often: 500, apart: 6 } }));
  const few = count('lib:t-oak');
  expect(few.length).toBeGreaterThan(2);
  few.forEach((a, i) => few.forEach((b, j) => { if (i < j) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(6); }));
  put(made('t-oak', { grows, retired: true }));
  expect(count('lib:t-oak')).toEqual([]);
});
it('turns through all four directions, when there is a drawing from behind', () => {
  put(made('t-hut'), made('t-hut-back', { back: 't-hut' }), made('t-sign', { mirror: false }), made('t-sign-back', { back: 't-sign', mirror: false }), made('t-lone', { back: 't-gone' }));
  const round = (id: FloraId, n: number) => { let w = { kind: id, flip: false }; return Array.from({ length: n }, () => { w = nextWay(w.kind, w.flip); return `${w.kind.slice(6)}${w.flip ? ' flipped' : ''}`; }); };
  expect(round('lib:t-hut', 4)).toEqual(['hut flipped', 'hut-back', 'hut-back flipped', 'hut']);
  expect(round('lib:t-sign', 2)).toEqual(['sign-back', 'sign']);
  expect(round('lib:t-lone', 2)).toEqual(['lone flipped', 'lone']);
  expect(nextWay('twilight-spruce', true)).toEqual({ kind: 'twilight-spruce', flip: false });
  expect(headOf('lib:t-hut-back')).toBe('lib:t-hut'); // the tools offer the two as one
  put(made('t-hut-back', { back: 't-hut', retired: true }));
  expect(round('lib:t-hut', 2)).toEqual(['hut flipped', 'hut']);
});
it('keeps facing the same way when it takes another look', () => {
  put(made('t-oak'), made('t-oak-b', { of: 't-oak' }), made('t-oak-c', { of: 't-oak' }), made('t-oak-back', { back: 't-oak' }), made('t-oak-b-back', { back: 't-oak-b' }));
  expect(looksFacing('lib:t-oak-b-back')).toEqual(['lib:t-oak-back', 'lib:t-oak-b-back']);
  expect(looksFacing('lib:t-oak')).toEqual(['lib:t-oak', 'lib:t-oak-b', 'lib:t-oak-c']);
  expect(headOf('lib:t-oak-b-back')).toBe('lib:t-oak');
  const c = made('t-x', { back: 't-oak' });
  expect(readCard(JSON.parse(cardText(c))).card).toEqual(c);
  expect(readCard({ ...JSON.parse(cardText(c)), of: 't-oak' }).wrong).toHaveLength(1);
});
