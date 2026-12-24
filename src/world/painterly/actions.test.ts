import { afterEach, expect, it } from 'vitest';
import { cardText, readCard, type Card } from '../../library/card';
import { newPainterly, readLevel, toIsoLevel, writeLevel, type Level } from '../levelFile';
import { surveyWay } from '../way';
import { Actions, BLOW, givesWay, pages, pieceAt, piecesOf, type Remembered } from './actions';
import { andLater, FLORA, flora, shelve } from './pack';
import { trunksOf } from './place';

const made = (id: string, more: object = {}): Card => { const { card, wrong } = readCard({ format: 1, id, name: id, group: 'prop', frame: [24, 30], foot: [12, 24], blocks: [0.8, 0.8], ...more }); expect(wrong).toEqual([]); return card!; };
afterEach(() => { for (const k of [...FLORA.keys()]) if (k.startsWith('lib:t-')) FLORA.delete(k); });
/** A level with these on tiles, as the game runs it. */
function run(things: [id: string, x: number, y: number, says?: string][], change: (l: Level) => void = () => {}, before?: Remembered[]) {
  const l = newPainterly('t', 16);
  l.things = [{ kind: 'start', x: 1, y: 1 }, ...things.map(([id, x, y, says]) => ({ kind: `lib:${id}` as const, x, y, ...(says ? { says } : {}) }))];
  change(l);
  const iso = toIsoLevel(readLevel(JSON.parse(JSON.stringify(writeLevel(l))))), trunks = iso.flora!.flatMap((f) => trunksOf(iso.grid, f.kind, f));
  return { l, iso, a: new Actions(iso.flora!, iso.grid, trunks, before) };
}
const mid = (x: number, y: number) => ({ x: x * 16 + 8, y: y * 16 + 8 }), feet = (x: number, y: number) => ({ x, y, w: 12, h: 6 });

it('is read and written, and says what is wrong', () => {
  const c = made('t-crate', { action: { does: 'break', hits: 5, gives: 'treat', then: 't-rubble', text: 'left out' } });
  expect(c.action).toEqual({ does: 'break', hits: 5, gives: 'treat', then: 't-rubble' });
  expect(readCard(JSON.parse(cardText(c))).card).toEqual(c);
  const wrong = (action: unknown) => readCard({ format: 1, id: 'a', name: 'a', group: 'prop', frame: [20, 20], foot: [10, 18], blocks: [0, 0], action }).wrong;
  for (const a of [{ does: 'fly' }, { does: 'break', then: 'a' }, { does: 'break', hits: 99 }, { does: 'open', gives: 'gold' }, { does: 'read', text: 5 }, { does: 'read', more: 1 }, 'break']) expect(wrong(a), JSON.stringify(a)).toHaveLength(1);
});

