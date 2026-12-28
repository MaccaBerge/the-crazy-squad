import { expect, test } from 'vitest';
import { newPainterly, type Level, type Thing } from '../world/levelFile';
import { boxOf, boxPulled, Census, fewer, isGoing, Marked, safeTiles, sweep, type Area } from './areas';
import { within } from '../world/limits';
import { place } from './edit';
import { startEraser, type Eraser, type Taken } from './eraser';
import { Patches } from './patches';

const px = (at: readonly (readonly [number, number])[]) => at.map(([x, y]) => ({ x: x * 16, y: y * 16 }));
const area = (at: readonly (readonly [number, number])[], keep = false, how: Area['how'] = 'shape'): Area => ({ how, keep, at: px(at) });
const square = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const;
const U = [[10, 10], [16, 10], [16, 24], [24, 24], [24, 10], [30, 10], [30, 30], [10, 30]] as const; // 20 wide, open at the top
function take(l: Level, areas: Area[], how: Partial<Eraser> = {}) {
  const e = { ...startEraser(), ...how }, c = new Census(l), m = new Marked(l, areas, e.outside), out: Taken = { things: [], built: [], ground: [] };
  return { sums: sweep(c, e, m, out), out, e, c, m };
}
/** Always the same crowd of trees, ferns, dogs, cabins and light, off the grid. */
function crowd() {
  const l = newPainterly('t', 64), kinds = ['twilight-spruce', 'twilight-fern', 'k9-cop', 'cabin', 'air-beam', 'twilight-spruce'] as const;
  for (let n = 0; n < 2500; n++) { const k = Math.imul(n + 1, 2654435761) >>> 0; place(l, kinds[n % 6], k % 64, (k >>> 8) % 64, { x: (k >>> 16) % 15 - 7, y: (k >>> 20) % 15 - 7 }); }
  return l;
}

test('a shape takes what is inside it, also with a bay in it, and never what is in the bay', () => {
  const l = newPainterly('t', 64);
  l.things = l.things.filter((t) => t.kind === 'start');
  const cells = take(l, [area(U)], { ground: true }).out.ground, on = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
  expect(cells.length).toBe(20 * 20 - 8 * 14);
  expect([on(10, 10), on(15, 12), on(16, 12), on(23, 20), on(24, 12), on(20, 24), on(29, 29), on(30, 29), on(9, 15)]).toEqual([true, true, false, false, true, true, true, false, false]);
  for (const [x, y] of [[12, 12], [20, 12], [20, 26], [40, 12]]) expect(place(l, 'twilight-spruce', x, y)).toBeTruthy();
  expect(take(l, [area(U)]).out.things.map((t) => [t.x, t.y])).toEqual([[12, 12], [20, 26]]);
  expect(take(l, [area(U)], { outside: true }).out.things.map((t) => [t.x, t.y])).toEqual([[20, 12], [40, 12]]);
});

test('nothing marked is nothing, also outside of it, and two corners hold nothing', () => {
  const l = crowd();
  for (const outside of [false, true]) expect(take(l, [], { outside }).sums.things).toBe(0);
  expect(take(l, [area([[10, 10], [30, 30]])]).sums.things).toBe(0);
});

test('a part to keep lies over what was marked before it, and what comes later over that', () => {
  const l = newPainterly('t', 64), ground = (...areas: Area[]) => take(l, areas, { ground: true }).out.ground.length;
  l.things = [];
  expect(ground(area(square(10, 10, 30, 30)), area(square(15, 15, 25, 25), true))).toBe(300);
  expect(ground(area(square(10, 10, 30, 30)), area(square(15, 15, 25, 25), true), area(square(18, 18, 20, 20)))).toBe(304);
  expect(ground(area(square(15, 15, 25, 25), true))).toBe(0);
});

