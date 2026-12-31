import { expect, test } from 'vitest';
import { isoRun } from './isoRun';
import { isoTestLevel } from './isoTestLevel';
import { fromIsoLevel, newLevel, readLevel, toIsoLevel, writeLevel, type Level } from './levelFile';
import { problems } from './way';
import { DEFAULT_LIGHT } from './lighting';
import { TILE } from './constants';
import { tileAt } from './iso';

const sample = () => { const l = isoTestLevel(); return fromIsoLevel(l, isoRun(l.grid)); };
const copy = (l: Level) => JSON.parse(JSON.stringify(writeLevel(l)));

test('a level comes back from its file exactly as it was', () => {
  const l = sample();
  l.look = 'summer';
  l.grid.tiles[5].piece = 'p7';
  l.grid.tiles[6].piece = 's511';
  l.things.push({ kind: 'fern', x: 1, y: 1, flip: true });
  expect(readLevel(copy(l))).toEqual(l);
});

test('the test level keeps its terrain, enemies and start on the way through the editor', () => {
  const made = isoTestLevel(), played = toIsoLevel(readLevel(copy(sample())));
  expect(played.grid.tiles.map((t) => [t.h, !!t.water, t.ramp])).toEqual(made.grid.tiles.map((t) => [t.h, !!t.water, t.ramp]));
  expect(played.dogs).toEqual(made.dogs);
  expect(played.cabins).toEqual(made.cabins);
  expect([played.spawn.x, played.spawn.y].map((n) => Math.floor(n / TILE))).toEqual([made.spawn.x, made.spawn.y].map((n) => Math.floor(n / TILE)));
  expect(problems(sample())).toEqual([]);
});

test('files that are not levels are refused in plain words', () => {
  for (const no of [null, 3, {}, { format: 99 }]) expect(() => readLevel(no)).toThrow('not a Crazy Squad level');
  const bad = (change: (f: ReturnType<typeof writeLevel>) => void) => { const f = copy(newLevel('x', 8)); change(f); return () => readLevel(f); };
  expect(bad((f) => f.heights.pop())).toThrow('wrong size');
  expect(bad((f) => { f.path = []; })).toThrow('wrong size');
  expect(bad((f) => { f.heights[2] = '00z00000'; })).toThrow('Tile 2,2');
  expect(bad((f) => { f.ground[1] = '?.......'; })).toThrow('Tile 0,1');
  expect(bad((f) => f.things.push({ kind: 'dragon' as 'exit', x: 1, y: 1 }))).toThrow('dragon');
  expect(bad((f) => f.things.push({ kind: 'exit', x: 99, y: 1 }))).toThrow('unknown');
});

test('light is kept, left out when it is the usual, and never stops a level from opening', () => {
  const l = newLevel('x', 8);
  expect(copy(l)).not.toHaveProperty('light');
  l.light = { ...DEFAULT_LIGHT, time: 23.5, moves: false, mist: 'thick' };
  expect(copy(l).light).toEqual({ time: 23.5, moves: false, mist: 'thick' });
  expect(readLevel(copy(l)).light).toEqual(l.light);
  expect(readLevel({ ...copy(l), light: { time: 'late', mist: 7 } }).light).toEqual(DEFAULT_LIGHT);
});

test('a level is format 2 only when it uses something format 1 never had, so an older editor cannot lose it', () => {
  const l = newLevel('x', 8);
  expect(copy(l).format).toBe(1);
  l.things.push({ kind: 'lantern', x: 1, y: 1 });
  expect(copy(l).format).toBe(2);
  expect(toIsoLevel(readLevel(copy(l))).lights).toEqual([{ kind: 'lantern', tx: 1, ty: 1 }]);
  l.things.pop();
  l.light.moves = false;
  expect(copy(l).format).toBe(2);
});

test('a look that does not exist is dropped, the tile stays', () => {
  const f = copy(newLevel('x', 8));
  f.pieces = { '1,1': 'p99', '2,1': 's600', '3,1': 'p3' };
  expect(readLevel(f).grid.tiles.map((t) => t.piece).filter(Boolean)).toEqual(['p3']);
});

test('the cabin is solid in the game but not in the level itself', () => {
  const l = newLevel('x', 12);
  l.things.push({ kind: 'cabin', x: 1, y: 1 });
  expect(tileAt(toIsoLevel(l).grid, 3, 3)!.gate).toBe(true);
  expect(tileAt(l.grid, 3, 3)!.gate).toBeUndefined();
});

test('says what stops the squad from finishing', () => {
  const l = newLevel('x', 12);
  expect(problems(l)).toEqual(['There is no exit yet.']);
  l.things.push({ kind: 'exit', x: 10, y: 6 }, { kind: 'treat', x: 11, y: 6 });
  expect(problems(l)).toEqual([]);
  for (let y = 0; y < 12; y++) l.grid.tiles[y * 12 + 8] = { h: 0, ground: 'water', water: true };
  expect(problems(l)).toEqual(["The squad can't walk from the start to the exit.", "The squad can't reach every treat."]);
  l.grid.tiles[6 * 12 + 8] = { h: 0, ground: 'bridge' };
  expect(problems(l)).toEqual([]);
});

// Every level that ships with the game.
const files = import.meta.glob<string>('../../public/assets/levels/*.json', { query: '?raw', import: 'default', eager: true });
for (const [name, text] of Object.entries(files))
  test(`${name.split('/').at(-1)} can be played to the end`, () => {
    expect(problems(readLevel(JSON.parse(text)))).toEqual([]);
  });

test('a treat keeps its id when the level around it changes', () => {
  const l = newLevel('x', 12);
  l.things.push({ kind: 'treat', x: 3, y: 2 });
  const id = toIsoLevel(l).run!.pickups[0].id;
  l.things.unshift({ kind: 'exit', x: 1, y: 1 }, { kind: 'treat', x: 9, y: 9 });
  expect(toIsoLevel(l).run!.pickups.map((p) => p.id)).toContain(id);
});

test('lamp settings, sunbeams, mood and weather come back, and make a level format 3', () => {
  const l = newLevel('x', 8);
  l.things.push({ kind: 'lantern', x: 1, y: 1, lamp: { colour: 'blue', reach: 150 } });
  expect(copy(l).format).toBe(3);
  l.things.push({ kind: 'sunbeam', x: 2, y: 2 });
  l.light.warmth = 40;
  l.weather = { rain: 'heavy', puddles: 'rain', leaves: 'some', wind: 'storm', blows: 'left', snow: 0, line: 0, drift: 40, builds: false, ice: false };
  expect(readLevel(copy(l))).toEqual(l);
  const played = toIsoLevel(readLevel(copy(l)));
  expect(played.lights).toEqual([{ kind: 'lantern', tx: 1, ty: 1, look: { colour: 'blue', reach: 150 } }]);
  expect([played.beams, played.weather, played.light?.warmth]).toEqual([[{ tx: 2, ty: 2 }], l.weather, 40]);
  for (const change of [(k: Level) => (k.light.day = 9), (k: Level) => (k.weather.wind = 'still'), (k: Level) => k.things.push({ kind: 'sunbeam', x: 3, y: 3 })]) {
    const one = newLevel('y', 8);
    change(one);
    expect(copy(one).format).toBe(3);
  }
});

test('tall grass comes back and makes a level format 4', () => {
  const l = newLevel('x', 8);
  l.grid.tiles[9].tall = true;
  expect(copy(l).format).toBe(4);
  expect(readLevel(copy(l))).toEqual(l);
  expect(toIsoLevel(l).grid.tiles[9].tall).toBe(true);
});
