import { beforeEach, expect, test } from 'vitest';
import { tileAt } from '../world/iso';
import { newLevel, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { problems } from '../world/way';
import { tileTop } from '../world/tileLook';
import { asLevel, between, cantStamp, landing, mirrored, preview, readStamp, stamp, take, thingsIn, writeStamp, type Area } from './area';
import { paint, place, setHeights } from './edit';
import { sampleLevel } from './store';

let l: Level; // 24 × 24 grass, the squad starts at 12,12
beforeEach(() => { l = newLevel('x', 24); });
const at = (x: number, y: number, on = l) => tileAt(on.grid, x, y)!;
const cells = (a: Area) => Array.from({ length: a.w * a.h }, (_, i) => ({ x: a.x + i % a.w, y: a.y + Math.floor(i / a.w) }));
const add = (kind: Parameters<typeof place>[1], x: number, y: number) => { const t = place(l, kind, x, y); if (!t) throw new Error(`${kind} can't stand at ${x},${y}`); return t as Thing; };
const camp: Area = { x: 2, y: 2, w: 5, h: 4 };
const looks = (on: Level, a: Area) => cells(a).map(({ x, y }) => { const t = tileTop(on.grid, x, y); return 'frame' in t ? `${t.sheet}${t.sheet === 'valley' ? t.frame & 15 : t.frame}` : t.sheet; });

test('an area is picked from any corner, and a copy lands whole inside the level', () => {
  expect(between({ x: 6, y: 5 }, { x: 2, y: 2 })).toEqual(camp);
  const s = take(l, camp);
  expect(landing(l, s, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, w: 5, h: 4 });
  expect(landing(l, s, { x: 23, y: 23 })).toEqual({ x: 19, y: 20, w: 5, h: 4 });
  expect(landing(l, s, { x: 10, y: 10 })).toEqual({ x: 8, y: 9, w: 5, h: 4 });
});

test('land, water, paths, snow and things come along, and look the same', () => {
  setHeights(l, cells({ x: 2, y: 2, w: 5, h: 2 }), () => 1, 'auto');
  paint(l, cells({ x: 3, y: 5, w: 2, h: 1 }), 'water', 'auto');
  paint(l, cells({ x: 4, y: 3, w: 4, h: 1 }), 'path', 'auto'); // runs on past the area's right side
  at(2, 3).snow = 2;
  paint(l, [{ x: 6, y: 5 }], 'tall', 'auto');
  add('stairs', 5, 4), add('spruce', 2, 2);
  const s = take(l, camp), to: Area = { x: 15, y: 15, w: 5, h: 4 };
  expect(stamp(l, s, to, true)).toMatchObject([{ kind: 'spruce', x: 15, y: 15 }]);
  expect(cells(to).map((c) => at(c.x, c.y))).toEqual(cells(camp).map((c) => at(c.x, c.y)));
  expect(at(20, 16).path).toBe(true);
  expect(looks(l, to)).toEqual(looks(l, camp));
  expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))).things).toHaveLength(3);
});

test('a copy sits on the land it is put on', () => {
  setHeights(l, cells({ x: 14, y: 14, w: 8, h: 8 }), () => 3, 'auto');
  setHeights(l, [{ x: 3, y: 3 }], () => 1, 'auto');
  stamp(l, take(l, camp), { x: 15, y: 15, w: 5, h: 4 }, true);
  expect([at(15, 15).h, at(16, 16).h]).toEqual([3, 4]);
  // It is never squeezed: what would stick out of the top or the bottom moves the whole copy.
  setHeights(l, cells({ x: 14, y: 14, w: 8, h: 8 }), () => 7, 'auto');
  stamp(l, take(l, camp), { x: 15, y: 15, w: 5, h: 4 }, true);
  expect([at(15, 15).h, at(16, 16).h]).toEqual([6, 7]);
});

test('paths join over the rim, and what was there is replaced', () => {
  paint(l, cells({ x: 10, y: 17, w: 6, h: 1 }), 'path', 'auto');
  add('birch', 16, 16);
  stamp(l, take(l, camp), { x: 15, y: 15, w: 5, h: 4 }, true);
  expect([at(14, 17).path, at(15, 17).path]).toEqual([true, true]);
  expect(l.things.map((t) => t.kind)).toEqual(['start']);
});

test('links inside a copy lead to the copy, and links out of it are let go', () => {
  const gate = add('gate', 3, 3), far = add('gate', 20, 3), hack = add('hack', 4, 3), scene = add('scene', 5, 3), group = add('group', 6, 3), dog = add('k9-cop', 2, 4);
  hack.opens = [gate.id!, far.id!];
  scene.scene = { start: 'solved', size: 1, puzzle: hack.id, steps: [{ do: 'open', gate: gate.id }, { do: 'open', gate: far.id }, { do: 'look', x: 6, y: 3, on: group.id }, { do: 'look', x: 20, y: 3 }] };
  group.group = { who: { bruiser: 1 }, start: 'after', size: 3, after: scene.id, from: { x: 2, y: 5 } };
  dog.dog = { walk: [[3, 4], [20, 4]] };
  const s = readStamp(JSON.parse(JSON.stringify(writeStamp(take(l, camp))))), before = structuredClone(l.things);
  const [g, h, c, p, d] = stamp(l, s, { x: 15, y: 15, w: 5, h: 4 }, true)!;
  expect(l.things.slice(0, before.length)).toEqual(before);
  expect(new Set(l.things.flatMap((t) => t.id ?? [])).size).toBe(9);
  expect(h.opens).toEqual([g.id]);
  expect(c.scene).toEqual({ start: 'solved', size: 1, puzzle: h.id, steps: [{ do: 'open', gate: g.id }, { do: 'open' }, { do: 'look', x: 19, y: 16, on: p.id }, { do: 'look' }] });
  expect(p.group).toMatchObject({ after: c.id, from: { x: 15, y: 18 } });
  expect(d.dog).toEqual({ walk: [[16, 17]] });
});

