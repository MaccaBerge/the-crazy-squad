import { expect, it } from 'vitest';
import { clearBuilt, climbAt, place, setHeights } from '../editor/edit';
import { mirrored, take } from '../editor/area';
import { STEP, passable, surfaceZ, tileAt } from './iso';
import { newPainterly, readLevel, writeLevel } from './levelFile';
import { landOf } from './painterly/slabs';

const hill = (h: number) => { const l = newPainterly('x', 16); for (let y = 0; y < 5; y++) for (let x = 0; x < 16; x++) tileAt(l.grid, x, y)!.h = h; return l; };
const row = (l: ReturnType<typeof hill>, x: number, from: number, to: number) => Array.from({ length: to - from }, (_, i) => { const t = tileAt(l.grid, x, from + i)!; return `${t.h}${t.slope ?? (t.ramp ? 'stairs' : '')}`; });

it('stairs, steep slopes and gentle slopes climb a cliff of any height, and the squad walks all of it', () => {
  for (const [kind, tiles] of [['stairs', 3], ['slope', 3], ['gentle', 6]] as const) {
    const l = hill(3);
    expect(place(l, kind, 6, 5)).toBe(true);
    for (let y = 4; y < 5 + tiles; y++) expect(passable(l.grid, 6, y, 6, y + 1) && passable(l.grid, 6, y + 1, 6, y)).toBe(true);
    expect(passable(l.grid, 6, 5, 7, 5)).toBe(false); // no way off its side
    const at = (y: number) => surfaceZ(l.grid, 6.5 * 16, y * 16);
    for (let y = 5; y < 5 + tiles; y += 0.25) expect(at(y) - at(y + 0.25)).toBeCloseTo((3 * STEP) / tiles / 4); // even all the way
    // It is one thing: taken anywhere, all of it goes, and the land is as it was.
    expect(clearBuilt(l, 6, 6)).toBe(true);
    expect(row(l, 6, 4, 12)).toEqual(['3', '0', '0', '0', '0', '0', '0', '0']);
  }
});
it('a slope goes nowhere it would not reach the ground, and goes when its cliff does', () => {
  const l = hill(2);
  expect(climbAt(l.grid, 'gentle', 6, 5)?.length).toBe(4);
  tileAt(l.grid, 6, 7)!.h = 1;
  expect(climbAt(l.grid, 'gentle', 6, 5)).toBeUndefined();
  expect(climbAt(l.grid, 'slope', 6, 5)?.length).toBe(2);
  const one = hill(1);
  place(one, 'gentle', 4, 5), setHeights(one, [{ x: 4, y: 4 }], () => 0, 'auto');
  expect(one.grid.tiles.some((t) => t.ramp)).toBe(false);
});
it('is saved, read and mirrored as it is, and level land has nothing bent', () => {
  const l = hill(2), flat = landOf(l.grid);
  expect(flat.some((s) => s.bend || s.cut || s.mask)).toBe(false);
  place(l, 'gentle', 6, 5), place(l, 'slope', 9, 5), place(l, 'stairs', 12, 5);
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))).grid.tiles).toEqual(l.grid.tiles);
  const all = { x: 0, y: 0, w: 16, h: 16 };
  expect(mirrored(mirrored(take(l, all)))).toEqual(take(l, all));
  const land = landOf(l.grid);
  expect(land.filter((s) => s.bend)).toHaveLength(6);
  expect(land.some((s) => s.cut)).toBe(true);
});
