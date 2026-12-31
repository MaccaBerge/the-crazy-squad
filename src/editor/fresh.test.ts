import { expect, test } from 'vitest';
import { newLevel, newPainterly, readLevel, writeLevel, type Level } from '../world/levelFile';
import { LevelDoc } from './document';
import { FRESH, freshAct, freshState, missing, Offered, songFor } from './fresh';

/** Twilight, with a step in its land and a dog from before they looked one way. */
const old = (): Level => { const l = newPainterly('old', 16); l.things.push({ kind: 'bruiser', x: 2, y: 2 }, { kind: 'k9-cop', x: 5, y: 2, dog: { sees: 4, walk: [[5, 6]] } }); for (const k of [20, 21, 36, 37]) l.grid.tiles[k].h = 1; return l; };
const text = (l: Level) => JSON.stringify(writeLevel(l)), ids = (l: Level) => missing(l).map((f) => f.id);

test('everything new can be switched on, is saved, and leaves nothing behind when it is switched off', () => {
  for (const make of [old, () => newLevel('older', 16)]) for (const f of missing(make())) {
    const l = make(), was = text(l);
    freshAct(l, f.id);
    expect(ids(l), f.id).not.toContain(f.id);
    expect(ids(readLevel(JSON.parse(text(l)))), f.id).not.toContain(f.id);
    freshAct(l, f.id);
    expect(text(l), f.id).toBe(was);
  }
});

test('all at once is one step to undo', () => {
  const doc = new LevelDoc(old()), was = text(doc.whole);
  expect(ids(doc.whole)).toEqual(FRESH.map((f) => f.id));
  doc.edit((_, l) => freshAct(l, 'all'));
  expect(ids(doc.whole)).toEqual([]);
  doc.undo();
  expect(text(doc.whole)).toBe(was);
});

test('what somebody chose is left alone', () => {
  const l = newPainterly('mine', 16), area = { at: [{ x: 0, y: 0 }, { x: 32, y: 0 }, { x: 32, y: 32 }], says: 'No.' };
  (l.sound.music = 'hunt'), (l.weather.rain = 'heavy'), (l.limits = [area]);
  freshAct(l, 'all');
  expect([l.sound.music, l.weather.rain, l.limits![0], l.limits!.length]).toEqual(['hunt', 'heavy', area, 2]);
  freshAct(l, 'edge');
  expect(l.limits).toEqual([area]);
});

test('an older look is only offered what it can show, and the music follows the hour', () => {
  expect(ids(newLevel('older', 16))).toEqual(['edge', 'music']);
  const l = newPainterly('hour', 16), at = (time: number) => songFor({ ...l, light: { ...l.light, time } });
  expect([at(12), at(20.5), at(23), at(2)]).toEqual(['valley', 'woods', 'night', 'night']);
});

test('what a level was offered is not offered again, and something newer is', () => {
  const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const l = old(), left = (id: string) => new Offered(storage).left(id, missing(l)).map((f) => f.id);
  expect(left('a')).toHaveLength(FRESH.length);
  const o = new Offered(storage);
  o.done('a'), o.copied('a', 'b');
  expect([left('a'), left('b'), left('c').length]).toEqual([[], [], FRESH.length]);
  kept.set('crazy-squad/editor-fresh', JSON.stringify({ a: FRESH.slice(1).map((f) => f.id) }));
  expect(left('a')).toEqual([FRESH[0].id]);
  kept.set('crazy-squad/editor-fresh', 'no');
  expect(left('a')).toHaveLength(FRESH.length);
});

test('Checks tells a level that lacks something from one that is up to date', () => {
  const l = old(), says = (left: number) => freshState(l, missing(l), left);
  expect(says(1)).toContain('Update this level');
  expect(says(0)).toContain('Switched off here'), expect(says(0)).toContain('Change'); // left off on purpose
  freshAct(l, 'all');
  expect(says(0)).toContain('up to date. It has everything new.'), expect(says(0)).not.toContain('<button');
});
