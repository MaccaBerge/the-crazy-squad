// Who is drawn before, in and behind a thing one can walk into.
import { describe, expect, it, test } from 'vitest';
import { readCard, toFlora, type Card } from '../../library/card';
import { floorFor, layersIn, maskOf, shutIn } from '../../library/mask';
import { shapesOf } from '../../library/extras';
import { newPainterly } from '../levelFile';
import { glideFeet, sortKey, type Trunk } from '../iso';
import { put } from './parts';
import { FLORA, shelve } from './pack';
import { trunksOf } from './place';
import { onGround } from './turn';
import { floraItems, inOrder } from '../../editor/painterlyPicture';
import type { Item } from '../../editor/picture';
import { between, sizeOf, whereIs, type Leaf } from './within';

// A cave of four by three tiles with its mouth in the side towards the lower left.
const cave = { format: 1, id: 'test-cave', name: 'Cave', group: 'building', frame: [160, 140], foot: [80, 100], solid: [[-2, -1.5, 2, -1.1], [-2, -1.1, -1.6, 1.5], [1.6, -1.1, 2, 1.5], [-1.6, 1.1, -0.6, 1.5], [0.6, 1.1, 1.6, 1.5]], floor: [[-2, -1.5, 2, 1.5]], mask: [{ as: 'under', shape: [50, 70, 90, 110] }] };
const card = (more = {}) => { const { card: c, wrong } = readCard({ ...cave, ...more }); expect(wrong).toEqual([]); return c as Card; };
const grid = newPainterly('t', 24).grid, AT = 10, mid = AT * 16 + 8;
/** Which layers someone there is drawn after, of those they can touch on the screen. */
function seen(t: { flip?: boolean; turn?: number }, x: number, y: number, c = card()) {
  const p = put(grid, toFlora(c), { x: AT, y: AT, ...t }), at = { x: mid + x * 16, y: mid + y * 16 }, sx = at.x - at.y - (p.root.x - p.root.y);
  const leaves: Leaf[] = p.parts.map((q) => ({ key: q.key, layer: q.layer, left: -q.ox, right: q.to - q.from - q.ox })), span = [sx - 9, sx + 9] as const;
  const key = between(whereIs(p.room!, at), leaves, span, sortKey(at.x, at.y, 0.5)), touched = leaves.filter((l) => l.right > span[0] && l.left < span[1]);
  const all = (layer: string) => { const its = touched.filter((l) => (l.layer ?? 'over') === layer).map((l) => key > l.key); expect(new Set(its).size).toBeLessThan(2); return its[0]; };
  return [whereIs(p.room!, at), all('under'), all('over')];
}

test('how much floor it has, for how much it echoes', () => {
  expect(sizeOf(put(grid, toFlora(card()), { x: AT, y: AT }).room!)).toBeCloseTo(12);
});