it('breaks after enough blows, turns into something, and gives what it holds once', () => {
  shelve(made('t-rubble', { blocks: [0, 0] })), shelve(made('t-crate', { action: { does: 'break', hits: 2, gives: 'treat', then: 't-rubble' } }));
  expect([...andLater(['lib:t-crate'])]).toEqual(['lib:t-crate', 'lib:t-rubble']);
  const { a, l, iso } = run([['t-crate', 5, 5]]), [c] = a.all;
  expect([a.strike(c, BLOW), a.strike(c, BLOW)]).toEqual([false, true]);
  a.drops(c, a.foot(c));
  expect(a.finish(c)).toEqual({ was: 'lib:t-crate', now: 'lib:t-rubble', gift: 'treat' });
  expect(a.can(c)).toBeUndefined();
  const [again] = new Actions(iso.flora!, iso.grid, [], JSON.parse(JSON.stringify(a.remember()))).changed;
  expect(again).toMatchObject({ kind: 'lib:t-rubble', gave: 'treat', drop: mid(5, 5) });
  expect(givesWay('lib:t-crate')).toBe(true);
  expect(l.things).toHaveLength(2);
});
it('opens and shuts a door, but never on anyone, and gives power only once', () => {
  shelve(made('t-open', { blocks: [0, 0], action: { does: 'open', then: 't-shut' } })), shelve(made('t-shut', { action: { does: 'open', then: 't-open', gives: 'power' } }));
  const { a } = run([['t-shut', 5, 5]]), [d] = a.all;
  expect(a.at({ x: 88, y: 108 }, ['open'], 18)).toBe(d);
  expect(a.at({ x: 88, y: 130 }, ['open'], 18)).toBeUndefined();
  expect(a.finish(d).gift).toBe('power');
  expect(a.golden).toBe(true);
  expect(a.jams(d, [feet(88, 90)])).toBe(true);
  expect(a.jams(d, [feet(88, 110)])).toBe(false);
  a.finish(d);
  expect(a.finish(d).gift).toBeUndefined();
});
it('without anything to turn into, what opens stays and what is picked up is gone', () => {
  shelve(made('t-box', { action: { does: 'open', gives: 'health' } })), shelve(made('t-key', { blocks: [0, 0], action: { does: 'take', then: 't-nowhere' } }));
  const { a } = run([['t-box', 5, 5], ['t-key', 8, 8]]), [box, key] = a.all;
  a.finish(box), a.finish(key);
  expect([box.over, box.gone, key.over, key.gone]).toEqual([true, false, false, true]);
  expect(a.can(box) ?? a.can(key)).toBeUndefined();
});
it('goes a tile the way it is leaned on, when the ground there is free', () => {
  shelve(made('t-rock', { action: { does: 'push' } })), shelve(made('t-soft', { blocks: [0, 0], action: { does: 'push' } }));
  const { a } = run([['t-rock', 5, 5], ['t-rock', 7, 5], ['t-soft', 9, 9]], (l) => { l.grid.tiles[6 * 16 + 5] = { h: 0, ground: 'water', water: true }; l.grid.tiles[4 * 16 + 5].h = 1; }), [r] = a.all;
  const on = a.leaning(feet(78.5, 91), { x: 1, y: 0 })!;
  expect(on.a).toBe(r), expect(on.dir).toEqual({ x: 1, y: 0 });
  expect(a.leaning(feet(78.5, 91), { x: -1, y: 0 })).toBeUndefined();
  expect(a.leaning(feet(50, 91), { x: 1, y: 0 })).toBeUndefined();
  expect([a.free(r, { x: 1, y: 0 }), a.free(r, { x: 0, y: 1 }), a.free(r, { x: 0, y: -1 })]).toEqual([true, false, false]); // free, water, a cliff
  expect(a.free(r, { x: 1, y: 0 }, [feet(104, 90)])).toBe(false);
  a.push(r, on.dir);
  expect(a.foot(r)).toEqual(mid(6, 5));
  expect(a.with('push')).toHaveLength(2); // the soft one gives way to everyone
});
it('says what is written on this one, or on all of them', () => {
  shelve(made('t-sign', { action: { does: 'read', text: 'Mill' } }));
  const { a, iso, l } = run([['t-sign', 5, 5], ['t-sign', 7, 5, 'To the river.\nMind the dogs.']]);
  expect(a.all.map((s) => a.text(s))).toEqual([['Mill'], ['To the river.', 'Mind the dogs.']]);
  expect(writeLevel(l).format).toBe(16);
  expect(iso.flora![1].says).toContain('river');
  const long = pages(`${'word '.repeat(60)}end.`);
  expect(long.length).toBe(3), expect(long.every((p) => p.length <= 140)).toBe(true), expect(long.join(' ')).toBe(`${'word '.repeat(60)}end.`);
});
it('the check of a level goes through what the squad can get out of the way', () => {
  shelve(made('t-wall', { blocks: [1, 1] })), shelve(made('t-crate', { blocks: [1, 1], action: { does: 'break' } }));
  const row = (kind: string) => run(Array.from({ length: 16 }, (_, y) => [y === 8 ? kind : 't-wall', 8, y] as [string, number, number]), (l) => l.things.push({ kind: 'exit', x: 13, y: 8 })).l;
  expect(surveyWay(row('t-wall')).findings.length).toBeGreaterThan(0);
  expect(surveyWay(row('t-crate')).findings).toEqual([]);
});
it('flies apart in pieces that cover all of it and land on the ground', () => {
  const a = flora(shelve(made('t-crate')).id), all = piecesOf(a, () => 0.5);
  expect(all.reduce((n, p) => n + p.w * p.h, 0)).toBe(24 * 30);
  for (const p of all) { const end = pieceAt(p, 0.85); expect(Math.abs(end.y + p.h - p.ground)).toBeLessThan(8); expect(pieceAt(p, 0)).toMatchObject({ x: p.x, a: 1 }); expect(end.a).toBeLessThan(0.3); }
});
