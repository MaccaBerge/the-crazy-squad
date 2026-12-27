import { expect, test } from 'vitest';
import type { Thing } from '../world/levelFile';
import type { Item } from './picture';
import { meant, rim, thingUnder, type Solid } from './under';

// Pictures as text: # is drawn, a dot is see-through.
const solid: Solid = ({ img }, u, v) => (img as unknown as string[])[v][u] === '#';
const item = (rows: string[], x: number, y: number, more: Partial<Item>): Item => ({ cut: { img: rows as never, x: 0, y: 0, w: rows[0].length, h: rows.length }, x, y, ox: 0, oy: 0, scale: 1, depth: 0, ...more });
const tree = { kind: 'spruce', x: 0, y: 0 } as Thing, dog = { kind: 'bruiser', x: 0, y: 0 } as Thing;
const at = (items: Item[], x: number, y: number, past = false) => thingUnder(items, { x: x + 0.5, y: y + 0.5 }, past, solid);
const TREE = ['###......', '###......', '###......', '#########'];

test('a thing is hit where it is drawn, and the ground where that shows', () => {
  const items = [item(TREE, 0, 0, { thing: tree })];
  expect(at(items, 1, 1)).toBe(tree);
  expect(at(items, 7, 0)).toBeUndefined();
  expect(at(items, 20, 20)).toBeUndefined();
});

test('a flipped picture is hit where it is drawn', () => {
  const items = [item(TREE, 9, 0, { thing: tree, flip: true })];
  expect([at(items, 7, 0), at(items, 1, 0)]).toEqual([tree, undefined]);
});

test('a picture can lie beside the place it hangs from', () => {
  expect(at([item(['###'], 0, 0, { thing: tree, ox: -10 })], 11, 0)).toBe(tree);
  expect(at([item(['###'], 0, 0, { thing: tree, ox: -10, flip: true })], -12, 0)).toBe(tree);
});

test('a gap of a pixel still belongs to the thing', () => {
  expect(at([item(['##.##'], 0, 0, { thing: tree })], 2, 0)).toBe(tree);
  expect(at([item(['##...##'], 0, 0, { thing: tree })], 3, 0)).toBeUndefined();
});

test('the front-most is hit; a tool that works on dogs looks past plants', () => {
  const items = [item(['###'], 0, 0, { thing: dog }), item(['###'], 0, 0, { thing: tree })];
  expect([at(items, 1, 0), at(items, 1, 0, true)]).toEqual([tree, dog]);
});

test('land in front hides a thing; shadows and wild growth are never hit', () => {
  const block = ['####', '####', '####'];
  expect(at([item(block, 0, 0, { thing: dog }), item(block, 0, 0, { land: true })], 1, 1)).toBeUndefined();
  expect(at([item(block, 0, 0, { thing: dog }), item(block, 0, 0, {}), item(block, 0, 0, { thing: tree, alpha: 0.4 })], 1, 1)).toBe(dog);
});

test('the line goes round the outside, not into holes', () => {
  const rows = ['.......', '.......', '..###..', '..#.#..', '..###..', '.......', '.......'], out = rim(Uint8Array.from(rows.join('').replace(/\./g, '0').replace(/#/g, '1')), 7, 7, 1, 1);
  expect(Array.from({ length: 7 }, (_, y) => [...out.slice(y * 7, y * 7 + 7)].join(''))).toEqual(['0022200', '0211120', '2100012', '2100012', '2100012', '0211120', '0022200']);
});

test('what is meant need not be hit exactly, and what counts as further away gives way', () => {
  const fern = { kind: 'fern', x: 0, y: 0 } as Thing, items = [item(TREE, 0, 0, { thing: tree }), item(['##'], 16, 0, { thing: fern })];
  const mean = (x: number, y: number, cost: (t: Thing) => number | undefined = () => 0) => meant(items, { x: x + 0.5, y: y + 0.5 }, 1, cost, solid);
  expect([mean(1, 1), mean(17, 0), mean(6, 1), mean(60, 0)]).toEqual([tree, fern, tree, undefined]);
  expect(mean(12, 0)).toBe(fern);
  expect(mean(12, 2, (t) => (t === fern ? 11 : 0))).toBe(tree);
  expect(mean(17, 0, (t) => (t === fern ? undefined : 0))).toBe(tree);
});
