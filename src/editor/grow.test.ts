import { beforeEach, expect, test } from 'vitest';
import { reachable } from '../world/iso';
import { newLevel, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { problems } from '../world/way';
import { isTree, standsAt, understory, type ValleyArt } from '../world/valleyNature';
import { LevelDoc } from './document';
import { brush, paint, place, sameGround, setHeights, shift, stand } from './edit';
import { clearPlants, grow, keepWild, leavesAWay, loosen, MIXES, Planting, startGrowth, wildPlants, type Growth, type MixName } from './grow';
import { lookAct, plantAct, startPlants } from './plantPanel';

let l: Level;
beforeEach(() => { l = newLevel('x', 32); });
const all = (level: Level) => level.grid.tiles.map((_, i) => ({ x: i % level.grid.w, y: Math.floor(i / level.grid.w) }));
const only = (kind: ValleyArt, change: Partial<Growth> = {}): Growth => ({ ...startGrowth('forest'), mix: { spruce: 0, birch: 0, fern: 0, heather: 0, granite: 0, [kind]: 100 }, tall: 0, groups: 0, ...change });
const tree = (t: Thing) => isTree(t.kind as ValleyArt);

/** Tiles the squad reaches from the start when every tree fills its tile. */
function open(level: Level) {
  const { grid, things } = level, shut = new Set(things.filter(tree).map((t) => t.y * grid.w + t.x)), s = things.find((t) => t.kind === 'start')!;
  const seen = new Set([s.y * grid.w + s.x]);
  for (const k of seen) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = k % grid.w, y = Math.floor(k / grid.w), n = (y + dy) * grid.w + x + dx;
    if (x + dx >= 0 && x + dx < grid.w && y + dy >= 0 && y + dy < grid.h && !shut.has(n) && reachable(grid, x, y, x + dx, y + dy)) seen.add(n);
  }
  return { seen, shut };
}

test('the same settings grow the same plants, and shuffling grows others', () => {
  const plants = (seed: number) => grow(newLevel('x', 32), all(l), startGrowth('forest', seed)).things;
  expect(plants(1)).toEqual(plants(1));
  expect(plants(1)).not.toEqual(plants(2));
});

test('the amount, the mix, the size and the colour are what was asked for', () => {
  const many = grow(l, all(l), only('fern', { amount: 50, vary: 0, loose: 0, size: 130, colour: 'gold' })).things;
  expect(many.length / 1024).toBeGreaterThan(0.42);
  expect(many.length / 1024).toBeLessThan(0.58);
  expect(new Set(many.map((t) => JSON.stringify([t.kind, t.plant])))).toEqual(new Set(['["fern",{"size":130,"colour":"gold"}]']));
  const rocks = grow(newLevel('x', 32), all(l), only('granite', { colour: 'red', vary: 0, loose: 0 })).things;
  expect(rocks.length && rocks.every((t) => !t.plant)).toBe(true); // rocks have no leaves
});

test('groups leave clearings but about as many plants', () => {
  const spread = (groups: number) => {
    const level = newLevel('x', 48), { things } = grow(level, all(level), only('fern', { amount: 30, groups }));
    const blocks = Array.from({ length: 144 }, (_, i) => things.filter((t) => t.x >> 2 === i % 12 && t.y >> 2 === Math.floor(i / 12)).length);
    return { n: things.length, empty: blocks.filter((b) => !b).length };
  };
  const even = spread(0), clumps = spread(100);
  expect(clumps.empty).toBeGreaterThan(even.empty + 10);
  expect(Math.abs(clumps.n / even.n - 1)).toBeLessThan(0.3);
});

test('a forest as thick as it gets still lets the squad walk everywhere', () => {
  for (const seed of [1, 2, 3]) {
    const level = newLevel('x', 32);
    paint(level, all(level).filter((c) => c.x === 20 && c.y !== 9), 'water', 'auto'); // a river with one way over
    setHeights(level, all(level).filter((c) => c.x < 8), () => 1, 'auto');
    place(level, 'stairs', 8, 16);
    place(level, 'exit', 30, 30);
    grow(level, all(level), only('spruce', { amount: 100, seed, clear: 0 }));
    const { seen, shut } = open(level);
    expect(shut.size).toBeGreaterThan(200);
    expect(level.grid.tiles.every((t, i) => t.water || shut.has(i) || seen.has(i))).toBe(true);
    expect(problems(level)).toEqual([]);
  }
});

test('without that rule trees can close the way, and the level says so', () => {
  place(l, 'exit', 30, 30);
  grow(l, all(l), only('spruce', { amount: 100, way: false }));
  expect(problems(l)).toEqual(['Trees block the way from the start to the exit.']);
});

test('a tree goes in the open, but not in a gap', () => {
  expect(leavesAWay(l.grid, new Set(), 5, 5)).toBe(true);
  expect(leavesAWay(l.grid, new Set([5 * 32 + 4, 5 * 32 + 6]), 5, 5)).toBe(false);
});

