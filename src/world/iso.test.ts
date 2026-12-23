import { isoTestLevel } from './isoTestLevel';
import { SQUAD } from '../characters';
import { describe, expect, it } from 'vitest';
import { alignCrossing, fitsFeet, glideFeet, moveFeet, passable, project, screenToWorldDir, sortKey, stairPace, STEP, surfaceZ, unproject, worldToScreenDir, type IsoGrid, type IsoTile } from './iso';
import { TILE } from './constants';
import type { Vec } from '../movement';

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
    const p = moveFeet(g, { x: mid(1), y: mid(2) }, 6, 3, { w: 8, h: 6 });
    expect(p.x).toBe(2 * TILE - 4); // the level-1 cliff to the east blocks
    expect(p.y).toBe(mid(2) + 3);
  });

  it('gets onto the plateau by the stairs', () => {
    const g2 = grid(['11', '>1']);
    let p = { x: mid(0), y: mid(1) };
    for (let i = 0; i < 10; i++) p = moveFeet(g2, p, 2, 0, { w: 8, h: 6 });
    expect(Math.floor(p.x / TILE)).toBe(1);
  });

  it("doesn't cut a cliff's corner diagonally", () => {
    const g3 = grid(['01', '10']);
    const p = moveFeet(g3, { x: TILE - 5, y: TILE - 5 }, 2, 2, { w: 8, h: 6 });
    expect(Math.floor((p.x + 3.999) / TILE) + Math.floor(p.y / TILE)).toBe(0);
  });
});

describe('isometric squad movement', () => {
  const { grid: terrain } = isoTestLevel();
  for (const { name, body } of SQUAD) {
    it(`${name} climbs and descends all three stairs and crosses the bridge`, () => {
      for (const [x, y, dx, dy, rise] of [[8, 15, 0, -32, STEP], [9, 5, -32, 0, STEP], [5, 2, -32, 0, STEP], [17, 20, 48, 0, 0]]) {
        const start = { x: mid(x), y: mid(y) + body.h / 2 };
        const end = moveFeet(terrain, start, dx, dy, body);
        expect(end).toEqual({ x: start.x + dx, y: start.y + dy });
        expect(surfaceZ(terrain, end.x, end.y) - surfaceZ(terrain, start.x, start.y)).toBe(rise);
        expect(moveFeet(terrain, end, -dx, -dy, body)).toEqual(start);
      }
    });
  }

  const body = { w: 12, h: 6 };
  it('blocks fast displacement at water, cliffs and trunks', () => {
    const start = { x: 8, y: 10 };
    for (const tiles of ['0~00', '0100'])
      expect(moveFeet(grid([tiles]), start, 48, 0, body).x).toBe(10);
    expect(moveFeet(grid(['0000']), start, 48, 0, body, [{ x: 24, y: 8, z: 0 }]).x).toBe(13);
  });

  it('refuses a wider swap at a cliff', () => {
    const g = grid(['01']), p = { x: 12, y: 10 };
    expect(fitsFeet(g, p, { w: 8, h: 5 })).toBe(true);
    expect(fitsFeet(g, p, body)).toBe(false);
  });

  it('guides an off-centre approach up the first stairs without crossing the neighbouring cliff', () => {
    for (const x of [mid(8) - 6, mid(7)]) {
      let p = { x, y: mid(15) };
      for (let i = 0; i < 40; i++) {
        const d = alignCrossing(terrain, p, 0, -1, body);
        p = moveFeet(terrain, p, d.x, d.y, body);
      }
      expect(surfaceZ(terrain, p.x, p.y)).toBe(x === mid(7) ? 0 : STEP);
    }
  });
});

