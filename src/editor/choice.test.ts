import { describe, expect, it } from 'vitest';
import { readCard, type Card } from '../library/card';
import { caught, copyAll, layAll, liftAll, itemsIn, moveAll, removeAll, saying, type Item } from './choice';

const { card } = readCard({ format: 1, id: 'hut', name: 'Hut', group: 'building', frame: [100, 100], foot: [50, 80], cover: true, solid: [[-1, -1, 0, 0], { round: [1, 1, 2, 2] }], lights: [{ at: [40, 20] }, { at: [90, 20] }], effects: [{ kind: 'smoke', at: [50, 5] }] });
const d = card as Card, frame = d.frame, foot = d.foot, on = (...all: Item[]) => new Set(all), right = (c: Partial<Card>) => expect(readCard({ ...d, ...c }).wrong).toEqual([]);

describe('several things at once on a picture', () => {
  it('takes what is all inside the square, whichever way it is drawn', () => {
    expect(caught(d, foot, [0, 0], [60, 30])).toEqual(['lights:0', 'effects:0']);
    expect(caught(d, foot, [70, 82], [30, 60])).toEqual(['solid:0']);
    expect(caught(d, foot, [30, 70], [70, 82])).toEqual([]); // only a part of the block
    expect(caught(d, foot, [-99, -99], [199, 199])).toEqual(itemsIn(d));
  });
  it('moves them together, and leaves the others', () => {
    const to = moveAll(d, on('solid:0', 'lights:0'), [16, 8], frame);
    expect(to.solid).toEqual([[0, -1, 1, 0], { round: [1, 1, 2, 2] }]);
    expect(to.lights!.map((l) => l.at)).toEqual([[56, 28], [90, 20]]);
    right(to);
  });
  it('stops all of them where the first one has to stop', () => {
    expect(moveAll(d, on('lights:0', 'lights:1'), [50, 0], frame).lights!.map((l) => l.at)).toEqual([[49, 20], [99, 20]]);
    const far = moveAll(d, on('solid:0', 'solid:1'), [0, 900], frame);
    expect(far.solid).toEqual([[1, 1, 2, 2], { round: [3, 3, 4, 4] }]);
    right(far);
  });
  it('removes them, and what goes with having none', () => {
    const none = removeAll(d, on('solid:0', 'solid:1', 'effects:0'));
    expect(none).toMatchObject({ blocks: [0, 0], solid: undefined, cover: false, effects: undefined });
    expect(none.lights).toHaveLength(2);
    right(none);
  });
  it('copies as many as there is room for, and chooses the copies', () => {
    const a = copyAll(d, on('solid:1', 'lights:0', 'lights:1'), frame);
    expect([...a.on]).toEqual(['solid:2', 'lights:2', 'lights:3']);
    right(a.change);
    const b = copyAll({ ...d, ...a.change }, on('lights:0', 'effects:0'), frame);
    expect([b.left, [...b.on]]).toEqual([1, ['effects:1']]);
  });
  it('copies in the same place, to be dragged away from there', () => {
    const a = copyAll(d, on('solid:0', 'lights:0'), frame, [0, 0]), b = moveAll({ ...d, ...a.change }, a.on, [16, 8], frame);
    expect(b.solid).toEqual([...d.solid!, [0, -1, 1, 0]]);
    expect(b.lights!.map((l) => l.at)).toEqual([[40, 20], [90, 20], [56, 28]]);
    right(b);
  });
  it('goes to another picture, as far from the foot as it was', () => {
    const clip = liftAll(d, on('solid:0', 'lights:0'), [50, 30]), to = layAll({ blocks: [0, 0] }, clip, [20, 40], [64, 64]);
    expect(to.on).toEqual(on('solid:0', 'lights:0'));
    expect(to.change.solid).toEqual([d.solid![0]]);
    expect(to.change.lights![0].at).toEqual([d.lights![0].at[0] - 30, d.lights![0].at[1] + 10]);
    expect(layAll(d, clip, [50, 30], frame).change.lights!.at(-1)!.at).not.toEqual(d.lights![0].at); // on the same one: beside it
  });
  it('says what is chosen', () => {
    expect([saying(on('solid:0')), saying(on('solid:0', 'solid:1', 'lights:0')), saying(on('solid:0', 'lights:0', 'effects:0'))]).toEqual(['1 shape', '2 shapes and 1 light', '1 shape, 1 light and 1 effect']);
  });
});
it('takes masks along too, in px of the picture', () => {
  const d = { ...card!, mask: [{ as: 'over' as const, shape: [10, 10, 30, 20] as [number, number, number, number] }] };
  expect(caught(d, [50, 80], [5, 5], [42, 25])).toEqual(['mask:0', 'lights:0']);
  expect(moveAll(d, new Set(['mask:0', 'lights:0'] as const), [4, 2], [100, 100])).toMatchObject({ mask: [{ as: 'over', shape: [14, 12, 34, 22] }], lights: [{ at: [44, 22] }, { at: [90, 20] }] });
  expect(removeAll(d, new Set(['mask:0'] as const)).mask).toBeUndefined();
});
