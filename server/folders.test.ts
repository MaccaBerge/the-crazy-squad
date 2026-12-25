import { expect, test } from 'vitest';
import { back, noFolders, readFolders, readStep, stepped, stepsTo, type Folders, type FolderStep } from './folders';

const A = 'aaaaaaaa', B = 'bbbbbbbb', C = 'cccccccc', F = 'ffffffff', G = 'gggggggg';
const start: Folders = { list: [{ id: F, name: 'Forest', colour: 'green', levels: [A, B] }, { id: G, name: 'Hills', colour: 'blue', levels: [] }], loose: [C] };
const at = (f: Folders) => [...f.list.map((k) => `${k.name}: ${k.levels.map((l) => l[0]).join('')}`), f.loose.map((l) => l[0]).join('')];

test('levels and folders go where they are put, and nothing is lost', () => {
  const go = (...s: FolderStep[]) => at(stepped(start, s));
  expect(go({ do: 'put', level: C, folder: F, before: B })).toEqual(['Forest: acb', 'Hills: ', '']);
  expect(go({ do: 'put', level: A, folder: F })).toEqual(['Forest: ba', 'Hills: ', 'c']);
  expect(go({ do: 'order', id: G, before: F })).toEqual(['Hills: ', 'Forest: ab', 'c']);
  expect(go({ do: 'drop', id: F })).toEqual(['Hills: ', 'cab']);
  // What someone else removed meanwhile.
  expect(go({ do: 'drop', id: G }, { do: 'put', level: A, folder: G })).toEqual(['Forest: ab', 'c']);
  expect(go({ do: 'put', level: C, folder: F, before: 'zzzzzzzz' })).toEqual(['Forest: abc', 'Hills: ', '']);
  expect(at(start)).toEqual(['Forest: ab', 'Hills: ', 'c']);
});

test('every step can be taken back', () => {
  for (const s of [
    { do: 'put', level: A, folder: G }, { do: 'put', level: B, folder: '' }, { do: 'put', level: C, folder: F, before: A }, { do: 'order', id: F }, { do: 'order', id: G, before: F },
    { do: 'drop', id: F }, { do: 'folder', id: F, name: 'Wood', colour: 'pink' }, { do: 'folder', id: 'hhhhhhhh', name: 'New', colour: 'teal' },
  ] as FolderStep[]) expect(stepped(stepped(start, [s]), back(start, s)), JSON.stringify(s)).toEqual(start);
});

test('folders are read back as they were, and strange ones left out', () => {
  expect(stepped(noFolders(), stepsTo(start))).toEqual(start);
  expect(readFolders(JSON.parse(JSON.stringify(start)))).toEqual(start);
  for (const v of [null, 3, { list: [{ id: F, levels: [A] }, 1, null], loose: [1, '<b>'] }]) expect(readFolders(v)).toEqual(noFolders());
  for (const v of [null, { do: 'put', level: A }, { do: 'folder', id: F, name: ' ', colour: 'green' }, { do: 'folder', id: F, name: 'X', colour: 'red' }, { do: 'drop', id: '../x' }]) expect(readStep(v)).toBeUndefined();
});