describe('stairs', () => {
  const body = { w: 12, h: 6 }, step = 1.5;
  const on = (g: IsoGrid, p: Vec) => project(p.x, p.y, surfaceZ(g, p.x, p.y));
  const ways = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], 'up-right': [1, -1], 'up-left': [-1, -1], 'down-right': [1, 1], 'down-left': [-1, 1] };
  // Levels only have stairs climbing up the screen: north or west.
  for (const ramp of ['N', 'W'] as const) for (const wide of [false, true]) for (const [name, [x, y]] of Object.entries(ways)) {
    it(`${name} on ${wide ? 'wide ' : ''}stairs climbing ${ramp} is never faster on screen than on the ground`, () => {
      const ns = ramp === 'N', mine = (i: number) => wide || (ns ? i % 3 : Math.floor(i / 3)) === 1;
      const g: IsoGrid = { w: 3, h: 3, tiles: Array.from({ length: 9 }, (_, i) => (mine(i) ? { h: 0, ground: 'stairs', ramp } : { h: 5, ground: 'grass' })) };
      const start = { x: mid(1), y: mid(1) + body.h / 2 };
      // From the edge it is pushed against, so the sides of narrow stairs already hold.
      const len = Math.hypot(x, y), d = screenToWorldDir({ x: (x / len) * step, y: (y / len) * step });
      let p = start;
      for (let i = 0; i < 20 && !wide; i++) p = ns ? moveFeet(g, p, d.x, 0, body) : moveFeet(g, p, 0, d.y, body);
      const got = moveFeet(g, p, d.x, d.y, body), pace = stairPace(g, p, d, { x: got.x - p.x, y: got.y - p.y });
      const end = moveFeet(g, p, d.x * pace, d.y * pace, body), a = on(g, p), b = on(g, end);
      const flat = project(d.x, d.y), ground = Math.hypot(flat.x, flat.y), moved = Math.hypot(b.x - a.x, b.y - a.y);
      const along = Math.abs(ns ? d.y : d.x);
      expect(moved).toBeLessThan(ground + 0.01);
      if (along < 1e-6) expect(moved).toBeCloseTo(wide ? ground : 0);
      else expect(moved).toBeGreaterThan(ground * 0.85);
    });
  }

  it('stairs side by side are one wide flight, but not next to stairs of another height or way', () => {
    const wide = grid(['00', '^^', '00']);
    expect(passable(wide, 0, 1, 1, 1)).toBe(true);
    expect(passable(grid(['^v']), 0, 0, 1, 0)).toBe(false);
    const steps = grid(['^^']);
    steps.tiles[1].h = 1;
    expect(passable(steps, 0, 0, 1, 0)).toBe(false);
  });

  it('walks straight onto wide stairs between its two tiles', () => {
    const g = grid(['1111', '1^^1', '0000', '0000']);
    let p: Vec = { x: 2 * TILE, y: mid(3) };
    for (let i = 0; i < 40; i++) {
      const d = alignCrossing(g, p, 0, -1, body);
      expect(d).toEqual({ x: 0, y: -1 });
      p = moveFeet(g, p, d.x, d.y, body);
    }
    expect(surfaceZ(g, p.x, p.y)).toBe(STEP);
  });

  it('bends toward narrow stairs gently when a little beside them', () => {
    const g = grid(['111', '1^1', '000', '000']);
    let p: Vec = { x: mid(1) + 6, y: mid(3) }, most = 0;
    for (let i = 0; i < 60; i++) {
      const d = alignCrossing(g, p, 0, -1, body);
      most = Math.max(most, Math.abs(d.x));
      p = moveFeet(g, p, d.x, d.y, body);
    }
    expect(most).toBeLessThan(0.55); // it was 0.8, right at the foot of the stairs
    expect(surfaceZ(g, p.x, p.y)).toBe(STEP);
  });
});

describe('crossing assistance', () => {
  const { grid: g } = isoTestLevel();
  const body = { w: 12, h: 6 };

  it('accepts a glancing west stair approach from either side at walking and sprint speeds', () => {
    for (const side of [-1, 1]) for (const speed of [0.9, 1.8]) {
      let p = { x: mid(9), y: mid(5) + 3 + side * 9 };
      for (let i = 0; i < 50; i++) {
        const d = alignCrossing(g, p, -speed, 0, body);
        expect(Math.hypot(d.x, d.y)).toBeCloseTo(speed);
        p = moveFeet(g, p, d.x, d.y, body);
      }
      expect(surfaceZ(g, p.x, p.y)).toBe(2 * STEP);
    }
  });

  it('helps a slightly angled stick but leaves intentional diagonal movement alone', () => {
    const p = { x: mid(8) + 6, y: 15 * TILE + body.h + 1 };
    expect(alignCrossing(g, p, 0.1, -1, body).x).toBeLessThan(0);
    expect(alignCrossing(g, p, 1, -1, body)).toEqual({ x: 1, y: -1 });
  });

  it('keeps a clear bridge approach straight and ignores the adjacent bank', () => {
    for (const y of [mid(20), mid(21)]) {
      const p = { x: mid(17), y };
      expect(alignCrossing(g, p, 1, 0, body)).toEqual({ x: 1, y: 0 });
    }
  });
});