test('plants keep off paths, water, stairs and whatever stands there', () => {
  paint(l, all(l).filter((c) => c.y === 10), 'path', 'auto');
  paint(l, all(l).filter((c) => c.x === 20), 'water', 'auto');
  place(l, 'cabin', 2, 20);
  place(l, 'treat', 25, 25);
  const { things, tall } = grow(l, all(l), { ...startGrowth('forest'), amount: 100, tall: 100, groups: 0, clear: 2 });
  const spots = l.things.filter((t) => t.kind !== 'cabin').map((t) => t.y * 32 + t.x);
  expect(new Set(spots).size).toBe(spots.length);
  expect(things.some((t) => t.x === 20 || (t.x < 5 && t.x > 1 && t.y > 19 && t.y < 23))).toBe(false);
  expect(things.filter(tree).every((t) => t.y < 8 || t.y > 11)).toBe(true);
  expect(tall.every((k) => l.grid.tiles[k].ground === 'grass')).toBe(true);
});

test('the area planted last follows the settings, and nothing else does', () => {
  place(l, 'birch', 5, 5);
  const area = brush(l.grid, { x: 6, y: 6 }, 9), last = new Planting(l);
  last.add(area, only('fern', { amount: 80, tall: 50 }));
  last.again(only('heather', { amount: 40 }));
  expect(l.things.map((t) => t.kind).filter((k) => k !== 'heather')).toEqual(['start', 'birch']);
  expect(l.grid.tiles.some((t) => t.tall)).toBe(false);
  last.again(only('fern', { amount: 0 }));
  expect(l.things).toHaveLength(2);
});

test('planting twice over the same spot adds nothing', () => {
  const area = brush(l.grid, { x: 6, y: 6 }, 9), g = startGrowth('bushes');
  grow(l, area, g);
  const n = l.things.length;
  grow(l, area, g);
  expect(l.things).toHaveLength(n);
});

test('a large brush is round, and filling looks past tall grass', () => {
  expect(brush(l.grid, { x: 10, y: 10 }, 9).length).toBeLessThan(75);
  l.grid.tiles[40].tall = true;
  expect(sameGround(l.grid, { x: 0, y: 0 }, false)).toHaveLength(1024);
  expect(sameGround(l.grid, { x: 0, y: 0 })).toHaveLength(1023);
});

test('clearing takes plants and tall grass, and leaves the rest', () => {
  place(l, 'treat', 6, 6);
  const area = brush(l.grid, { x: 6, y: 6 }, 5);
  grow(l, area, { ...startGrowth('bushes'), amount: 100, tall: 100, groups: 0 });
  clearPlants(l, area);
  expect(l.things.map((t) => t.kind)).toEqual(['start', 'treat']);
  expect(l.grid.tiles.some((t) => t.tall)).toBe(false);
});

test('wild plants grow as much, as little and of what you choose', () => {
  const n = () => wildPlants(l).length, usual = n();
  expect(understory(l.grid)).toEqual(understory(l.grid, l.wild));
  l.wild.open = 250;
  expect(n()).toBeGreaterThan(usual * 1.7);
  l.wild.without = ['fern', 'granite'];
  expect(new Set(wildPlants(l).map((p) => p.kind))).toEqual(new Set(['heather']));
  l.wild.open = 0;
  expect(n()).toBe(0);
});

test('wild plants can be kept as plants of your own', () => {
  const wild = wildPlants(l).filter((p) => p.tx !== 16 || p.ty !== 16);
  keepWild(l);
  expect(l.scatter).toBe(false);
  expect(l.things.slice(1).map((t) => [t.kind, t.x, t.y])).toEqual(wild.map((p) => [p.kind, p.tx, p.ty]));
});

test('a level remembers it all, and only then needs the newest editor', () => {
  place(l, 'birch', 5, 5);
  expect(writeLevel(l)).toMatchObject({ format: 1 });
  l.things[1].plant = { size: 140, colour: 'gold' };
  l.wild.water = 200;
  l.wild.seed = 3;
  const file = writeLevel(l), back = readLevel(JSON.parse(JSON.stringify(file)));
  expect(file).toMatchObject({ format: 8, wild: { water: 200, seed: 3 } });
  expect(back.things[1]).toEqual({ kind: 'birch', x: 5, y: 5, plant: { size: 140, colour: 'gold' } });
  expect(back.wild).toEqual(l.wild);
  expect(readLevel({ ...file, wild: { water: 'x', without: ['spruce'] }, things: [{ kind: 'fern', x: 1, y: 1, plant: { size: 9000, colour: 'blue' } }] })).toMatchObject({ wild: { water: 100, without: [] }, things: [{ plant: { size: 160 } }] });
});

test('the panel: a slider regrows the last area as one undo, and a mix starts afresh', () => {
  const doc = new LevelDoc(l), p = startPlants(), area = brush(l.grid, { x: 8, y: 8 }, 9);
  let last!: Planting;
  doc.edit((level) => { last = new Planting(level); last.add(area, p.growth); });
  p.last = true;
  const before = doc.level.things.length;
  for (const v of ['60', '80', '100']) plantAct(doc, p, 'grow-amount', v, () => last.again(p.growth));
  doc.commit();
  expect(doc.level.things.length).toBeGreaterThan(before);
  expect(p.mix).toBeUndefined();
  doc.undo();
  expect(doc.level.things).toHaveLength(before);
  for (const m of Object.keys(MIXES) as MixName[]) { plantAct(doc, p, 'mix', m, () => {}); expect(p.growth).toMatchObject(MIXES[m]); }
  plantAct(doc, p, 'grow-spruce', '77', () => {});
  expect(MIXES.rocks.mix.spruce).toBe(0); // the ready mixes stay as they are
});