test('nothing outside points at a copy that took the place of what it pointed at', () => {
  const hack = add('hack', 20, 20), old = add('gate', 16, 16);
  hack.opens = [old.id!];
  add('gate', 3, 3);
  const [gate] = stamp(l, take(l, camp), { x: 15, y: 15, w: 5, h: 4 }, true)!;
  expect(hack.opens).not.toContain(gate.id);
});

test('the start stays, and nothing is put over it or over half a cabin', () => {
  const s = take(l, camp), wet = (paint(l, cells(camp), 'water', 'auto'), take(l, camp));
  const over: Area = { x: 10, y: 10, w: 5, h: 4 };
  expect(cantStamp(l, s, over, true)).toBeUndefined();
  expect(cantStamp(l, wet, over, true)).toBe('The squad starts here');
  expect(stamp(l, wet, over, true)).toBeUndefined();
  add('cabin', 18, 18);
  expect(cantStamp(l, s, { x: 14, y: 16, w: 5, h: 4 }, true)).toBe('The cabin is in the way');
  expect(cantStamp(newLevel('small', 8), take(l, { x: 0, y: 0, w: 9, h: 2 }), { x: 0, y: 0, w: 9, h: 2 }, true)).toBe('It is bigger than this level');
});

test('a cabin is copied whole, with an inside of its own', () => {
  add('cabin', 2, 2);
  expect(thingsIn(l, { x: 2, y: 2, w: 2, h: 4 })).toEqual([]);
  const s = take(l, camp), other = newLevel('y', 24);
  const two = stamp(l, s, { x: 15, y: 15, w: 5, h: 4 }, true)!;
  expect(two).toHaveLength(1);
  expect(stamp(other, s, { x: 15, y: 15, w: 5, h: 4 }, true)).toMatchObject([{ kind: 'cabin', x: 15, y: 15 }]);
});

test('without the ground, only what fits is put down', () => {
  add('spruce', 2, 2), add('fern', 3, 2);
  const s = take(l, camp);
  paint(l, [{ x: 15, y: 15 }], 'water', 'auto');
  add('granite', 17, 17);
  expect(stamp(l, s, { x: 15, y: 15, w: 5, h: 4 }, false)).toMatchObject([{ kind: 'fern', x: 16, y: 15 }]);
  expect([at(15, 15).water, l.things.some((t) => t.kind === 'granite')]).toEqual([true, true]);
  expect(cantStamp(l, take(l, { x: 8, y: 2, w: 2, h: 2 }), { x: 0, y: 0, w: 2, h: 2 }, false)).toBe('Nothing in it fits here');
});

test('a mirrored copy can be walked the same way, and twice mirrored is as it was', () => {
  const big = sampleLevel(), all: Area = { x: 0, y: 0, w: big.grid.w, h: big.grid.h };
  paint(big, [{ x: 3, y: 3 }], 'path', 6);
  const s = take(big, all), m = mirrored(s), there = asLevel(m), start = big.things.find((t) => t.kind === 'start')!;
  expect(mirrored(m)).toEqual(s);
  there.things.push({ kind: 'start', x: start.y, y: start.x });
  expect(problems(there)).toEqual(problems(big));
  // Shores and paths work out to the mirrored pieces by themselves, so pieces set by hand must turn the same way.
  (l.grid.tiles[0].piece = 'p2'), (l.grid.tiles[1].piece = 's8');
  const turned = mirrored(take(l, { x: 0, y: 0, w: 2, h: 2 }));
  expect([turned.grid.tiles[0].piece, turned.grid.tiles[3].piece]).toEqual(['p8', 's2']);
});

test('looking first changes nothing', () => {
  add('gate', 3, 3);
  const s = take(l, camp), before = JSON.stringify(l), next = preview(l, s, { x: 15, y: 15, w: 5, h: 4 }, true)!;
  expect(JSON.stringify(l)).toBe(before);
  expect(next.things).toHaveLength(3);
});

test('in a mirrored copy a plant leans the other way', () => {
  const l = newLevel('x', 16);
  l.things.push({ kind: 'fern', x: 3, y: 5, plant: { size: 120, x: 6, y: -2 } });
  const m = mirrored(take(l, { x: 0, y: 0, w: 16, h: 16 }));
  expect(m.things.find((t) => t.kind === 'fern')).toEqual({ kind: 'fern', x: 5, y: 3, flip: true, plant: { size: 120, x: -2, y: 6 } });
});
