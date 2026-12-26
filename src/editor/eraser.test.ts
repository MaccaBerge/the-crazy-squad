import { expect, test } from 'vitest';
import { passable, tileAt } from '../world/iso';
import { newLevel, newPainterly, readLevel, writeLevel, type Level } from '../world/levelFile';
import { landOf } from '../world/painterly/slabs';
import { newRoom, hasFloor } from '../world/rooms';
import { surveyWay } from '../world/way';
import { placeOf, sizeBeside, sizeText, SIZES } from './brushSize';
import { LevelDoc } from './document';
import { blocked, fillHoles, paint, place, setHeights, type Cell } from './edit';
import { choose, fewer, kindsIn, startEraser, takenBy, takeOut, type Eraser } from './eraser';

const mid = (x: number, y: number) => ({ x: (x + 0.5) * 16, y: (y + 0.5) * 16 });
const rub = (l: Level, e: Partial<Eraser>, ...at: [number, number][]) => takeOut(l, takenBy(l, { ...startEraser(), ...e }, at.map(([x, y]) => mid(x, y))));
const has = (l: Level, kind: string) => l.things.filter((t) => t.kind === kind).length;
function forest() {
  const l = newPainterly('t');
  l.things = l.things.filter((t) => t.kind === 'start');
  for (const [k, x, y] of [['twilight-spruce', 10, 10], ['twilight-spruce', 12, 10], ['twilight-fern', 11, 10], ['twilight-fern', 11, 12], ['k9-cop', 11, 11], ['twilight-spruce', 20, 20]] as const) expect(place(l, k, x, y)).toBeTruthy();
  return l;
}

