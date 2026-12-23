import { expect, test } from 'vitest';
import { hintHtml, parts } from './hint';
import { allOf, chipsOf, latelyOf, shown, used } from './palette';
import { hintOf, lower } from './tools';

test('a kind shows only what is of it, and everything has the tool it belongs to', () => {
  const nature = allOf('single', false, 'painterly');
  expect(shown(nature, 'single', 'painterly', 'All', '')).toEqual(nature);
  const trees = shown(nature, 'single', 'painterly', 'Trees', '');
  expect(trees).toContain('twilight-spruce');
  expect(trees.length).toBeLessThan(nature.length);
  expect(chipsOf('lantern')).toEqual(['Lamps']);
  expect(chipsOf('stairs')).toEqual(['Ways']);
});

test('search goes through all kinds, and a general word finds the whole kind', () => {
  const build = allOf('build', false, 'painterly');
  expect(shown(build, 'build', 'painterly', 'Ways', 'lamp')).toEqual(expect.arrayContaining(['lantern', 'campfire']));
  expect(shown(build, 'build', 'painterly', 'All', 'spruce')).toEqual([]); // that is Nature
});

test('what was used last comes first, once', () => {
  const l = used(used(used([], 'bridge'), 'lantern'), 'bridge');
  expect(l).toEqual(['bridge', 'lantern']);
  expect(latelyOf(['twilight-spruce', ...l], allOf('build', false, 'painterly'))).toEqual(['bridge', 'lantern']);
});

test('the hint says what a click places, with its keys apart', () => {
  expect(lower('Old oak') + lower('K9 cop')).toBe('old oakK9 cop');
  const text = hintOf('build', false, 'painterly', '', 'Lantern');
  expect(parts(text)).toEqual([{ text: 'Click the level to place the lantern' }, { key: '⇧', text: 'lines up with the grid' }, { key: 'Esc', text: 'stops' }]);
  expect(parts('⇧ drag copies|Enter: plants it|Drag to paint')).toEqual([{ key: '⇧ drag', text: 'copies' }, { key: 'Enter', text: 'plants it' }, { text: 'Drag to paint' }]);
  expect(hintHtml('<b>')).toBe('<span>&#60;b&#62;</span>');
});
