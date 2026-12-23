import { describe, expect, it } from 'vitest';
import { cardText, readCard, toFlora } from './card';
import { around, circlesIn, inside, lineOf, outlineOf, type Drawn, type Solid } from './shapes';

const base = { format: 1, id: 'pond', name: 'Pond', group: 'prop', frame: [64, 64], foot: [32, 50] };
const wrong = (solid: unknown) => readCard({ ...base, solid }).wrong.join(' ');
/** How far a spot in px is from the nearest circle's edge: under 0 is inside one. */
const gap = (s: Solid, x: number, y: number) => Math.min(...circlesIn(s).map(([a, b]) => Math.hypot(a - x, b - y))) - 5;

describe('shapes nobody walks through', () => {
  const pond: Solid = { round: [-2, -1, 2, 1] }, arch: Drawn = { points: [[-1.5, 1], [0, -1.5, 1], [1.5, 1]], wide: 0.3 }, bean: Drawn = { points: [[-2, -1, 1], [2, -1.5, 1], [1, 1.5, 1], [0, 0, 1]] };
  it('reads them, and writes them the same', () => {
    const { card, wrong } = readCard({ ...base, solid: [pond, arch, bean, [0, 0, 1, 1]] });
    expect(wrong).toEqual([]);
    expect(card!.solid).toEqual([pond, arch, bean, [0, 0, 1, 1]]);
    expect(readCard(JSON.parse(cardText(card!))).card).toEqual(card);
  });
  it('says what is wrong with them', () => {
    expect(wrong([{ round: [0, 0, 9, 1] }])).toContain('from -4 to 4');
    expect(wrong([{ points: [[0, 0], [1, 1]] }])).toContain('3 to 24 points');
    expect(wrong([{ points: [[0, 0], [1, 1]], wide: 9 }])).toContain('"wide"');
    expect(wrong([{ points: [[0, 0], [1, 0], [2, 0]] }])).toContain('on top of each other');
    expect(wrong([{ points: [[0, 0], [1, 0], [2, 3, 2]] }])).toContain('a 1 after them');
  });
  it('fills them without gaps, and hardly outside', () => {
    for (const s of [pond, bean, { points: [[-3, -3], [3, -3], [3, 3]] } as Drawn]) {
      const edge = outlineOf(s).map(([x, y]) => [x * 16, y * 16] as const), [l, t, r, b] = around([s]).map((n) => n * 16);
      for (let y = t; y < b; y += 3) for (let x = l; x < r; x += 3) if (inside(edge, [x, y])) expect(gap(s, x, y)).toBeLessThan(3.5);
      for (const [x, y] of circlesIn(s)) expect(inside(edge, [x, y])).toBe(true);
    }
  });
  it('leaves the room open behind a bent wall, and nobody gets through the wall', () => {
    expect(gap(arch, 0, 0)).toBeGreaterThan(8);
    for (const [x, y] of lineOf(arch)) expect(gap(arch, x * 16, y * 16)).toBeLessThan(-1);
  });
  it('bends through rounded points only', () => {
    expect(lineOf({ points: [[0, 0], [1, 0], [1, 1]] })).toHaveLength(3);
    const line = lineOf(arch);
    expect(line.length).toBeGreaterThan(10);
    expect(line).toContainEqual([0, -1.5]);
  });
  it('is fast enough to follow the pointer, and light enough for a level', () => {
    const big: Solid = { round: [-4, -4, 4, 4] }, from = performance.now();
    expect(circlesIn(big).length).toBeLessThan(420);
    expect(performance.now() - from).toBeLessThan(100);
    expect(toFlora(readCard({ ...base, solid: [{ round: [-0.3, -0.3, 0.3, 0.3] }] }).card!).collision).toHaveLength(1);
  });
});