it('the marked route connects the first stairs to the lookout in both directions', () => {
  const { grid: g } = isoTestLevel();
  const turns = [[8, 15], [8, 10], [9, 10], [9, 5], [5, 5], [5, 2], [3, 2]];
  for (const { body } of SQUAD) {
    let p = { x: mid(8), y: mid(15) + body.h / 2 };
    for (const [tx, ty] of [...turns.slice(1), ...turns.slice(0, -1).reverse()]) {
      const target = { x: mid(tx), y: mid(ty) + body.h / 2 };
      const dx = Math.sign(target.x - p.x) * TILE, dy = Math.sign(target.y - p.y) * TILE;
      const steps = Math.hypot(target.x - p.x, target.y - p.y) / TILE;
      for (let i = 0; i < steps; i++) {
        p = moveFeet(g, p, dx, dy, body);
        const x = Math.floor(p.x / TILE), y = Math.floor(p.y / TILE);
        expect(['path', 'stairs', 'rock']).toContain(g.tiles[y * g.w + x].ground);
      }
      expect(p).toEqual(target);
    }
  }
});

describe('gliding along what is in the way', () => {
  const g = grid(Array(12).fill('0'.repeat(12))), body = { w: 8, h: 6 }, at = { x: 96, y: 96, z: 0 }, k = Math.SQRT1_2;
  const face = Array.from({ length: 13 }, (_, i) => ({ x: 96, y: 72 + i * 4, z: 0 })); // looks down to the right
  const walk = (trunks: typeof face, from: { x: number; y: number }, u: { x: number; y: number }, n = 30) => {
    let p = from; const way = [p];
    for (let i = 0; i < n; i++) { const q = glideFeet(g, p, u.x, u.y, body, trunks); expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThanOrEqual(1.0001); expect(fitsFeet(g, q, body, trunks, p)).toBe(true); way.push((p = q)); }
    return way;
  };

  it('walks as always where nothing is in the way', () => expect(glideFeet(g, { x: 20, y: 20 }, 1.5, 0.5, body)).toEqual(moveFeet(g, { x: 20, y: 20 }, 1.5, 0.5, body)));
  it('glides along a face, slower than in the open', () => {
    const end = walk(face, { x: 105.1, y: 96 }, { x: -k, y: -k }, 20).at(-1)!;
    expect(end.x).toBeCloseTo(105.1, 0);
    expect(96 - end.y).toBeCloseTo(20 * k, 0);
  });
  it('with up and left into a face that slopes on screen, it goes left along it', () => {
    const end = walk(face, { x: 105.1, y: 96 }, { x: -1, y: 0 }, 30).at(-1)!;
    expect(end.y - 96).toBeGreaterThan(6);
    expect(end.y - 96).toBeLessThan(15);
  });
  it('stands still straight into a face that is level on screen', () => {
    const level = Array.from({ length: 17 }, (_, i) => ({ x: 96 + (i - 8) * 3, y: 96 - (i - 8) * 3, z: 0 })), way = walk(level, { x: 106, y: 109 }, { x: -k, y: -k }, 60);
    expect(Math.hypot(way[60].x - way[30].x, way[60].y - way[30].y)).toBeLessThan(1);
  });
  it('comes round a trunk without stopping, from any side', () => {
    for (let d = 0; d < 360; d += 15) for (const off of [-3, 3]) {
      const a = (d * Math.PI) / 180, u = { x: Math.cos(a), y: Math.sin(a) }, way = walk([at], { x: 96 - u.x * 16 - u.y * off, y: 99 - u.y * 16 + u.x * off }, u, 70), end = way.at(-1)!;
      expect((end.x - 96) * u.x + (end.y - 99) * u.y, `${d} ${off}`).toBeGreaterThan(10);
    }
  });
  it('stays out of a corner without shaking', () => {
    const inside = [...face, ...Array.from({ length: 12 }, (_, i) => ({ x: 100 + i * 4, y: 72, z: 0 }))], way = walk(inside, { x: 112, y: 90 }, { x: -k, y: -k }, 60);
    expect(Math.hypot(way[60].x - way[50].x, way[60].y - way[50].y)).toBeLessThan(0.5);
  });
});
