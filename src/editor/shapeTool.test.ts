import { describe, expect, it } from 'vitest';
import { readCard } from '../library/card';
import type { Box, Drawn, Solid } from '../library/shapes';
import { asPoints, cursorOf, dragged, fitTo, gripAt, made, READY, rounded, shifted, without, type Ready } from './shapeTool';

const box: Box = [-1, -1, 1, 1], area: Drawn = { points: [[-1, -1], [1, -1], [1, 1], [-1, 1]] };
describe('working on shapes', () => {
  it('finds corners, sides and the middle of the one that is picked', () => {
    expect(gripAt([box], 0, [1, 1], 4)).toEqual({ on: 'corner', i: 0, x: 2, y: 3 });
    expect(gripAt([box], 0, [1, 0.05], 4)).toEqual({ on: 'side', i: 0, k: 2 });
    expect(gripAt([box], 0, [0.2, 0.3], 4)).toEqual({ on: 'body', i: 0 });
    expect(gripAt([box], 0, [3, 3], 4)).toBeUndefined();
    expect(gripAt([box, [2, 2, 3, 3]], 0, [2.1, 2.1], 4)).toEqual({ on: 'body', i: 1 });
  });
  it('finds the points of a drawn one, and where a new one goes', () => {
    expect(gripAt([area], 0, [1, -1], 4)).toEqual({ on: 'point', i: 0, n: 1 });
    expect(gripAt([area], 0, [-1, 0], 4)).toMatchObject({ on: 'line', n: 3 }); // the side that closes it
    const g = gripAt([area], 0, [0, -1], 4)!, next = dragged(area, g, [0, -1], [0, -2]) as Drawn;
    expect(next.points).toEqual([[-1, -1], [0, -2], [1, -1], [1, 1], [-1, 1]]);
  });
  it('resizes, and never turns it inside out', () => {
    expect(dragged(box, { on: 'corner', i: 0, x: 2, y: 3 }, [1, 1], [2, 1.5])).toEqual([-1, -1, 2, 1.5]);
    expect(dragged(box, { on: 'side', i: 0, k: 0 }, [-1, 0], [3, 2])).toEqual([0.8, -1, 1, 1]);
    expect(dragged({ round: box }, { on: 'side', i: 0, k: 3 }, [0, 1], [0, 1.3], 'even')).toEqual({ round: [-1, -1, 1, 1.5] });
  });
  it('goes in finer steps when that is asked for', () => {
    expect(dragged(box, { on: 'body', i: 0 }, [0, 0], [0.03, 0])).toEqual(box);
    expect(dragged(box, { on: 'body', i: 0 }, [0, 0], [0.03, 0], 'fine')).toEqual([-0.97, -1, 1.03, 1]);
    expect((dragged(area, { on: 'point', i: 0, n: 0 }, [0, 0], [0.01, 0.02], 'fine') as Drawn).points[0]).toEqual([-0.99, -0.98]);
  });
  it('stays within reach of the foot', () => {
    expect(shifted(box, [9, 0])).toEqual([2, -1, 4, 1]);
    expect((shifted(area, [0, -9]) as Drawn).points[0]).toEqual([-1, -4]);
  });
  it('shows a pointer for each, also when the picture is flipped', () => {
    expect(cursorOf({ on: 'corner', i: 0, x: 0, y: 1 }, false)).toBe('ns-resize');
    expect(cursorOf({ on: 'corner', i: 0, x: 2, y: 1 }, false)).toBe('ew-resize');
    expect([false, true].map((f) => cursorOf({ on: 'side', i: 0, k: 0 }, f))).toEqual(['nwse-resize', 'nesw-resize']);
  });
  it('makes points of a block or a round, and rounds or takes away one', () => {
    expect(asPoints(box)).toEqual(area);
    expect(asPoints({ round: box }).points.every((p) => p[2] === 1)).toBe(true);
    expect(rounded(rounded(area, 1), 1)).toEqual(area);
    expect(without(area, 0).points).toHaveLength(3);
  });
  it('has ready-made ones that a description can have, alone or beside another', () => {
    for (const k of Object.keys(READY) as Ready[]) {
      const solid: Solid[] = [made(k, []), made(k, [box])];
      expect(readCard({ format: 1, id: 'a', name: 'A', group: 'prop', frame: [32, 32], foot: [16, 30], solid }).wrong).toEqual([]);
    }
  });
  it('fits a round to where the drawing meets the ground', () => {
    const w = 40, h = 40, px = new Uint8Array(w * h * 4), dot = (x: number, y: number) => { px[(y * w + x) * 4 + 3] = 255; };
    for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) dot(x, y); // a crown
    for (let y = 20; y < 36; y++) for (let x = 14; x < 26; x++) dot(x, y); // on a trunk
    const { round } = fitTo({ w, h, px }, w, [20, 33]) as { round: Box };
    expect(round[2] - round[0]).toBeCloseTo(0.5, 0);
    expect(Math.abs(round[0] + round[2])).toBeLessThan(0.3);
  });
});
