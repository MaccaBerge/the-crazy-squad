import { expect, test } from 'vitest';
import { asLevel, mirrored, stamp, take } from '../editor/area';
import { blocked, copyNear, gridSpot, place, shift, stand } from '../editor/edit';
import { cabinRing, cabinSlices, doorTile } from './cabin';
import { trunksIn } from './checks';
import { fitsFeet, sortKey, tileAt } from './iso';
import { footprint, newLevel, newPainterly, readLevel, toIsoLevel, walls, writeLevel, type Level, type Thing, type ThingKind } from './levelFile';
import { cornerOf, isLoose, offOf, spotOf } from './offGrid';
import { newRoom } from './rooms';
import { surveyWay } from './way';

const level = (size = 16) => { const l = newLevel('x', size); Object.assign(l.things[0], { x: 1, y: 1 }); return l; };
const back = (l: Level) => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));
const FREE: ThingKind[] = ['spruce', 'fern', 'lantern', 'campfire', 'sunbeam', 'sound-river', 'cabin', 'treat', 'heal', 'chest', 'hack', 'repair', 'freeze'];

test('everything that is free of the grid stands where it was put, also after saving', () => {
  for (const kind of FREE) {
    const l = level(), t = place(l, kind, 6, 6, { x: -8, y: 5.4 }) as Thing;
    expect([kind, isLoose(kind), offOf(t), spotOf(t)]).toEqual([kind, true, { x: -8, y: 5 }, { x: 96, y: 109 }]);
    expect(writeLevel(l).format).toBe(13);
    expect(back(l).things).toEqual(l.things);
    stand(t, { x: 0, y: 0 });
    expect(writeLevel(l).format).toBeLessThan(13);
  }
  const l = newPainterly('p');
  for (const kind of ['twilight-spruce', 'air-beam'] as ThingKind[]) place(l, kind, 6, 6, { x: 7, y: -8 });
  expect(l.things.slice(1).map(offOf)).toEqual([{ x: 7, y: -8 }, { x: 7, y: -8 }]);
  expect([writeLevel(l).format, back(l).things]).toEqual([13, l.things]);
});

test('the tiles and the px on them hold every spot in the level', () => {
  for (let x = 96; x < 128; x++) { const s = gridSpot(x, 100); expect(spotOf({ kind: 'lantern', x: s.x, y: s.y, dx: s.off.x, dy: s.off.y })).toEqual({ x, y: 100 }); }
});

test('what belongs to the grid stays on it', () => {
  for (const kind of ['exit', 'checkpoint', 'bruiser', 'gate', 'wall'] as ThingKind[]) {
    const l = level(), t = place(l, kind, 6, 6, { x: 5, y: 5 }) as Thing;
    expect([kind, isLoose(kind), offOf(t), t.dx]).toEqual([kind, false, { x: 0, y: 0 }, undefined]);
  }
});

test('things share a tile when they stand apart, but nothing is put down twice', () => {
  const l = level(), at = (kind: ThingKind, x: number, y: number) => place(l, kind, 6, 6, { x, y });
  expect(at('spruce', -6, -6)).toBeTruthy();
  expect(at('fern', 6, 6)).toBeTruthy();
  expect(at('lantern', 6, -6)).toBeTruthy();
  expect(blocked(l, 'spruce', 6, 6, undefined, { x: -5, y: -6 })).toBe('There is one here already');
  expect(blocked(l, 'birch', 6, 6, undefined, { x: -5, y: -6 })).toBe('Something is already here');
  expect(at('treat', 0, 0)).toBeTruthy();
  expect(at('heal', -7, 7)).toBeUndefined(); // treats are known by their tile
  expect(blocked(l, 'exit', 6, 6)).toBe('Something is already here');
});

test('a copy and a mirror keep the places', () => {
  const l = level(), t = place(l, 'lantern', 5, 5, { x: 3, y: -8 }) as Thing, copy = copyNear(l, t)!;
  expect(offOf(copy)).toEqual({ x: 3, y: -8 });
  const s = take(l, { x: 4, y: 4, w: 3, h: 3 }), m = mirrored(s), lamp = m.things.find((o) => o.x === 1 && o.y === 1)!;
  expect(offOf(lamp)).toEqual({ x: -8, y: 3 });
  expect(asLevel(m).things.length).toBe(2);
  const other = level();
  expect(stamp(other, s, { x: 9, y: 9, w: 3, h: 3 }, false)!.map(offOf)).toEqual([{ x: 3, y: -8 }, { x: 3, y: -8 }]);
});

