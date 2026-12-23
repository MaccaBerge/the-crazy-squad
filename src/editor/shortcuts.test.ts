import { expect, test } from 'vitest';
import { caps, COMMANDS, give, GROUPS, inGroup, keysNow, pressed, readChanges, taken, usual, whose, writeChanges, written } from './shortcuts';
import { TOOLS } from './tools';

const press = (key: string, code = '', held = '') => pressed({ key, code, metaKey: held.includes('m'), ctrlKey: held.includes('c'), altKey: held.includes('a'), shiftKey: held.includes('s'), getModifierState: () => held.includes('g') });

test('every tool has a number, no usual key is used twice, and none is one that can not be chosen', () => {
  expect(TOOLS.map((t) => usual(`tool-${t.id}`)[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const all = COMMANDS.flatMap(usual);
  expect(new Set(all).size).toBe(all.length);
  expect(all.filter(taken)).toEqual([]);
  expect(GROUPS.flatMap(inGroup).sort()).toEqual([...COMMANDS].sort());
});

test('letters and named keys count what is held with them', () => {
  expect(press('z', 'KeyZ', 'm')).toBe('mod+z');
  expect(press('Z', 'KeyZ', 'cs')).toBe('mod+shift+z');
  expect(press('A', 'KeyA')).toBe('a'); // caps lock
  expect(press('å', 'KeyA', 'a')).toBe('alt+a');
  expect(press('ø', 'Semicolon')).toBe('ø');
  expect(press('ф', 'KeyA')).toBe('a');
  expect(press('Enter', 'Enter', 's')).toBe('shift+Enter');
  expect([press('Shift', 'ShiftLeft', 's'), press('Meta', 'MetaLeft', 'm')]).toEqual([undefined, undefined]);
});

test('a sign is the same on an American and a Norwegian keyboard', () => {
  expect([press('/', 'Slash'), press('/', 'Digit7', 's')]).toEqual(['/', '/']);
  expect([press('[', 'BracketLeft'), press('[', 'Digit8', 'a'), press('[', 'Digit8', 'cag')]).toEqual(['[', '[', '[']);
  expect([press('#', 'Digit3', 's'), press('+', 'Equal', 's'), press('+', 'Minus')]).toEqual(['#', '+', '+']);
  expect(press('™', 'Digit2', 'a')).toBe('alt+2');
  expect(press(',', 'Comma', 'm')).toBe('mod+,');
});

test('keys are written the way the computer writes them', () => {
  expect([written('mod+shift+z', true), written('mod+shift+z', false)]).toEqual(['⇧⌘Z', 'Ctrl + Shift + Z']);
  expect([written('+', true), written('mod++', true), written('Enter', true), written('Enter', false)]).toEqual(['+', '⌘+', 'Return', 'Enter']);
  expect([caps('mod+alt+shift++', true), caps('mod+k', false)]).toEqual([['⌥', '⇧', '⌘', '+'], ['Ctrl', 'K']]);
});

test('keys that do something everywhere can not be chosen', () => {
  for (const k of ['Escape', 'Space', 'shift+ArrowUp', 'mod+q', 'mod+w', 'mod+shift+t']) expect(taken(k), k).toBeTruthy();
  for (const k of ['q', 'shift+w', '+', 'mod++', 'alt+q', 'F5', 'Enter']) expect(taken(k), k).toBeUndefined();
});

test('chosen keys are taken from the shortcut that had them, and come back', () => {
  let c = give({}, 'grid', ['m']);
  expect([whose('m', c), keysNow(c).map, keysNow(c).grid, whose('#', c)]).toEqual(['grid', [], ['m'], undefined]);
  c = give(c, 'light', ['m', 'l']); // from one that was changed itself
  expect([keysNow(c).grid, keysNow(c).light]).toEqual([[], ['m', 'l']]);
  c = give(c, 'light', usual('light'));
  expect([keysNow(c).map, c]).toEqual([['m'], { grid: [] }]);
  expect(give(c, 'grid', usual('grid'))).toEqual({});
  expect(keysNow(give(give({}, 'grid', ['m']), 'map', usual('map'))).map).toEqual(['m']);
});

test('changes are kept, and a broken file is no trouble', () => {
  let text: string | null = null;
  const storage = { getItem: () => text, setItem: (_: string, t: string) => { text = t; } };
  expect(readChanges(storage)).toEqual({});
  writeChanges(storage, { grid: ['m'], remove: [] });
  expect(readChanges(storage)).toEqual({ grid: ['m'], remove: [] });
  text = '{"gone":["q"],"grid":["x",4,"Escape"],"light":["x"],"map":"m"}';
  expect(readChanges(storage)).toEqual({ grid: ['x'], light: [] });
  for (const bad of ['{', 'null', '[]', '3']) { text = bad; expect(readChanges(storage)).toEqual({}); }
});
