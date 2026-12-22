import { expect, test } from 'vitest';
import { TILE } from './constants';
import { passable, tileAt } from './iso';
import { newLevel, placeId, readLevel, toIsoLevel, writeLevel, type Level, type Thing } from './levelFile';
import { problems } from './way';
import { FLOOR, hasFloor, newRoom, NOTHING, ROOM_SIZE, roomAt, roomLevel, shell, turned, type Shell } from './rooms';

/** A level with a cabin at (4, 4) whose door opens on (7, 5), and an exit in the corner. */
function homestead(...more: Thing[]): { level: Level; room: Level; cabin: Thing } {
  const level = newLevel('Home', 16), room = newRoom(), cabin: Thing = { kind: 'cabin', x: 4, y: 4, inside: room };
  level.things.push({ kind: 'exit', x: 15, y: 15 }, cabin);
  room.things.push(...more);
  return { level, room, cabin };
}
const again = (l: Level) => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));
const drawn = (rows: string[]) => { const grid = { w: rows[0].length, h: rows.length, tiles: rows.flatMap((r) => [...r].map((c) => (c === '#' ? FLOOR() : NOTHING()))) }; return shell(grid, 'wood').map((s: Shell) => `${s.frame}${s.flip ? '/' : ''} ${s.x},${s.y}`); };

test('a building keeps its inside in the file, and only such a level needs the new format', () => {
  const { level, room, cabin } = homestead({ kind: 'treat', x: 7, y: 9 }, { kind: 'k9-cop', x: 10, y: 10, dog: { walk: [[8, 10]] } });
  room.room = { look: 'stone', light: 'dark' };
  expect(writeLevel(level).format).toBe(9);
  const back = again(level).things.find((t) => t.kind === 'cabin')!.inside!;
  expect(back.room).toEqual(room.room);
  expect(back.things).toEqual(room.things);
  expect(back.grid).toEqual(room.grid);
  delete cabin.inside;
  expect(writeLevel(level).format).toBe(1);
  level.things.push({ kind: 'cabin', x: 10, y: 10 });
  expect(writeLevel(level).format).toBe(9);
});

test('a level without rooms is played on its own grid, as before', () => {
  const l = newLevel('Plain', 16);
  l.things.push({ kind: 'cabin', x: 4, y: 4 });
  const played = toIsoLevel(l);
  expect(played.grid.w).toBe(16);
  expect(played.yard).toBe(played.grid);
  expect(played).toMatchObject({ cabins: [{ x: 4, y: 4 }], rooms: [] });
});

test('nature and exits stay outside, furniture inside', () => {
  const file = writeLevel(homestead({ kind: 'spruce', x: 8, y: 8 }).level);
  expect(() => readLevel(file)).toThrow('unknown');
  const l = newLevel('Odd', 16);
  l.things.push({ kind: 'bed', x: 2, y: 2 });
  expect(() => readLevel(writeLevel(l))).toThrow('unknown');
});

test('a room without a doormat or a floor gets one', () => {
  const { level, room } = homestead();
  room.things = [];
  expect(again(level).things[2].inside!.things).toMatchObject([{ kind: 'mat' }]);
  room.grid.tiles = room.grid.tiles.map(NOTHING);
  expect(again(level).things[2].inside!.grid.tiles.filter((t) => !t.off)).toHaveLength(1);
});

test('the game has the room on the same grid, out of sight, with nothing round it', () => {
  const { level } = homestead({ kind: 'treat', x: 7, y: 9 }, { kind: 'k9-cop', x: 10, y: 10, dog: { walk: [[8, 10]] } });
  const { grid, yard, rooms, run, dogs } = toIsoLevel(level), [r] = rooms!;
  expect(yard).toMatchObject({ w: 16, h: 16 });
  expect(yard!.tiles[5 * 16 + 7]).toBe(tileAt(grid, 7, 5)); // a gate that opens, opens for both
  expect(r).toMatchObject({ w: 7, h: 6, door: { x: 7, y: 5 }, mat: { x: r.x + 6, y: 3 } });
  expect(r.x - r.h).toBeGreaterThan(16 + 25);
  expect(run!.pickups[0]).toMatchObject({ x: (r.x + 1.5) * TILE, y: 3.5 * TILE });
  expect(dogs[0]).toMatchObject({ tx: r.x + 4, ty: 4, walk: [[r.x + 2, 4]] });
  expect(passable(grid, r.x + 6, 3, r.x + 7, 3)).toBe(false); // no way out through the open side
  expect(tileAt(grid, r.x + 3, 0)!.gate).toBe(true); // the fireplace is solid
  expect(tileAt(grid, r.x + 3, 3)!.gate).toBeFalsy(); // the rug isn't
  expect([roomAt(rooms!, r.x, 0), roomAt(rooms!, 5, 5)]).toEqual([0, -1]);
});

