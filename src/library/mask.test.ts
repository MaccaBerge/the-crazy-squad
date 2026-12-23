import { expect, test } from 'vitest';
import { newPainterly } from '../world/levelFile';
import { sortKey } from '../world/iso';
import { shelve } from '../world/painterly/pack';
import { layOut, poseCut } from '../world/painterly/poses';
import { put } from '../world/painterly/parts';
import { cardText, readCard } from './card';
import { carry } from './carry';
import { lowestOver, maskOf, type Mask } from './mask';

const gate = { format: 1, id: 'test-gate', name: 'Gate', group: 'building', frame: [80, 80], foot: [40, 60], solid: [[-1.5, -0.3, -1, 0.3], [1, -0.3, 1.5, 0.3]], sways: false,
  mask: [{ as: 'over', shape: [0, 0, 80, 30] }, { as: 'under', shape: { points: [[20, 60], [60, 60], [40, 80]] } }, { as: 'under', shape: { round: [30, 0, 50, 20] } }] };
const read = (more = {}) => readCard({ ...gate, ...more });

test('the description keeps it, and says what is wrong with one', () => {
  const { card, wrong } = read();
  expect(wrong).toEqual([]);
  expect(JSON.parse(cardText(card!)).mask).toEqual(gate.mask);
  expect(read({ mask: [{ as: 'beside', shape: [0, 0, 8, 8] }] }).wrong).toHaveLength(1);
  expect(read({ mask: [{ as: 'over', shape: { points: [[0, 0], [9, 0]], wide: 3 } }] }).wrong.length).toBeGreaterThan(0);
  expect(read().card!.fades).toBe(true);
  expect(JSON.parse(cardText(read({ fades: false }).card!)).fades).toBe(false);
});
test('each px is over, under or neither, and the last shape counts', () => {
  const m = maskOf(gate.mask as Mask[], [80, 80]);
  expect([m[5 * 80 + 5], m[10 * 80 + 40], m[45 * 80 + 40], m[65 * 80 + 40]]).toEqual([1, 2, 0, 2]);
  expect(lowestOver(gate.mask as Mask[], [80, 80])).toBe(30);
});
test('the squad goes under one part and over the other, wherever it stands near it', () => {
  const a = shelve(read().card!), g = newPainterly('t', 16).grid, all = put(g, a, { x: 8, y: 8 }), of = (l: string) => all.parts.filter((p) => p.layer === l), at = (d: number) => sortKey(8.5 * 16 + d, 8.5 * 16 + d, 0);
  expect(of('over')).toHaveLength(1), expect(of('under')).toHaveLength(1);
  for (const d of [-40, -10, 0]) expect(of('over')[0].key).toBeGreaterThan(at(d)), expect(of('under')[0].key).toBeLessThan(at(d));
  expect(of('over')[0].key).toBeLessThan(at(40)); // a tree well in front of it
  layOut();
  expect(new Set(['rest', 'over', 'under', undefined].map((l) => JSON.stringify(poseCut(a.id, 0, l as never)))).size).toBe(4);
  expect(shelve(read({ fades: false }).card!).fade).toBe(false);
});
test('goes along to another asset, as far from its foot', () => {
  expect((carry(read().card!, ['mask'], { foot: [50, 65], frame: [100, 100] }).mask as Mask[])[0]).toEqual({ as: 'over', shape: [10, 5, 90, 35] });
});