test('the game gets the exact places', () => {
  const l = level();
  place(l, 'lantern', 5, 5, { x: 4, y: -8 }), place(l, 'treat', 8, 5, { x: 3, y: 2 }), place(l, 'sunbeam', 9, 9, { x: 8, y: 0 }), place(l, 'hack', 3, 9, { x: -4, y: 1 }), place(l, 'chest', 12, 3, { x: 2, y: 2 });
  const g = toIsoLevel(l);
  expect(g.lights).toMatchObject([{ tx: 5.25, ty: 4.5 }]);
  expect(g.beams).toEqual([{ tx: 9 + 7 / 16, ty: 9 }]);
  expect(g.run!.pickups).toMatchObject([{ x: 8 * 16 + 11, y: 5 * 16 + 10 }]);
  expect(g.run!.story!.puzzles).toMatchObject([{ x: 3 * 16 + 4, y: 9 * 16 + 9 }]);
  expect(g.secrets).toMatchObject([{ tx: 12, ty: 3, off: { x: 2, y: 2 } }]);
});

// ---------- a cabin ----------
const FEET = { w: 12, h: 6 };
test('nobody gets into a cabin off the grid, and everybody gets right up to it', () => {
  for (const off of [{ x: 0, y: 0 }, { x: 5, y: -3 }, { x: -8, y: 7 }, { x: 0, y: 4 }, { x: 1, y: 0 }]) {
    const l = level(), home = place(l, 'cabin', 6, 6, off) as Thing, g = walls(l), trunks = trunksIn(l), c = cornerOf(home), x0 = c.x * 16, y0 = c.y * 16;
    for (let y = y0 - 12; y < y0 + 66; y++) for (let x = x0 - 16; x < x0 + 64; x++) {
      const deep = Math.min(x + 6 - x0, x0 + 48 - (x - 6), y - y0, y0 + 48 - (y - 6)); // how far the feet are inside the walls
      const fits = fitsFeet(g, { x, y }, FEET, trunks);
      if (deep > 1.5 && deep < 20) expect([off, x - x0, y - y0, fits]).toEqual([off, x - x0, y - y0, false]);
      if (deep < 0) expect([off, x - x0, y - y0, fits]).toEqual([off, x - x0, y - y0, true]);
    }
  }
});

test('its door, its room and the check find each other', () => {
  for (const off of [{ x: 0, y: 0 }, { x: 5, y: -3 }, { x: -8, y: 7 }]) {
    const l = level(), home = place(l, 'cabin', 6, 6, off) as Thing;
    l.things.push({ kind: 'exit', x: 14, y: 14 });
    home.inside = newRoom();
    const g = toIsoLevel(l), d = doorTile(cornerOf(home));
    expect(g.rooms!.map((r) => r.door)).toEqual([d]);
    expect(surveyWay(l).findings).toEqual([]);
    expect(tileAt(g.grid, d.x, d.y)!.gate).toBeFalsy();
    const mat = home.inside.things.find((t) => t.kind === 'mat')!;
    expect(surveyWay(l).reach(mat.x, mat.y, home)).toBe('here');
  }
});

test('a cabin needs all the tiles it touches', () => {
  const l = level();
  expect(footprint({ kind: 'cabin', x: 6, y: 6 }).length).toBe(9);
  expect(footprint({ kind: 'cabin', x: 6, y: 6, dx: 3, dy: -3 }).length).toBe(16);
  tileAt(l.grid, 9, 7)!.h = 1;
  expect(blocked(l, 'cabin', 6, 6)).toBeUndefined();
  expect(blocked(l, 'cabin', 6, 6, undefined, { x: 3, y: 0 })).toBe('The cabin needs 3 × 3 level, dry tiles');
  const home = place(l, 'cabin', 6, 6) as Thing;
  expect(blocked(l, 'spruce', 5, 6, undefined, { x: 7, y: 0 })).toBeUndefined();
  expect(blocked(l, 'spruce', 6, 6, undefined, { x: -8, y: 0 })).toBe('Something is already here');
  shift(l, home, 7, 7);
});

test('its picture is cut into slices that fit together and sort by where they stand', () => {
  const six = cabinSlices({ x: 6, y: 6 });
  expect(six.map((s) => [s.from, s.to])).toEqual([[0, 58], [58, 86], [86, 114], [114, 142], [142, 170], [170, 224]]);
  for (const c of [{ x: 6, y: 6 }, { x: 6.25, y: 5.5 }, { x: 5.5, y: 6 + 7 / 16 }]) {
    const all = cabinSlices(c);
    all.forEach((s, i) => { expect(s.from).toBe(i ? all[i - 1].to : 0); expect(sortKey(s.x, s.y, 0)).toBeGreaterThan(0); });
    expect(all.at(-1)!.to).toBe(224);
    expect(cabinRing(c).length).toBe(Number.isInteger(c.x) && Number.isInteger(c.y) ? 0 : 24);
  }
});
