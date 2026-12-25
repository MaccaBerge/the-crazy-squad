import { expect, test, vi } from 'vitest';
import { newLevel, readLevel } from '../world/levelFile';
import { readStamp, take, writeStamp } from './area';
import { BrowserStore, levelText, sampleLevel, slug } from './store';

const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test('names become safe file names', () => {
  expect(['Fjellet Øst', '  Åsane!! 2 ', '../../x', '???'].map(slug)).toEqual(['fjellet-ost', 'asane-2', 'x', 'level']);
});

test('the file text reads back as the level', () => {
  const l = sampleLevel();
  expect(readLevel(JSON.parse(levelText(l)))).toEqual(l);
  expect(readLevel(JSON.parse(levelText({ ...l, things: [] }))).things).toEqual([]);
});

test('a first visit starts with a sample and an empty level, and work is kept', () => {
  const s = memory(), store = new BrowserStore(false, s);
  expect(store.load().levels.map((l) => l.name)).toEqual(['My first level', 'Terrace Trail']);
  store.save([newLevel('A', 8), newLevel('B', 8)], 1, []);
  expect(store.load()).toEqual({ levels: [newLevel('A', 8), newLevel('B', 8)], open: 1, stamps: [], tags: [undefined, undefined] });
});

test('a level that can not be read is skipped and backed up, not lost', () => {
  const s = memory(), store = new BrowserStore(false, s);
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  store.save([newLevel('A', 8)], 0, []);
  const broken = JSON.parse(s.m.get('crazy-squad/editor')!);
  broken.levels.unshift({ format: 9 });
  s.m.set('crazy-squad/editor', JSON.stringify(broken));
  expect(store.load().levels.map((l) => l.name)).toEqual(['A']);
  expect(s.m.get('crazy-squad/editor/backup')).toContain('"format":9');
  quiet.mockRestore();
});

test('saved areas are kept beside the levels, and work saved before there were any still opens', () => {
  const s = memory(), store = new BrowserStore(false, s), camp = take(sampleLevel(), { x: 2, y: 2, w: 4, h: 3 }, 'Camp');
  store.save([newLevel('A', 8)], 0, []);
  expect(s.m.get('crazy-squad/editor')).not.toContain('stamps');
  expect(store.load().stamps).toEqual([]);
  store.save([newLevel('A', 8)], 0, [camp]);
  expect(store.load().stamps).toEqual([readStamp(writeStamp(camp))]);
});

test('levels that are not open are saved packed, and one that changes meanwhile is not saved as it was', async () => {
  const s = memory(), store = new BrowserStore(false, s), kept = () => JSON.parse(s.m.get('crazy-squad/editor')!).levels as object[], A = newLevel('A', 40), B = newLevel('B', 40);
  const packed = () => new Promise<void>((go) => { store.onPacked = go; });
  let wait = packed();
  store.save([A, B], 1, []);
  expect(kept().map((l) => 'packed' in l)).toEqual([false, false]); // at once, as it is
  await wait, store.save([A, B], 1, []);
  expect(kept().map((l) => 'packed' in l)).toEqual([true, false]);
  expect(store.load().levels).toEqual([A, B]);
  // What was loaded packed is not packed again, and opens like any other.
  const next = new BrowserStore(false, s, { pack: () => { throw new Error('no need'); }, unpack: async () => '' }), { levels } = next.load();
  next.save(levels, 1, []);
  expect(kept().map((l) => 'packed' in l)).toEqual([true, false]);
  // Closed, being packed, and opened and changed before that is done.
  store.save([A, B], 0, []), store.save([A, B], 1, []);
  store.save([A, B], 0, []), (A.name = 'A2'), store.save([A, B], 1, []);
  wait = packed(), await wait, store.save([A, B], 1, []);
  expect(store.load().levels.map((l) => l.name)).toEqual(['A2', 'B']);
});