test('sizes go from one thing to very wide, and every step is another one', () => {
  expect(SIZES.slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
  expect(SIZES.at(-1)).toBe(100);
  expect(SIZES.every((s, i) => !i || s > SIZES[i - 1])).toBe(true);
  expect([sizeBeside(20, 1), sizeBeside(0, -1), sizeBeside(100, 1), placeOf(7)]).toEqual([22, 0, 100, 7]);
  expect([sizeText(0), sizeText(1), sizeText(2)]).toEqual(['One', '1 tile', '2 tiles']);
});

test('a brush takes everything it reaches, and never the start', () => {
  const l = forest();
  expect(rub(l, { size: 5 }, [11, 11])).toBe(true);
  expect(l.things.map((t) => t.kind).sort()).toEqual(['start', 'twilight-spruce']);
  const start = l.things.find((t) => t.kind === 'start')!;
  for (const what of ['things', 'ground'] as const) rub(l, { size: 9, what }, [start.x, start.y]);
  expect([has(l, 'start'), tileAt(l.grid, start.x, start.y)!.ground]).toEqual([1, 'grass']);
  expect(rub(l, { size: 5 }, [11, 11])).toBe(false);
});

test('with some kinds chosen, the rest stays', () => {
  const l = forest(), e = startEraser();
  expect(kindsIn(l).map((g) => [g.name, g.kinds.map((k) => k.count)])).toEqual([['Trees', [3]], ['Bushes', [2]], ['Enemies', [1]]]);
  (e.what = 'some'), choose(e, ['twilight-fern']);
  rub(l, { ...e, size: 40 }, [11, 11]);
  expect([has(l, 'twilight-fern'), has(l, 'twilight-spruce'), has(l, 'k9-cop')]).toEqual([0, 3, 1]);
  expect(kindsIn(l, e.only).find((g) => g.name === 'Bushes')!.kinds).toEqual([{ kind: 'twilight-fern', count: 0 }]); // still there to be let go
  choose(e, ['twilight-fern', 'k9-cop']);
  expect([...e.only]).toEqual(['twilight-fern', 'k9-cop']);
  choose(e, ['twilight-fern', 'k9-cop']);
  expect(e.only.size).toBe(0);
  expect(rub(l, { ...e, size: 40 }, [11, 11])).toBe(false);
});

test('stairs and bridges are kinds of their own', () => {
  const l = newLevel('t', 20);
  l.things = l.things.filter((t) => t.kind === 'start');
  paint(l, [{ x: 11, y: 12 }], 'water', 'auto');
  setHeights(l, [{ x: 14, y: 9 }], () => 1, 'auto');
  expect([place(l, 'bridge', 11, 12), place(l, 'stairs', 14, 10)]).toEqual([true, true]);
  rub(l, { size: 12, what: 'some', only: new Set(['bridge']) }, [12, 10]);
  expect([tileAt(l.grid, 11, 12)!.ground, tileAt(l.grid, 14, 10)!.ramp]).toEqual(['water', 'N']);
});

test('ground that is taken away leaves a hole, with nothing on it and no way over it', () => {
  const l = forest();
  rub(l, { what: 'ground' }, [11, 11]);
  expect([tileAt(l.grid, 11, 11)!.ground, has(l, 'k9-cop'), has(l, 'twilight-fern')]).toEqual(['hole', 0, 2]);
  expect([passable(l.grid, 10, 11, 11, 11), blocked(l, 'twilight-spruce', 11, 11), landOf(l.grid).some((s) => s.tile === 11 * l.grid.w + 11)]).toEqual([false, 'Needs dry, level ground', false]);
  setHeights(l, [{ x: 11, y: 11 }], () => 2, 'auto');
  expect(tileAt(l.grid, 11, 11)!.h).toBe(0);
});

test('holes are saved, undone, and filled as high as the land beside them', () => {
  const l = newPainterly('t'), doc = new LevelDoc(l), high: Cell[] = [];
  for (let y = 8; y < 15; y++) for (let x = 8; x < 15; x++) high.push({ x, y });
  l.things = l.things.filter((t) => t.kind === 'start');
  doc.edit((d) => setHeights(d, high, () => 2, 'auto'));
  const before = JSON.stringify(writeLevel(l));
  doc.edit((d) => rub(d, { what: 'ground', size: 5 }, [11, 11]));
  const file = writeLevel(l);
  expect([file.format, file.ground[11].slice(8, 15)]).toEqual([21, '.     .']);
  expect(writeLevel(readLevel(JSON.parse(JSON.stringify(file))))).toEqual(file);
  doc.undo();
  expect(JSON.stringify(writeLevel(l))).toBe(before);
  doc.redo();
  expect(writeLevel(l)).toEqual(file);
  fillHoles(l, high);
  expect(high.every((c) => tileAt(l.grid, c.x, c.y)!.h === 2 && tileAt(l.grid, c.x, c.y)!.ground === 'grass')).toBe(true);
  expect(writeLevel(l).format).toBeLessThan(21);
});

test('a gigantic level keeps its holes too', () => {
  const l = newPainterly('t', 160);
  rub(l, { what: 'ground', size: 30 }, [100, 100]);
  const back = readLevel(JSON.parse(JSON.stringify(writeLevel(l))));
  expect(back.grid.tiles.filter((t) => t.ground === 'hole').length).toBe(l.grid.tiles.filter((t) => t.ground === 'hole').length);
});

test('Checks says when a hole cuts the squad off', () => {
  const l = newPainterly('t'), start = l.things.find((t) => t.kind === 'start')!;
  l.things = [start, { kind: 'exit', x: start.x, y: 2 }];
  expect(surveyWay(l).findings).toEqual([]);
  for (let x = 0; x < l.grid.w; x++) rub(l, { what: 'ground' }, [x, 5]);
  expect(surveyWay(l).stops.map((s) => s.why)).toEqual(['hole']);
});

test('inside a building it takes up the floor, but not under the doormat', () => {
  const l = newRoom(), mat = l.things.find((t) => t.kind === 'mat')!;
  rub(l, { what: 'ground', size: 3 }, [mat.x, mat.y]);
  expect([hasFloor(l.grid, mat.x, mat.y), hasFloor(l.grid, mat.x, mat.y - 1), has(l, 'mat')]).toEqual([true, false, 1]);
});

test('a square takes exactly its tiles, as many each way as its size', () => {
  for (const size of [1, 2, 5]) {
    const l = newPainterly('t');
    l.things = l.things.filter((t) => t.kind === 'start');
    rub(l, { what: 'ground', shape: 'square', size }, [11, 11]);
    const gone = l.grid.tiles.flatMap((t, i) => (t.ground === 'hole' ? [[i % l.grid.w, Math.floor(i / l.grid.w)]] : [])), xs = gone.map(([x]) => x), ys = gone.map(([, y]) => y);
    expect([gone.length, Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1]).toEqual([size * size, size, size]);
    expect(gone.some(([x, y]) => x === 11 && y === 11)).toBe(true);
  }
});

test('a square reaches into its corners, where the round one does not', () => {
  for (const [shape, left] of [['round', 1], ['square', 0]] as const) {
    const l = newPainterly('t');
    l.things = l.things.filter((t) => t.kind === 'start');
    expect(place(l, 'twilight-fern', 13, 13)).toBeTruthy();
    rub(l, { shape, size: 5 }, [11, 11]);
    expect(has(l, 'twilight-fern')).toBe(left);
  }
});

test('a drawn shape takes what is inside it, also with a bay in it, and never what is in the bay', () => {
  // A U: 20 wide, open at the top between 6 and 14.
  const l = newPainterly('t', 64), u: [number, number][] = [[10, 10], [16, 10], [16, 24], [24, 24], [24, 10], [30, 10], [30, 30], [10, 30]];
  const e = { ...startEraser(), what: 'ground' as const, shape: 'drawn' as const, drawn: { at: u.map(([x, y]) => ({ x: x * 16, y: y * 16 })), closed: true, of: l } };
  const cells = takenBy(l, e, [{ x: 0, y: 0 }]).ground, on = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
  expect(cells.length).toBe(20 * 20 - 8 * 14);
  expect([on(10, 10), on(15, 12), on(16, 12), on(23, 20), on(24, 12), on(20, 24), on(29, 29), on(30, 29), on(9, 15)]).toEqual([true, true, false, false, true, true, true, false, false]);
  l.things = l.things.filter((t) => t.kind === 'start');
  for (const [x, y] of [[12, 12], [20, 12], [20, 26], [40, 12]]) expect(place(l, 'twilight-spruce', x, y)).toBeTruthy();
  expect(takenBy(l, { ...e, what: 'things' }, [{ x: 0, y: 0 }]).things.map((t) => [t.x, t.y])).toEqual([[12, 12], [20, 26]]);
});

test('two corners hold nothing, and a line that crosses itself leaves out what it goes round twice', () => {
  const l = newPainterly('t', 64), take = (at: [number, number][]) => takenBy(l, { ...startEraser(), what: 'ground', shape: 'drawn', drawn: { at: at.map(([x, y]) => ({ x: x * 16, y: y * 16 })), closed: true, of: l } }, [{ x: 0, y: 0 }]).ground.length;
  expect(take([[10, 10], [30, 30]])).toBe(0);
  expect(take([[10, 10], [20, 10], [20, 20], [10, 20], [10, 10], [20, 10], [20, 20], [10, 20]])).toBe(0);
});

test('a line drawn by hand keeps only the corners it needs', () => {
  const side = (x0: number, y0: number, x1: number, y1: number) => Array.from({ length: 20 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 20, y: y0 + ((y1 - y0) * i) / 20 + (i % 2) * 0.4 }));
  expect(fewer([...side(0, 0, 100, 0), ...side(100, 0, 100, 100), { x: 0, y: 100 }], 3)).toHaveLength(4);
  expect(fewer([{ x: 1, y: 1 }], 3)).toHaveLength(1);
});
