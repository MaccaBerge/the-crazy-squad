import { expect, test } from 'vitest';
import { finish } from '../slices';
import { tileAt } from '../world/iso';
import { newLevel, newPainterly, readLevel, writeLevel, type Level } from '../world/levelFile';
import { place } from './edit';
import { resize } from './enlarge';
import { grown, LANDS, NOTHING, planRound, pulled, resized, settle, sized, Standing, type Plan } from './sizePlan';

const plan = (by: Partial<Plan>): Plan => ({ ...NOTHING, ...by });
const l = newPainterly('x', 40);
const water = (l: Level, x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) l.grid.tiles[y * l.grid.w + x] = { h: 0, ground: 'water', water: true }; };
const again = (l: Level) => writeLevel(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))));

test('out adds, in cuts, a corner does both, and the middle slides it', () => {
  expect(pulled(l, NOTHING, ['E'], 5, 3)).toEqual(plan({ E: 5 }));
  expect(pulled(l, NOTHING, ['W', 'N'], 3, -2)).toEqual(plan({ W: -3, N: 2 }));
  expect(pulled(l, plan({ E: 5 }), 'all', 4, -1)).toEqual({ W: -4, E: 9, N: 1, S: -1 });
  expect(pulled(l, NOTHING, ['S', 'E'], 6, 2, 1, false, true)).toEqual(plan({ S: 4, E: 4 }));
  expect(pulled(l, NOTHING, ['E'], 7, 0, 2)).toEqual(plan({ E: 8 })); // 48 is a round size
});

test('with both sides at once they stop together, and it is never too big or too small', () => {
  expect(pulled(l, NOTHING, ['E'], 6, 0, 1, true)).toEqual(plan({ W: 6, E: 6 }));
  expect(pulled(l, NOTHING, ['W', 'N'], -5000, -5000, 1, true)).toEqual({ W: 236, E: 236, N: 236, S: 236 });
  expect(pulled(l, NOTHING, ['E'], -5000, 0, 1, true)).toEqual(plan({ W: -16, E: -16 }));
  expect(pulled(l, NOTHING, ['E'], 5000, 0).E).toBe(472);
  // Whatever is done, some of the old land stays and the size is one that a level can have.
  let by = NOTHING, dice = 7;
  const next = (n: number) => (dice = (dice * 48271) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const sides = ([['W'], ['N'], ['S', 'E'], ['W', 'S'], 'all'] as const)[next(5)];
    by = next(4) ? pulled(l, by, sides, next(301) - 150, next(301) - 150, 1 << next(4), !next(3), !next(3)) : resized(l, by, next(600), next(600), next(3) / 2, next(3) / 2, !next(2));
    const { w, h } = sized(l.grid, by);
    expect(Math.min(w, h)).toBeGreaterThanOrEqual(8), expect(Math.max(w, h)).toBeLessThanOrEqual(512);
    for (const n of Object.values(by)) expect(n).toBeGreaterThanOrEqual(-32);
  }
});

test('a size that is typed grows from the side that was chosen, and keeps what was pulled by hand', () => {
  expect(resized(l, NOTHING, 64, 40, 0.5, 0.5)).toEqual(plan({ W: 12, E: 12 }));
  expect(resized(l, NOTHING, 64, 50, 0, 1)).toEqual(plan({ E: 24, N: 10 }));
  expect(resized(l, plan({ E: 8 }), 64, 40, 1, 1)).toEqual(plan({ W: 16, E: 8 }));
  expect(resized(l, plan({ E: 8 }), 48, 40, 1, 1, true)).toEqual(plan({ W: 8 }));
  expect(sized(l.grid, resized(l, NOTHING, 9999, 1, 0.5, 0.5))).toEqual({ w: 512, h: 8 });
  expect(sized(newLevel('older', 40).grid, resized(newLevel('older', 40), NOTHING, 500, 0, 0, 0))).toEqual({ w: 64, h: 40 });
  expect(planRound(l.grid, { x0: 5, y0: 36, x1: 30, y1: 39 })).toEqual({ W: -5, E: -10, N: -32, S: 0 });
});

