import { expect, test } from 'vitest';
import { banded, clicked, swept, towards, type Choice } from './listChoice';

const list = ['a', 'b', 'c', 'd', 'e'], plain = { shift: false, add: false }, shift = { shift: true, add: false }, add = { shift: false, add: true };
const has = (c: Choice) => [...(c.chosen ?? [])].sort().join('');
const at = (k: string): Choice => ({ at: k, from: k, ticking: false });

test('Shift and a click takes all between with both ends, and the other end stays where it was', () => {
  const far = clicked(list, at('b'), 'd', shift);
  expect(has(far)).toBe('bcd');
  expect(has(clicked(list, far, 'c', shift))).toBe('bc');
  expect(has(clicked(list, far, 'a', shift))).toBe('ab');
  expect(clicked(list, far, 'b', shift).chosen).toBeUndefined(); // one alone
});
test('⌘ takes one more or lets it go, and a plain click takes only that one', () => {
  const two = clicked(list, at('a'), 'c', add);
  expect(has(two)).toBe('ac');
  expect(clicked(list, two, 'c', add)).toMatchObject({ chosen: undefined, at: 'a' });
  expect(has(clicked(list, two, 'e', { shift: true, add: true }))).toBe('acde');
  expect(clicked(list, two, 'd', plain)).toMatchObject({ chosen: undefined, at: 'd' });
});
test('while they are ticked a click never lets go of the others', () => {
  const ticking: Choice = { chosen: new Set(['a']), at: 'a', from: 'a', ticking: true };
  expect(has(clicked(list, ticking, 'c', plain))).toBe('ac');
  expect(has(clicked(list, clicked(list, ticking, 'c', plain), 'e', shift))).toBe('acde');
  expect(clicked(list, ticking, 'a', plain).chosen!.size).toBe(0);
});
test('a stretch from one that is not in the list any more begins at the one that is clicked', () => {
  expect(clicked(list, at('gone'), 'c', shift)).toMatchObject({ chosen: undefined, at: 'c' });
});
test('a square replaces what was chosen, or adds to it', () => {
  expect(has(banded(at('a'), ['c', 'd'], false))).toBe('cd');
  expect(has(banded(at('a'), ['c', 'd'], true))).toBe('acd');
});
test('a drag over them ticks all from the first, lets go of those it goes back over, and takes ticks away when the first had one', () => {
  const ticking: Choice = { chosen: new Set(['e']), at: 'e', from: 'e', ticking: true };
  expect(has(swept(list, ticking, 'b', 'd'))).toBe('bcde');
  expect(has(swept(list, ticking, 'b', 'c'))).toBe('bce');
  expect(has(swept(list, ticking, 'b', 'a'))).toBe('abe');
  expect(has(swept(list, { ...ticking, chosen: new Set(list) }, 'd', 'b'))).toBe('ae');
});
test('the arrow keys go by where the pictures stand', () => {
  const spots = [[0, 0], [100, 0], [200, 0], [0, 100], [0, 240], [100, 240]].map(([left, top]) => ({ left, top }));
  expect(towards(spots, 1, 'ArrowDown')).toBe(3);
  expect(towards(spots, 3, 'ArrowDown')).toBe(4);
  expect(towards(spots, 5, 'ArrowUp')).toBe(3);
  expect(towards(spots, 0, 'ArrowUp')).toBe(0);
  expect(towards(spots, 2, 'ArrowRight')).toBe(3);
});
