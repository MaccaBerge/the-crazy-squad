import { expect, test } from 'vitest';
import { hintHtml, parts } from './hint';
import { allOf, chipsOf, latelyOf, shown, used } from './palette';
import { hintOf, lower, type Lines } from './tools';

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
  const said = (grid?: Lines) => parts(hintOf('build', false, 'painterly', '', 'Lantern', grid)).slice(1, -1), text = hintOf('build', false, 'painterly', '', 'Lantern');
  expect(parts(text)).toEqual([{ text: 'Click the level to place the lantern' }, { key: 'Esc', text: 'stops' }]);
  expect(said({ loose: true, on: false, key: 'N' })).toEqual([{ key: 'N', text: 'turns snap on' }, { key: '⇧', text: 'snaps this one' }]);
  expect(said({ loose: true, on: true, key: '' })).toEqual([{ key: '⇧', text: 'places it freely' }]);
  expect(said({ loose: false, on: true, key: 'N' })).toEqual([{ text: 'Always on the grid' }]);
  expect(parts(hintOf('build', false, 'painterly', '', 'Tent', undefined, 'R'))[1]).toEqual({ key: 'R', text: 'flips it' });
  expect(parts('⇧ drag copies|Enter: plants it|Drag to paint')).toEqual([{ key: '⇧ drag', text: 'copies' }, { key: 'Enter', text: 'plants it' }, { text: 'Drag to paint' }]);
  expect(hintHtml('<b>')).toBe('<span>&#60;b&#62;</span>');
});
