import { expect, test } from 'vitest';
import { newLevel, readLevel, writeLevel, type Level, type Thing, type ThingKind } from './levelFile';
import { newRoom, NOTHING, ROOM_SIZE } from './rooms';
import { fitsFeet, tileAt } from './iso';
import { footOf, squeeze, surveyWay, type Stop } from './way';

const level = (size = 12) => {
  const l = newLevel('x', size);
  Object.assign(l.things[0], { x: 1, y: 5 });
  l.things.push({ kind: 'exit', x: 10, y: 5 });
  return l;
};
/** Something on a whole column, which cuts the level in two. */
const column = (l: Level, x: number, what: object | ThingKind) => { for (let y = 0; y < l.grid.h; y++) if (typeof what === 'string') l.things.push({ kind: what as ThingKind, x, y }); else Object.assign(tileAt(l.grid, x, y)!, what); };
const plain = (stops: Stop[]) => stops.map((s) => [s.why, ...s.spots.map((p) => `${p.x},${p.y}`)].join(' '));

test('an open level has a way and nothing in it', () => {
  const w = surveyWay(level());
  expect([w.findings, w.stops]).toEqual([[], []]);
  expect(w.route.map((p) => p.x)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(w.reach(11, 11)).toBe('here');
});

test('shows where water, cliffs and trees stop the squad, each on its own', () => {
  const l = level();
  column(l, 3, { ground: 'water', water: true }), column(l, 4, { ground: 'water', water: true });
  column(l, 7, 'spruce');
  for (let x = 9; x < 12; x++) column(l, x, { h: 2 });
  const w = surveyWay(l);
  expect(plain(w.stops)).toEqual(['water 3,5 4,5', 'tree 7,5', 'cliff 9,5']);
  expect(w.findings).toEqual([{ text: "The squad can't walk from the start to the exit.", stops: w.stops }]);
  expect([w.reach(2, 0), w.reach(3, 0), w.reach(5, 0), w.reach(7, 0), w.reach(11, 0)]).toEqual(['here', 'closed', 'ends', 'closed', 'ends']);
});

test('it takes the way with the least in it, however long', () => {
  const l = level(24);
  column(l, 5, { ground: 'water', water: true });
  Object.assign(tileAt(l.grid, 5, 23)!, { ground: 'grass', water: false });
  l.things.push({ kind: 'oak', x: 5, y: 23 });
  expect(plain(surveyWay(l).stops)).toEqual(['tree 5,23']);
});

test('the squad squeezes past trees at a corner, but not between two side by side', () => {
  const l = level();
  for (let y = 0; y < 12; y++) l.things.push({ kind: 'spruce', x: 5 + (y % 2), y });
  expect(surveyWay(l).findings).toEqual([]);
  const m = level();
  column(m, 5, 'spruce');
  expect(surveyWay(m).findings.map((f) => f.text)).toEqual(['Trees block the way from the start to the exit.']);
});

test('lamps and treats count too', () => {
  const l = level();
  column(l, 5, 'lantern');
  l.things.push({ kind: 'treat', x: 8, y: 1 });
  const w = surveyWay(l);
  expect(w.findings.map((f) => f.text)).toEqual(['Something blocks the way from the start to the exit.', 'Something blocks the way to a treat.']);
  expect(plain(w.stops)).toEqual(['lamp 5,5']); // one gap is enough for both
  expect(w.findings[1].stops).toEqual(w.stops);
});

test('a shut gate leads on to what keeps the squad from its switch', () => {
  const l = level();
  column(l, 6, { ground: 'water', water: true });
  Object.assign(tileAt(l.grid, 6, 5)!, { ground: 'grass', water: false });
  l.things.push({ kind: 'gate', id: 1, x: 6, y: 5 }, { kind: 'hack', id: 2, opens: [1], x: 1, y: 9 });
  expect(surveyWay(l).findings).toEqual([]);
  for (const [x, y] of [[0, 8], [1, 8], [2, 8], [2, 9], [2, 10], [1, 10], [0, 10], [0, 9]]) l.things.push({ kind: 'boulder', x, y });
  const w = surveyWay(l);
  expect(plain(w.stops)[0]).toBe('gate 6,5');
  expect(w.stops.map((s) => s.why)).toEqual(['gate', 'tree']);
});

test('what is wrong inside a building is shown inside it', () => {
  const l = level(16);
  const home = { kind: 'cabin' as const, x: 5, y: 9, inside: newRoom() };
  l.things.push(home);
  const mat = home.inside.things.find((t) => t.kind === 'mat')!;
  home.inside.things = [mat, { kind: 'treat', x: mat.x - 5, y: mat.y }];
  expect(surveyWay(l).findings).toEqual([]);
  for (let y = 0; y < ROOM_SIZE; y++) home.inside.grid.tiles[y * ROOM_SIZE + mat.x - 2] = NOTHING();
  const w = surveyWay(l);
  expect(w.stops).toEqual([{ why: 'floor', spots: [{ x: mat.x - 2, y: mat.y, home }] }]);
  expect([w.reach(mat.x, mat.y, home), w.reach(mat.x - 4, mat.y, home), w.reach(6, 10)]).toEqual(['here', 'ends', 'closed']);
});

test('clearing what it shows always clears the way', () => {
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
  let blocked = 0;
  for (let n = 0; n < 60; n++) {
    const l = level(20);
    l.things[1].x = 18;
    l.grid.tiles.forEach((t, i) => {
      const x = i % 20, y = Math.floor(i / 20), r = random();
      if (l.things.some((o) => o.x === x && o.y === y)) return;
      if (r < 0.25) Object.assign(t, { ground: 'water', water: true }); else if (r < 0.55) l.things.push({ kind: r < 0.5 ? 'spruce' : 'lantern', x, y });
    });
    const w = surveyWay(l);
    if (w.findings.length) blocked++;
    for (const s of w.stops) for (const p of s.spots) { l.things = l.things.filter((t) => t.x !== p.x || t.y !== p.y); Object.assign(tileAt(l.grid, p.x, p.y)!, { ground: 'grass', water: false }); }
    expect(surveyWay(l).findings).toEqual([]);
  }
  expect(blocked).toBeGreaterThan(20);
});

test('looking does not change the level', () => {
  const l = level();
  column(l, 5, { ground: 'water', water: true });
  const was = JSON.stringify(writeLevel(l));
  surveyWay(l);
  expect(JSON.stringify(writeLevel(l))).toBe(was);
  expect(readLevel(JSON.parse(was))).toEqual(l);
});

/** Can feet really get from the middle of one tile to the middle of the next, one px at a time? */
const canWalk = (l: Level, from: number[], to: number[], round = 9) => {
  const trunks = l.things.filter((t) => t.kind === 'spruce').map((t) => ({ ...footOf(t), z: 0 })), at = ([x, y]: number[]) => ({ x: x * 16 + 8, y: y * 16 + 11 });
  const start = at(from), goal = at(to), seen = new Set<string>(), next = [start];
  for (const p of next) {
    if (p.x === goal.x && p.y === goal.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const q = { x: p.x + dx / 2, y: p.y + dy / 2 }, k = `${q.x},${q.y}`;
      if (seen.has(k) || Math.min(q.x, q.y) < Math.min(start.x, start.y, goal.x, goal.y) - round || Math.max(q.x, q.y) > Math.max(start.x, start.y, goal.x, goal.y) + round) continue;
      seen.add(k);
      if (fitsFeet(l.grid, q, { w: 12, h: 6 }, trunks, p)) next.push(q);
    }
  }
  return false;
};
const CORNERS = [-4, 4].flatMap((x) => [-4, 4].map((y) => ({ x, y })));
const tree = (x: number, y: number, plant = {}): Thing => ({ kind: 'spruce', x, y, plant });

test('trees off the middle never narrow the way between two tiles side by side', () => {
  for (const plant of CORNERS) {
    const l = level();
    for (let n = 3; n < 8; n++) l.things.push(tree(n, 4, plant), tree(n, 6, plant)); // a lane from west to east
    expect(canWalk(l, [3, 5], [7, 5])).toBe(true);
    const m = level();
    for (let n = 3; n < 8; n++) m.things.push(tree(4, n, plant), tree(6, n, plant)); // and one from north to south
    expect(canWalk(m, [5, 3], [5, 7])).toBe(true);
  }
});

test('two trees at a corner may lean together and close the gap, and where the check sees one the game has room', () => {
  let shut = 0;
  const both = level(4);
  both.things = [tree(2, 1), tree(1, 2)];
  expect([squeeze(both.things[0], both.things[1]), canWalk(both, [1, 1], [2, 2])]).toEqual([true, true]);
  for (const a of CORNERS) for (const b of CORNERS) {
    const l = level(4), p = tree(2, 1, a), q = tree(1, 2, b);
    l.things = [{ kind: 'start', x: 1, y: 1 }, { kind: 'exit', x: 2, y: 2 }, p, q, ...[[0, 1], [0, 2], [0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3]].map(([x, y]) => tree(x, y))];
    if (squeeze(p, q)) expect(canWalk(l, [1, 1], [2, 2])).toBe(true); // it is a hair stricter than the game, never looser
    expect(surveyWay(l).findings.length).toBe(squeeze(p, q) ? 0 : 1);
    shut += +!squeeze(p, q);
  }
  expect(shut).toBeGreaterThan(0);
});

test('with trees anywhere on their tiles the check never sees a way that the game does not have', () => {
  let seed = 11;
  const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32, any = () => Math.floor(random() * 16) - 8;
  let open = 0, shut = 0;
  for (let n = 0; n < 80; n++) {
    const l = level(5);
    l.things = [{ kind: 'start', x: 0, y: 2 }, { kind: 'exit', x: 4, y: 2 }];
    for (let y = 0; y < 5; y++) for (let x = 1; x < 4; x++) if (random() < 0.62) l.things.push(tree(x, y, { x: any(), y: any() }));
    const way = surveyWay(l).findings.length === 0;
    const real = canWalk(l, [0, 2], [4, 2], 40);
    if (way) { open++; expect(real).toBe(true); } else if (!real) shut++;
  }
  expect(Math.min(open, shut)).toBeGreaterThan(5); // it may see a tight way as closed, never the other way round
});

test('says so when something stands on the start', () => {
  const l = level();
  l.things.push(tree(2, 5, { x: -8 }));
  expect(surveyWay(l).findings).toEqual([{ text: 'Something stands so close to the start that the squad is stuck in it.', stops: [{ why: 'tree', spots: [{ x: 1, y: 5 }] }] }]);
});
