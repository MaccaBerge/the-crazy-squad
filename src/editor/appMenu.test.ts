import { expect, test } from 'vitest';
import { appMenu, menuKeys, type MenuItem, type MenuState } from './appMenu';
import { COMMANDS, usual } from './shortcuts';
import { TOOLS } from './tools';

const level: MenuState = { changes: {}, front: 'level', levels: ['One', 'Two'], open: 1, tool: 'land', tools: TOOLS, indoors: false, frozen: false, joinable: true, shared: false, map: true, special: false, grid: false, light: false, hear: false, numbers: false, snap: false, views: [['way', 'Where the squad can walk'], ['height', 'Heights']] };
type Row = Extract<MenuItem, { id: unknown }>;
const rows = (s: MenuState) => { const all = (list: MenuItem[]): Row[] => list.flatMap((i) => (i === '-' ? [] : 'items' in i ? all(i.items) : 'id' in i ? [i] : [])); return appMenu(s).flatMap((m) => all(m.items)); };
const row = (id: string, s = level) => rows(s).find((r) => r.id === id)!;

test('keys are written as the app takes them', () => {
  expect(['mod+s', 'mod+shift+z', 'p', 'Enter', '+', 'mod++', 'mod+,', 'alt+a', 'F5'].map(menuKeys)).toEqual(['CommandOrControl+S', 'CommandOrControl+Shift+Z', 'P', 'Return', 'Plus', 'CommandOrControl+Plus', 'CommandOrControl+,', 'Alt+A', 'F5']);
  expect(['[', 'ø', 'PageUp', 'mod+shift+['].map(menuKeys)).toEqual([undefined, undefined, undefined, undefined]);
});

test('Save is in the File menu, and the menus show the keys that were chosen', () => {
  expect(appMenu(level).find((m) => m.name === 'File')!.items).toContainEqual({ id: 'save', name: 'Save', keys: 'CommandOrControl+S' });
  expect(row('find').keys).toBe('CommandOrControl+K'); // rather than /
  const changed = { ...level, changes: { play: ['mod+p'], save: [] } };
  expect(row('play', changed).keys).toBe('CommandOrControl+P');
  expect(row('save', changed).keys).toBeUndefined();
});

test('nothing is there twice, and no two show the same keys', () => {
  const all = rows(level), keys = all.flatMap((r) => r.keys ?? []);
  expect(new Set(all.map((r) => r.id)).size).toBe(all.length);
  expect(new Set(keys).size).toBe(keys.length);
  expect(COMMANDS.flatMap(usual).length).toBeGreaterThan(keys.length);
});

test('a tick says how things are, and what can not be done now is grey', () => {
  expect([row('open:1').on, row('open:0').on, row('tool-land').on, row('map').on, row('grid').on]).toEqual([true, false, true, true, false]);
  expect(rows(level).filter((r) => r.off).map((r) => r.id)).toEqual(['stop']);
  expect(rows({ ...level, front: 'game' }).filter((r) => !r.off).map((r) => r.id)).toEqual(['save', 'stop', 'report']);
  expect(rows({ ...level, front: 'window' }).filter((r) => !r.off)).toEqual([]);
  expect(row('undo', { ...level, front: 'library' }).off).toBeUndefined();
  expect(row('play', { ...level, front: 'library' }).off).toBe(true);
  expect([row('height', { ...level, indoors: true }).off, row('over:height', { ...level, indoors: true }).off, row('over:way', { ...level, indoors: true }).off]).toEqual([true, true, undefined]);
});
