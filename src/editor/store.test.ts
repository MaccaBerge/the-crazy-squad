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
  expect(store.load()).toMatchObject({ levels: [newLevel('A', 8), newLevel('B', 8)], open: 1, stamps: [], tags: [undefined, undefined] });
});

test('a level that can not be read is skipped and backed up, not lost', () => {
  const s = memory(), store = new BrowserStore(false, s);
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  store.save([newLevel('A', 8)], 0, []);
  const good = s.m.get('crazy-squad/editor')!, spoil = (name: string) => { const d = JSON.parse(good); d.levels.unshift({ format: 99, name }), s.m.set('crazy-squad/editor', JSON.stringify(d)); };
  spoil('Mill');
  expect(store.load().levels.map((l) => l.name)).toEqual(['A']);
  expect(store.skipped).toEqual(['Mill']);
  // Opened again before anything was saved: it is told again, and not kept twice.
  store.load(), new BrowserStore(false, s).load();
  // Another one, later: the first is still there.
  spoil('Yard');
  const later = new BrowserStore(false, s);
  later.load();
  expect(later.skipped).toEqual(['Yard']);
  expect(new BrowserStore(false, s).lost.map((l) => [l.name, l.text])).toEqual([['Mill', '{"format":99,"name":"Mill"}'], ['Yard', '{"format":99,"name":"Yard"}']]);
  expect(later.lost.every((l) => Date.parse(l.at!) > 0)).toBe(true);
  expect([...s.m.keys()]).toEqual(['crazy-squad/editor', 'crazy-squad/editor/backup']); // the Mac app takes no other names
  quiet.mockRestore();
});

test('a backup from before they had dates is kept too, and nothing is said when all is well', () => {
  const s = memory(), store = new BrowserStore(false, s), quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  store.save([newLevel('A', 8)], 0, []), store.load();
  expect([store.skipped, store.lost]).toEqual([[], []]);
  s.m.set('crazy-squad/editor/backup', '{"levels":[{"format":99}],"open":0}');
  const d = JSON.parse(s.m.get('crazy-squad/editor')!);
  d.levels.push({ packed: 'AAAA' }), s.m.set('crazy-squad/editor', JSON.stringify(d));
  const next = new BrowserStore(false, s);
  next.load();
  expect(next.lost.map((l) => [l.name, l.text])).toEqual([['An earlier backup', '{"levels":[{"format":99}],"open":0}'], ['Without a name', '{"packed":"AAAA"}']]);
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

test('folders are saved with the levels, and a level that is only here keeps its name in them', () => {
  const s = memory(), store = new BrowserStore(false, s), folders = { base: { list: [], loose: [] }, turn: 0, steps: [{ do: 'folder' as const, id: 'folder-f', name: 'Forest', colour: 'green' as const }] };
  store.save([newLevel('A', 8), newLevel('B', 8)], 0, [], [undefined, { id: 'shared-b', version: 1 }], { ids: ['only-here', 'shared-b'], folders });
  expect(store.load().tidy).toEqual({ ids: ['only-here', 'shared-b'], folders });
  store.save([newLevel('A', 8)], 0, [], [{ id: 'shared-b', version: 1 }]); // by an editor from before folders
  expect(store.load().tidy).toEqual({ ids: ['shared-b'], folders: undefined });
});