test('it tells what a cut takes, and that is what goes', () => {
  const make = () => { const l = newPainterly('x', 40); l.things = l.things.filter((t) => t.kind === 'start'); for (let n = 0; n < 500; n++) { const k = Math.imul(n + 1, 2654435761) >>> 0; place(l, (['twilight-spruce', 'twilight-fern', 'cabin'] as const)[n % 3], k % 40, (k >>> 8) % 40); } return l; };
  for (const by of [plan({ W: -5 }), plan({ W: -3, N: -7, S: 4 }), { W: -8, N: -8, S: -8, E: -8 }]) {
    const l = make(), n = l.things.length, { lost, moves, of } = new Standing(l).within(by);
    expect(moves).toEqual([]), expect(of.reduce((a, [, k]) => a + k, 0)).toBe(lost);
    settle(l, by, moves, finish(grown(l, by, 'bare', 1)));
    expect(n - l.things.length).toBe(lost), expect(lost).toBeGreaterThan(20);
  }
});

test('the start and the exit come along to the nearest dry and free place, or say that there is none', () => {
  const l = newPainterly('x', 40);
  l.things = [{ kind: 'start', x: 3, y: 20 }, { kind: 'exit', x: 36, y: 20 }, { kind: 'lantern', x: 11, y: 20 }];
  const { moves, lost, stuck } = new Standing(l).within(plan({ W: -10 }));
  expect([moves.map((m) => [m.t.kind, m.to]), lost, stuck]).toEqual([[['start', { x: 11, y: 19 }]], 0, undefined]);
  settle(l, plan({ W: -10 }), moves);
  expect(l.things).toEqual([{ kind: 'start', x: 1, y: 19 }, { kind: 'exit', x: 26, y: 20 }, { kind: 'lantern', x: 1, y: 20 }]);
  water(l, 0, 0, 15, 40);
  expect(new Standing(l).within(plan({ E: -14 })).stuck?.kind).toBe('exit');
  expect(new Standing(l).within(plan({ E: -8 })).moves[0].to).toEqual({ x: 20, y: 20 });
});

test.each(LANDS)('new land, %s: the level itself waits, the old land is as it was, and it can be saved', (land) => {
  const l = newPainterly('x', 24);
  place(l, 'twilight-spruce', 5, 5);
  const was = writeLevel(l), by = { W: 10, N: -4, S: 12, E: -6 }, made = finish(grown(l, by, land, 3));
  expect(writeLevel(l)).toEqual(was);
  expect([made.grid.w, made.grid.h, made.grid.tiles.length, made.grid.soil!.length]).toEqual([34, 36, 34 * 36, 35 * 37]);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) expect(tileAt(made.grid, x + 10, y)).toEqual(tileAt(l.grid, x, y));
  if (land === 'water') expect(tileAt(made.grid, 2, 2)!.water).toBe(true);
  if (land === 'on' || land === 'forest') expect(made.things.length).toBeGreaterThan(l.things.length + 30);
  settle(l, by, new Standing(l).within(by).moves, made);
  expect([l.grid.w, l.grid.h]).toEqual([28, 32]);
  expect(l.things.filter((t) => t.kind === 'start')).toHaveLength(1);
  expect(again(l)).toEqual(writeLevel(l));
});

test('a frame that slides at the biggest size keeps that size, and is the same as cutting first', () => {
  const l = newLevel('older', 64), other = newLevel('older', 64), by = plan({ W: 6, E: -6 });
  settle(l, by, new Standing(l).within(by).moves, finish(grown(l, by, 'bare', 1))), resize(other, by);
  expect(writeLevel(l)).toEqual(writeLevel(other));
});