test('the quick way says the same as looking at each thing, whatever is marked and chosen', () => {
  const l = crowd(), patch = new Patches(new Census(l), { loose: 4, alike: true }).of(l.things.find((t) => t.kind === 'twilight-spruce')!, 1e4)!;
  const slanted = area([[5.3, 7.1], [40.2, 3.7], [55.9, 33.3], [22.4, 60.8], [30.1, 25.2]]), bent = area(U.map(([x, y]) => [x * 1.5 + y * 0.4, y * 1.3 - 3.2] as const), true);
  const sets: Area[][] = [[slanted], [slanted, bent], [area(square(4, 4, 50, 20), false, 'box'), bent, slanted], [{ how: 'patch', keep: false, at: [], things: patch }, area(square(0, 0, 32, 64), true)]];
  for (const areas of sets) for (const how of [{}, { outside: true }, { ground: true }, { ground: true, outside: true }, { part: 35 }, { only: true, kinds: new Set(['cabin', 'k9-cop']) }] as Partial<Eraser>[]) {
    const { out, sums, e, c, m } = take(l, areas, how), safe = safeTiles(c, e), tests = areas.map((a) => within(a.at));
    expect(new Set(out.things)).toEqual(new Set(l.things.filter((t) => isGoing(e, m, 64, t, (k) => safe.has(k)))));
    expect([sums.things, [...sums.going.values()].reduce((a, b) => a + b, 0)]).toEqual([out.things.length, out.things.length]);
    if (!e.ground) continue;
    // Tile by tile, by its middle.
    const under = new Set([...patch].map((t) => t.y * 64 + t.x));
    for (let k = 0; k < 64 * 64; k += 7) {
      const p = { x: (k % 64 + 0.5) * 16, y: (Math.floor(k / 64) + 0.5) * 16 };
      let on = false;
      areas.forEach((a, i) => { if (a.things ? under.has(k) : tests[i](p)) on = !a.keep; });
      expect(m.tile(k)).toBe(on !== !!how.outside);
    }
  }
});

test('the number of a tile changes when an edge in it does, and only there', () => {
  const l = newPainterly('t', 64), a = new Marked(l, [area([[10, 10], [30, 10], [30, 30]])]).tiles, b = new Marked(l, [area([[10, 10], [30, 10], [30, 31]])]).tiles, other = [...a.keys()].filter((k) => a[k] !== b[k]);
  expect(other.length).toBeGreaterThan(20), expect(other.length).toBeLessThan(120);
});

test('a line drawn by hand keeps only the corners it needs', () => {
  const side = (x0: number, y0: number, x1: number, y1: number) => Array.from({ length: 20 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 20, y: y0 + ((y1 - y0) * i) / 20 + (i % 2) * 0.4 }));
  expect(fewer([...side(0, 0, 100, 0), ...side(100, 0, 100, 100), { x: 0, y: 100 }], 3)).toHaveLength(4);
  expect(fewer([{ x: 1, y: 1 }], 3)).toHaveLength(1);
});

test('a box has both tiles in it, whichever way it is dragged, and a corner pulls only its own two sides', () => {
  expect(boxOf({ x: 20, y: 20 }, { x: 60, y: 21 })).toEqual(px(square(1, 1, 4, 2)));
  expect(new Set(boxOf({ x: 60, y: 21 }, { x: 20, y: 20 }).map((p) => `${p.x},${p.y}`))).toEqual(new Set(px(square(1, 1, 4, 2)).map((p) => `${p.x},${p.y}`)));
  const box = px(square(2, 2, 8, 6));
  expect(boxPulled(box, 0, { x: 0, y: 0 })).toEqual(px(square(0, 0, 8, 6)));
  expect(boxPulled(box, 1, { x: 160, y: 0 })).toEqual(px(square(2, 0, 10, 6)));
  expect(boxPulled(box, 3, { x: 0, y: 160 })).toEqual(px(square(0, 2, 8, 10)));
});

test('a patch is all of one sort that stand close, and every thing in it leads to the same one', () => {
  const l = newPainterly('t', 64);
  l.things = l.things.filter((t) => t.kind === 'start');
  const put = (k: Parameters<typeof place>[1], ...at: [number, number][]) => at.map(([x, y]) => { place(l, k, x, y); return l.things.at(-1)!; });
  const near = put('twilight-spruce', [10, 10], [13, 10], [16, 12]), far = put('twilight-spruce', [30, 10]), birch = put('twilight-silver-birch', [18, 14]), fern = put('twilight-fern', [11, 11]);
  const find = (t: Thing, loose: number, alike = true) => [...new Patches(new Census(l), { loose, alike }).of(t, 1e4)!].map((o) => l.things.indexOf(o)).sort((a, b) => a - b), ids = (...all: Thing[]) => all.map((o) => l.things.indexOf(o)).sort((a, b) => a - b);
  for (const t of [...near, ...birch]) expect(find(t, 4)).toEqual(ids(...near, ...birch));
  expect(find(near[0], 4, false)).toEqual(ids(...near));
  expect(find(near[0], 9)).toEqual(ids(...near, ...birch, ...far));
  expect(find(near[0], 1)).toEqual(ids(near[0]));
  expect(find(fern[0], 4)).toEqual(ids(...fern));
});