test('in it, one is before its inside and behind its front, everywhere on its floor', () => {
  for (let x = -1.9; x < 2; x += 0.3) for (let y = -1.4; y < 1.5; y += 0.3) expect(seen({}, x, y)).toEqual(['inside', true, false]);
});
test('before it one is over all of it, and behind it under all of it, also close to a corner', () => {
  for (const [x, y] of [[0, 1.9], [-1.9, 1.85], [1.9, 1.85], [2.35, 0], [2.35, -1.3]]) expect(seen({}, x, y)).toEqual(['front', true, true]);
  for (const [x, y] of [[0, -1.9], [-1.9, -1.85], [1.9, -1.85], [-2.35, 0], [-2.35, 1.3]]) expect(seen({}, x, y)).toEqual(['behind', false, false]);
});
test('through its mouth: under the arch until the feet are out', () => {
  expect(seen({}, 0, 1.4)).toEqual(['inside', true, false]);
  expect(seen({}, 0, 1.6)).toEqual(['front', true, true]);
});
test('flipped, its ground is flipped too', () => {
  expect(seen({ flip: true }, 1.4, 0)[0]).toBe('inside');
  expect(seen({ flip: true }, 1.8, 0)).toEqual(['front', true, true]);
  expect(seen({ flip: true }, 0, -2.4)).toEqual(['behind', false, false]);
});
test('with nothing marked, whoever is in it is behind all of it', () => {
  const c = card({ mask: undefined });
  expect(layersIn(c)).toBeUndefined();
  expect(seen({}, 0, 0, c)).toEqual(['inside', undefined, false]);
  expect(seen({}, 0, 2, c)).toEqual(['front', undefined, true]);
});
test('all that is not marked is in front of whoever is inside', () => {
  const m = maskOf(layersIn(card())!, [160, 140]);
  expect([m[0], m[80 * 160 + 60], m[139 * 160 + 159]]).toEqual([1, 2, 1]);
});
test('who is far from it keeps their place, and two in it keep their order', () => {
  expect(between('front', [{ key: 500, left: 40, right: 50 }], [0, 18], 100)).toBe(100);
  const leaves: Leaf[] = [{ key: 5000, layer: 'under', left: 0, right: 20 }, { key: 9000, layer: 'over', left: 0, right: 20 }];
  expect(between('inside', leaves, [0, 18], 7000)).toBe(7000);
  expect(between('inside', leaves, [0, 18], 1000)).toBeLessThan(between('inside', leaves, [0, 18], 2000));
});
test('a floor to start from goes round what blocks, doorway and all', () => {
  expect(floorFor(shapesOf(card()))).toEqual([-2, -1.5, 2, 1.5]);
  expect(floorFor([])).toEqual([-1, -1, 1, 1]);
  const bent = floorFor([{ points: [[-1.5, 1, 1], [-1.4, -1.4, 1], [1, -1.5, 1]], wide: 0.3 }]);
  expect('points' in bent && bent.points.length).toBeGreaterThan(2);
  expect(readCard({ ...cave, floor: [bent] }).wrong).toEqual([]);
});
test('it says when nobody can get in', () => {
  expect(shutIn([[-2, -1.5, 2, 1.5]], shapesOf(card()))).toBe(false);
  expect(shutIn([[-2, -1.5, 2, 1.5]], [[-2, -1.5, 2, 1.5]])).toBe(true);
});
test('the editor puts the squad in the same place as the game', () => {
  const kind = shelve(card()).id, l = newPainterly('t', 24), art = { painterly: {} } as never, own = floraItems(l, art, kind, { x: AT, y: AT });
  const order = (x: number, y: number) => {
    const at = { x: mid + x * 16, y: mid + y * 16 }, who = { cut: { w: 32, h: 32 }, x: own[0].x + (x - y) * 16, y: own[0].y + (x + y) * 8, ox: 16, oy: 31, scale: 1, depth: sortKey(at.x, at.y, 0.5), root: at, thing: { kind: 'start', x: 0, y: 0 } } as Item;
    const all = inOrder([...own, who]), n = all.findIndex((i) => i.thing?.kind === 'start'), close = (i: Item) => Math.abs(i.x - i.ox + i.cut.w / 2 - who.x) < 12;
    return [all.slice(0, n), all.slice(n + 1)].map((s) => [...new Set(s.filter(close).map((i) => i.layer))].sort());
  };
  expect(order(0, 0)).toEqual([['under'], ['over']]);
  expect(order(-1.9, 1.85)).toEqual([['over', 'under'], []]);
  expect(order(1.9, -1.85)).toEqual([[], ['over', 'under']]);
  FLORA.delete(kind);
});

describe('a doorway is as wide whichever way the building faces', () => {
  // Three walls and a front with an opening of 10 px. Feet are round to it and need 6. Turned a quarter the picture makes it narrower.
  const hut = card({ id: 'test-hut', solid: [[-1.5, -1.5, 1.5, -0.9], [-1.5, -1.5, -0.9, 1.5], [0.9, -1.5, 1.5, 1.5], [-1.5, 0.9, -0.32, 1.5], [0.32, 0.9, 1.5, 1.5]], floor: [[-1.5, -1.5, 1.5, 1.5]] });
  const a = toFlora(hut), body = { w: 12, h: 6 };
  /** How many of the ways straight at the door lead in. */
  const gets = (flip: boolean, turn: number) => {
    shelve(hut);
    const trunks = trunksOf(grid, a.id, { x: AT, y: AT, flip, turn }), at = (x: number, y: number) => { const [u, v] = onGround(flip ? [y, x] : [x, y], turn); return { x: mid + u, y: mid + v }; };
    let n = 0;
    for (let side = -12; side <= 12; side += 0.5) {
      const to = at(side, 0), from = at(side, 40), d = { x: (to.x - from.x) / 40, y: (to.y - from.y) / 40 };
      let p = from;
      for (let i = 0; i < 60; i++) p = glideFeet(grid, p, d.x, d.y, body, trunks);
      if (Math.hypot(p.x - mid, p.y - mid) < 13) n++;
    }
    return n;
  };
  it('as drawn', () => expect(gets(false, 0)).toBeGreaterThan(6));
  it('flipped, just as easily', () => expect(Math.abs(gets(true, 0) - gets(false, 0))).toBeLessThan(3));
  it('turned', () => { for (const turn of [90, 180, 270]) expect(gets(false, turn)).toBeGreaterThan(turn === 180 ? 6 : 3); });
});
