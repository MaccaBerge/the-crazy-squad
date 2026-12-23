import { describe, expect, it } from 'vitest';
import { paint } from '../editor/edit';
import { stamp, take } from '../editor/area';
import { tileAt } from './iso';
import { newLevel, readLevel, writeLevel } from './levelFile';
import { give } from './valleyNature';
import { cornersOf, FIELD, isBare, paintGround, PIECE } from './twilight';

const level = () => { const l = newLevel('t', 16); l.look = 'twilight'; return l; };
const field = Uint8ClampedArray.from({ length: FIELD * FIELD * 6 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4 / FIELD / FIELD) + 1) * 30));
const tile = (l: ReturnType<typeof level>, x: number, y: number) => { const out = new Uint8ClampedArray(PIECE.w * PIECE.h * 4); paintGround(field, cornersOf(l.grid, x, y), x, y, out, 0, PIECE.w); return out; };

describe('twilight ground', () => {
  it('saves its kinds of ground in a format older editors refuse', () => {
    const l = level();
    for (const [i, g] of (['deep', 'earth', 'rock', 'wet', 'path'] as const).entries()) paint(l, [{ x: 3 + i, y: 4 }], g, 'auto');
    const file = JSON.parse(JSON.stringify(writeLevel(l)));
    expect(file.format).toBe(10);
    expect(file.floor[4]).toBe('...derw.........');
    expect(writeLevel(readLevel(file))).toEqual(file);
    expect(writeLevel(newLevel('old', 16)).format).toBe(1);
  });

  it('earth is a path on the other looks, and grass takes everything away', () => {
    const l = level();
    paint(l, [{ x: 5, y: 5 }], 'earth', 'auto');
    expect(tileAt(l.grid, 5, 5)).toMatchObject({ floor: 'earth', path: true });
    paint(l, [{ x: 5, y: 5 }], 'rock', 'auto');
    expect(tileAt(l.grid, 5, 5)!.path).toBeUndefined();
    paint(l, [{ x: 5, y: 5 }], 'grass', 'auto');
    expect(tileAt(l.grid, 5, 5)!.floor).toBeUndefined();
  });

  it('small plants keep off bare ground', () => {
    const l = level();
    paint(l, [5, 6].flatMap((x) => [5, 6].map((y) => ({ x, y }))), 'earth', 'auto');
    expect(isBare(l.grid, 5, 5)).toBe(true);
    expect(isBare(l.grid, 9, 9)).toBe(false);
  });

  it('covers the whole tile, with no gap to the next', () => {
    const l = level(), covered = new Uint8Array(PIECE.w * PIECE.h);
    // Four neighbours laid round one tile's bounding box fill it exactly once.
    const one = tile(l, 5, 5);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) for (const [dx, dy] of [[0, 0], [-32, -16], [32, -16], [-32, 16], [32, 16]]) {
      const u = x - dx, v = y - dy;
      if (u >= 0 && v >= 0 && u < 64 && v < 32 && one[(v * 64 + u) * 4 + 3]) covered[y * 64 + x]++;
    }
    expect(covered.every((n) => n === 1)).toBe(true);
  });

  it('shows only the kinds on its corners, and the lines between them', () => {
    const l = level();
    expect(new Set(tile(l, 8, 8).filter((_, i) => i % 4 === 0))).toEqual(new Set([0, 30]));
    paint(l, [{ x: 8, y: 8 }], 'rock', 'auto');
    expect([...tile(l, 8, 8)]).toContain(150);
  });

  it('comes along when an area is copied', () => {
    const l = level();
    paint(l, [4, 5, 6].flatMap((x) => [4, 5, 6].map((y) => ({ x, y }))), 'wet', 'auto');
    const s = take(l, { x: 3, y: 3, w: 4, h: 4 }, 'pond');
    stamp(l, s, { x: 9, y: 9, w: 4, h: 4 }, true);
    expect(tileAt(l.grid, 11, 11)!.floor).toBe('wet');
  });
});

it('a big bush moves no further in the wind than a small one', () => {
  const top = (height: number) => give(height) * height;
  expect(top(90)).toBeCloseTo(top(40));
  expect(give(32)).toBe(0.44);
  expect(give(192)).toBe(0.12);
});
