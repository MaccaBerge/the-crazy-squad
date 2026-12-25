import { expect, test } from 'vitest';
import { TILE } from '../world/constants';
import { project, STEP } from '../world/iso';
import { newPainterly } from '../world/levelFile';
import { markOf } from './heights';
import { partIn, sideAt } from './kept';

const near = (scale: number) => { const p = project(40 * TILE, 40 * TILE, 0); return [Math.floor((p.x * scale) / sideAt(scale)), Math.floor((p.y * scale) / sideAt(scale))] as const; };

test('a square is only drawn again when land in it changed', () => {
  const { grid: g } = newPainterly('hills', 128), [i, j] = near(4), mark = () => markOf(g, partIn(i, j, 4, 2, 12)), was = mark();
  g.tiles[100 * 128 + 100].h = 3;
  expect(mark()).toBe(was);
  g.tiles[40 * 128 + 40].h = 3;
  const up = mark();
  expect(up).not.toBe(was);
  g.tiles[40 * 128 + 40].ramp = 'N';
  expect(mark()).not.toBe(up);
});

test('a tile that is raised into a square, or has a line in it, counts in that square', () => {
  const { grid: g } = newPainterly('hills', 64), s = 4, dpr = 2;
  for (let y = 20; y < 26; y++) for (let x = 20; x < 26; x++) for (const h of [1, 7]) {
    const t = g.tiles[y * 64 + x], spots = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([dx, dy]) => project((x + dx) * TILE, (y + dy) * TILE, h * STEP));
    const on = new Set(spots.map((p) => `${Math.floor((p.x * s) / sideAt(s))},${Math.floor((p.y * s) / sideAt(s))}`));
    for (const key of on) {
      const [i, j] = key.split(',').map(Number), was = markOf(g, partIn(i, j, s, dpr, 12));
      t.h = h;
      expect(markOf(g, partIn(i, j, s, dpr, 12))).not.toBe(was);
      t.h = 0;
    }
  }
});