test('two buildings with the same inside do not mix up what is in them', () => {
  const { level, cabin } = homestead({ kind: 'hack', id: 1, x: 8, y: 8, opens: [2] }, { kind: 'gate', id: 2, x: 9, y: 8 }, { kind: 'treat', x: 7, y: 9 },
    { kind: 'scene', id: 3, x: 8, y: 10, scene: { start: 'solved', size: 1, puzzle: 1, steps: [{ do: 'open', gate: 2 }, { do: 'look', x: 9, y: 8, on: 2 }] } });
  level.things.push({ kind: 'gate', id: 1, x: 12, y: 1 }, { ...structuredClone(cabin), x: 10, y: 10 });
  const { run, rooms } = toIsoLevel(level), { puzzles, doors, scenes } = run!.story!;
  expect(rooms).toHaveLength(2);
  expect(new Set([...puzzles, ...doors, ...run!.pickups].map((p) => p.id)).size).toBe(7);
  for (const [i, r] of rooms!.entries()) {
    const door = doors.find((d) => d.id === puzzles[i].opens[0])!;
    expect(door).toMatchObject({ x: (r.x + 3) * TILE, y: 2 * TILE });
    expect(scenes[i]).toMatchObject({ cause: puzzles[i].id });
    expect(scenes[i].steps[0]).toMatchObject({ do: 'open', doors: [door.id] });
    expect(scenes[i].steps[1]).toMatchObject({ do: 'look', at: { x: (r.x + 3.5) * TILE } });
  }
  // By place, so what was found stays found when other things change.
  const treat = run!.pickups[0].id;
  level.things.unshift({ kind: 'treat', x: 1, y: 1 });
  expect(toIsoLevel(level).run!.pickups.map((p) => p.id)).toContain(treat);
  expect(new Set(run!.pickups.map((p) => p.id)).has(placeId({ kind: 'treat', x: 7, y: 9 }))).toBe(false);
});

test('the squad has to be able to reach what is inside', () => {
  const { level, room } = homestead({ kind: 'treat', x: 7, y: 9 });
  expect(problems(level)).toEqual([]);
  for (let y = 0; y < 6; y++) Object.assign(room.grid.tiles[(y + 6) * ROOM_SIZE + 9], NOTHING()); // a gap in the floor
  expect(problems(level)).toEqual(["The squad can't reach every treat."]);
  room.things = room.things.filter((t) => t.kind !== 'treat');
  Object.assign(level.grid.tiles[5 * 16 + 7], { water: true });
  expect(problems(level)).toEqual(["Something blocks a cabin's door, so the squad can't go inside."]);
});

test('the way to the exit can go through a room', () => {
  const { level, room } = homestead({ kind: 'hack', id: 1, x: 8, y: 9, opens: [] });
  room.things.push({ kind: 'exit', x: 8, y: 10 }); // not offered in the editor; stands in for something to reach
  level.things = level.things.filter((t) => t.kind !== 'exit');
  expect(problems(level)).toEqual([]);
});

test('walls stand along the far edges, and low ones where there is floor behind', () => {
  const one = drawn(['####', '####', '####']);
  expect(one.filter((s) => s.startsWith('wood-wall-'))).toHaveLength(7);
  expect(one).toContain('wood-corner 0,0');
  expect(one.filter((s) => s.startsWith('wood-end'))).toEqual(['wood-end/ 3,0', 'wood-end 0,2']);
  const two = drawn(['####', '....', '####']);
  expect(two.filter((s) => s.startsWith('wood-wall-low'))).toEqual(['0', '1', '2', '3'].map((x) => `wood-wall-low-${x}/ ${x},2`));
});

test('furniture turns its back to the wall beside it', () => {
  const { grid } = newRoom();
  expect([turned(grid, 'bed', 8, 6), turned(grid, 'bed', 6, 8), turned(grid, 'bed', 8, 8), turned(grid, 'table', 8, 6)]).toEqual([false, true, undefined, undefined]);
  expect([turned(grid, 'bookcase', 8, 6), turned(grid, 'window', 6, 8)]).toEqual([true, false]);
  expect(hasFloor(grid, 5, 8)).toBe(false);
  expect(roomLevel({ look: 'wood', light: 'dim' }, grid, []).room).toBeDefined();
});