test('one plant gets a size and a colour, and back', () => {
  const doc = new LevelDoc(l), t = place(l, 'birch', 3, 3) as Thing;
  lookAct(doc, t, 'plant-size', '120');
  doc.commit();
  lookAct(doc, t, 'plant-colour', 'red');
  expect(t.plant).toEqual({ size: 120, colour: 'red' });
  lookAct(doc, t, 'plant-usual', '');
  expect('plant' in t).toBe(false);
});

test('plants stand off the middle of their tiles, on their own tile, and a trunk less than a bush', () => {
  const { things } = grow(l, all(l), startGrowth('forest')), off = things.map((t) => standsAt(t.kind as ValleyArt, t.plant));
  expect(off.filter((o) => o.x || o.y).length / things.length).toBeGreaterThan(0.9);
  things.forEach((t, i) => expect(Math.max(Math.abs(off[i].x), Math.abs(off[i].y))).toBeLessThanOrEqual(tree(t) ? 4 : 7));
  const flat = grow(newLevel('x', 32), all(l), { ...startGrowth('forest'), loose: 0 }).things;
  expect(flat.every((t) => !t.plant?.x && !t.plant?.y)).toBe(true);
  expect(flat.map((t) => [t.kind, t.x, t.y])).toEqual(things.map((t) => [t.kind, t.x, t.y])); // the same forest
});

test('plants lean away from water, cliffs and paths', () => {
  l.grid.tiles.forEach((t, i) => { if (i % 32 === 10) Object.assign(t, { ground: 'water', water: true }); if (i % 32 >= 20) t.h = 2; if (i % 32 === 5) t.path = true; });
  const { things } = grow(l, all(l), only('fern', { amount: 90 })), side = (x: number) => things.filter((t) => t.x === x).map((t) => t.plant?.x ?? 0);
  expect(side(9).length && Math.max(...side(9))).toBe(0);
  expect(Math.min(...side(11))).toBe(0);
  expect(Math.max(...side(19))).toBe(0);
  expect(side(3).length && Math.max(...side(3))).toBeGreaterThan(0);
  loosen(l, 100, 1);
  expect(Math.max(0, ...side(4))).toBe(0);
  expect(Math.max(...side(15))).toBeGreaterThan(3);
});

test('a level with such a plant needs format 11, and gets it back as it was', () => {
  const t = place(l, 'fern', 4, 4) as Thing, far = place(l, 'spruce', 6, 6) as Thing;
  expect(writeLevel(l).format).toBe(1);
  stand(t, { x: 6.6, y: -20 }), stand(far, { x: 7, y: 0.2 });
  expect([t.plant, far.plant]).toEqual([{ x: 7, y: -8 }, { x: 7 }]);
  expect(writeLevel(l).format).toBe(13); // further out than format 11 knows
  stand(t, { x: 7, y: -7 }), stand(far, { x: 4, y: 0 });
  const file = writeLevel(l);
  expect(file.format).toBe(11);
  expect(readLevel(JSON.parse(JSON.stringify(file))).things).toEqual(l.things);
  shift(l, t, 5, 4), stand(t, { x: 0, y: 0 });
  expect('plant' in t).toBe(false);
});

test('all plants can go off the grid and back, and no way closes', () => {
  // A wall of trees that can only be crossed by squeezing past them at a corner.
  l.things = [{ kind: 'start', x: 2, y: 16 }, { kind: 'exit', x: 29, y: 16 }];
  for (let y = 0; y < 32; y++) for (const x of [8, 16, 24]) l.things.push({ kind: 'spruce', x: x + (y % 2), y });
  l.things.push({ kind: 'fern', x: 3, y: 3, plant: { size: 120 } });
  expect(problems(l)).toEqual([]);
  for (let seed = 0; seed < 20; seed++) {
    loosen(l, 100, seed);
    expect(problems(l)).toEqual([]);
    expect(l.things.filter((t) => t.plant?.x || t.plant?.y).length).toBeGreaterThan(25);
  }
  loosen(l, 0, 0);
  expect(l.things.filter((t) => t.plant)).toEqual([{ kind: 'fern', x: 3, y: 3, plant: { size: 120 } }]);
});

test('wild plants stand loosely in the twilight look only, and stay so when kept', () => {
  const loose = (level: Level) => wildPlants(level).filter((p) => p.look?.x || p.look?.y).length;
  l.scatter = true, l.wild.open = 300;
  expect(loose(l)).toBe(0);
  l.look = 'twilight';
  expect(loose(l)).toBeGreaterThan(10);
  const n = loose(l);
  keepWild(l);
  expect(l.things.filter((t) => t.plant?.x || t.plant?.y)).toHaveLength(n);
});
