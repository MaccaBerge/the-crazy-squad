import { describe, expect, it } from 'vitest';
import { moveOnGrid, passable, project, screenToWorldDir, sortKey, STEP, surfaceZ, unproject, worldToScreenDir, type IsoGrid, type IsoTile } from './iso';
import { TILE } from './constants';

/** A grid from rows of characters: a digit is a flat tile at that height, ~ water, ^ < > v a ramp up from height 0. */
function grid(rows: string[]): IsoGrid {
  const tiles: IsoTile[] = rows.join('').split('').map((c) => {
    if (c === '~') return { h: 0, ground: 'water', water: true };
    const ramp = ({ '^': 'N', v: 'S', '<': 'W', '>': 'E' } as const)[c as '^'];
    return ramp ? { h: 0, ground: 'stairs', ramp } : { h: Number(c), ground: 'grass' };
  });
  return { w: rows[0].length, h: rows.length, tiles };
}

const mid = (t: number) => t * TILE + TILE / 2;

describe('projection', () => {
  it('draws a tile as a 32×16 diamond', () => {
    expect(project(TILE, 0)).toEqual({ x: 16, y: 8 });
    expect(project(0, TILE)).toEqual({ x: -16, y: 8 });
    expect(project(TILE, TILE)).toEqual({ x: 0, y: 16 });
  });

  it('lifts by height', () => expect(project(0, 0, STEP)).toEqual({ x: 0, y: -STEP }));

  it('unprojects back', () => {
    const p = project(37, 81, 16);
    expect(unproject(p.x, p.y, 16)).toEqual({ x: 37, y: 81 });
  });
});

describe('screen-relative movement', () => {
  it('up on screen moves up on screen, at full length', () => {
    const w = screenToWorldDir({ x: 0, y: -1 });
    expect(Math.hypot(w.x, w.y)).toBeCloseTo(1);
    const s = worldToScreenDir(w);
    expect(s.x).toBeCloseTo(0);
    expect(s.y).toBeLessThan(0);
  });

  it('right on screen moves right on screen', () => {
    const s = worldToScreenDir(screenToWorldDir({ x: 1, y: 0 }));
    expect(s.x).toBeGreaterThan(0);
    expect(s.y).toBeCloseTo(0);
  });

  it('up-right runs along a tile edge', () => {
    const w = screenToWorldDir({ x: 1, y: -1 });
    expect(w.x).toBeCloseTo(0);
    expect(w.y).toBeLessThan(0);
  });

  it('keeps a half push half', () => {
    const w = screenToWorldDir({ x: 0.5, y: 0 });
    expect(Math.hypot(w.x, w.y)).toBeCloseTo(0.5);
  });

  it('no input, no move', () => expect(screenToWorldDir({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 }));
});

describe('draw order', () => {
  const block = (tx: number, ty: number, level: number) => sortKey(mid(tx), mid(ty), level * STEP);

  it('a character behind a block draws first', () => expect(sortKey(mid(2), mid(3), 0)).toBeLessThan(block(3, 3, 1)));
  it('a character in front of a tall block draws after every part of it', () => {
    expect(sortKey(4 * TILE + 3, mid(3), 0)).toBeGreaterThan(block(3, 3, 0));
    expect(sortKey(4 * TILE + 3, mid(3), 0)).toBeGreaterThan(block(3, 3, 1));
    expect(sortKey(mid(3), 4 * TILE + 3, 0)).toBeGreaterThan(block(3, 3, 2));
  });
  it('a character standing on a block draws after it, even at its back corner', () => {
    expect(sortKey(3 * TILE, 3 * TILE, 2 * STEP)).toBeGreaterThan(block(3, 3, 1));
  });
  it('a higher block in one column draws after a lower one', () => expect(block(3, 3, 1)).toBeGreaterThan(block(3, 3, 0)));
  it('in one tile, the nearer of two characters draws last', () => expect(sortKey(50, 52, 0)).toBeGreaterThan(sortKey(49, 50, 0)));
});

describe('walking on heights', () => {
  const g = grid([
    '0000',
    '0^11',
    '0011',
    '00~0',
  ]);

  it('walks on one level', () => expect(passable(g, 0, 0, 1, 0)).toBe(true));
  it("can't walk up a cliff", () => expect(passable(g, 1, 2, 2, 2)).toBe(false));
  it("can't walk into water", () => expect(passable(g, 1, 3, 2, 3)).toBe(false));
  it('climbs stairs from their low end to their high end', () => {
    expect(passable(g, 1, 2, 1, 1)).toBe(true); // onto the stairs from the south, at level 0
    expect(passable(g, 1, 1, 1, 0)).toBe(false); // the top of the stairs is level 1, the tile north is level 0
  });
  it("can't step onto stairs from the side", () => expect(passable(g, 0, 1, 1, 1)).toBe(false));

  it('the surface rises along the stairs', () => {
    expect(surfaceZ(g, mid(1), 2 * TILE - 0.01)).toBeCloseTo(0, 1);
    expect(surfaceZ(g, mid(1), TILE)).toBeCloseTo(STEP);
    expect(surfaceZ(g, mid(2), mid(1))).toBe(STEP);
  });

  it('slides along a cliff instead of stopping', () => {
    const p = moveOnGrid(g, { x: mid(1), y: mid(2) }, 6, 3, 4);
    expect(p.x).toBe(mid(1)); // the level-1 cliff to the east blocks
    expect(p.y).toBe(mid(2) + 3);
  });

  it('gets onto the plateau by the stairs', () => {
    const g2 = grid(['11', '>1']);
    let p = { x: mid(0), y: mid(1) };
    for (let i = 0; i < 10; i++) p = moveOnGrid(g2, p, 2, 0, 4);
    expect(Math.floor(p.x / TILE)).toBe(1);
  });

  it("doesn't cut a cliff's corner diagonally", () => {
    const g3 = grid(['01', '10']);
    const p = moveOnGrid(g3, { x: TILE - 5, y: TILE - 5 }, 2, 2, 4);
    expect(Math.floor((p.x + 4) / TILE) + Math.floor((p.y + 4) / TILE)).toBe(0);
  });
});
