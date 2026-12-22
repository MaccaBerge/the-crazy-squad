import { beforeEach, expect, test } from 'vitest';
import { IsoNavigation } from '../ai/isoNavigation';
import { TILE } from './constants';
import { alignCrossing, moveFeet, passable, tileAt } from './iso';
import { newLevel, readLevel, toIsoLevel, writeLevel, type Level } from './levelFile';
import { problems } from './way';
import { edgeOf, POWER, riseOf, Secrets, WALL } from './secrets';

let l: Level;
beforeEach(() => { l = newLevel('x', 12); });
const copy = (k: Level) => JSON.parse(JSON.stringify(writeLevel(k)));
const at = (x: number, y: number) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
const run = (done: number[] = []) => { const level = toIsoLevel(l); return { grid: level.grid, secrets: new Secrets(level.secrets!, level.grid, done) }; };

test('secrets come back from the file, make it format 6, and hold only what is not as usual', () => {
  l.things.push({ kind: 'hidden', x: 1, y: 1, secret: { as: 'rock', plain: true } }, { kind: 'wall', x: 3, y: 1 }, { kind: 'chest', x: 5, y: 1, secret: { holds: 'power' } });
  expect(copy(l).format).toBe(6);
  expect(readLevel(copy(l))).toEqual(l);
  l.things = [{ kind: 'hidden', x: 1, y: 1, secret: { as: 'spruce', plain: false } }, { kind: 'chest', x: 2, y: 2, secret: { holds: 'health' } }];
  expect(copy(l).things).toEqual([{ kind: 'hidden', x: 1, y: 1 }, { kind: 'chest', x: 2, y: 2 }]);
  l.things = [{ kind: 'scene', x: 1, y: 1, scene: { start: 'treats', size: 1, steps: [] } }];
  expect(copy(l).format).toBe(6);
  l.things = [{ kind: 'treat', x: 1, y: 1 }];
  expect(copy(l).format).toBe(1);
});

test('a wall is as tall as the cliff it stands in, all along, and two steps on open ground', () => {
  l.things.push({ kind: 'wall', x: 5, y: 5 }, { kind: 'wall', x: 5, y: 6 }, { kind: 'wall', x: 5, y: 7 });
  expect(riseOf(l.grid, l.things, l.things[1])).toBe(2);
  tileAt(l.grid, 5, 4)!.h = 3;
  expect(l.things.slice(1).map((t) => riseOf(l.grid, l.things, t))).toEqual([3, 3, 3]);
});

test('a wall shuts its tile until it has taken enough, and stays down after a restart', () => {
  l.things.push({ kind: 'wall', x: 5, y: 5 }, { kind: 'wall', x: 5, y: 6 });
  const { grid, secrets } = run(), [a, b] = secrets.walls;
  expect(passable(grid, 4, 5, 5, 5)).toBe(false);
  expect(secrets.strike(a, 10)).toEqual({ cracks: 1 });
  expect(secrets.strike(a, WALL - 11)).toEqual({ cracks: 2 });
  expect(secrets.strike(a, 1)).toEqual({ fell: true, found: true });
  expect(passable(grid, 4, 5, 5, 5)).toBe(true);
  expect(secrets.count).toEqual([1, 1]);
  expect(secrets.strike(b, WALL)).toEqual({ fell: true, found: false }); // the same secret
  const again = run([...secrets.done]);
  expect([again.secrets.walls, passable(again.grid, 4, 5, 5, 5)]).toEqual([[], true]);
});

test('a shot hits the wall it stopped at, and a blade reaches it only from the ground in front', () => {
  l.things.push({ kind: 'wall', x: 5, y: 5 });
  const { secrets } = run(), [w] = secrets.walls;
  expect(secrets.wallBeside({ x: 5 * TILE - 1, y: 5.5 * TILE })).toBe(w);
  expect(secrets.wallBeside({ x: 5 * TILE - 6, y: 5.5 * TILE })).toBeUndefined();
  expect(Math.floor(edgeOf(w, at(3, 5)).x / TILE)).toBe(4);
});

test('a hidden path is walked through, found once, and not seen through', () => {
  l.things.push({ kind: 'hidden', x: 5, y: 5 }, { kind: 'hidden', x: 6, y: 5 });
  const { grid, secrets } = run(), nav = new IsoNavigation(grid, []);
  expect(passable(grid, 4, 5, 5, 5)).toBe(true);
  expect([secrets.walk(at(4, 5)), secrets.walk(at(5, 5)), secrets.walk(at(6, 5)), secrets.walk(at(5, 5))]).toEqual([false, true, false, false]);
  expect(nav.sees(at(3, 5), at(9, 5))).toBe(false);
  expect(nav.sees(at(4, 5), at(5, 5))).toBe(true); // in it, but not behind it
});

test('a chest gives its power until the run ends, also after a restart', () => {
  l.things.push({ kind: 'chest', x: 5, y: 5, secret: { holds: 'power' } });
  const { secrets } = run(), chest = secrets.chestAt(at(4, 5))!;
  expect([secrets.power, secrets.count]).toEqual([1, [0, 0]]);
  secrets.open(chest);
  expect([secrets.chestAt(at(4, 5)), secrets.power, run([...secrets.done]).secrets.power]).toEqual([undefined, POWER, POWER]);
});

test('the check knows a cracked wall can be broken, and a scene that waits for every treat', () => {
  for (let y = 0; y < 12; y++) l.grid.tiles[y * 12 + 8].h = 2;
  l.grid.tiles[6 * 12 + 8].h = 0;
  l.things.push({ kind: 'exit', x: 10, y: 6 }, { kind: 'wall', x: 8, y: 6 });
  expect(problems(l)).toEqual([]);
  l.things.push({ kind: 'gate', x: 9, y: 6, id: 1 });
  for (let y = 0; y < 12; y++) if (y !== 6) l.grid.tiles[y * 12 + 9].h = 2;
  expect(problems(l)).toHaveLength(1);
  l.things.push({ kind: 'treat', x: 2, y: 2 }, { kind: 'scene', x: 1, y: 1, id: 2, scene: { start: 'treats', size: 1, steps: [{ do: 'open', gate: 1 }] } });
  expect(problems(l)).toEqual([]);
});

test('walking a little beside a one tile opening slides you in, but a wide one leaves you be', () => {
  for (const y of [3, 4, 6, 7]) tileAt(l.grid, 5, y)!.h = 2;
  l.things.push({ kind: 'hidden', x: 5, y: 5, secret: { as: 'rock' } });
  const { grid } = run(), body = { w: 10, h: 6 };
  const walk = (y: number) => {
    let p = { x: 4.2 * TILE, y };
    for (let i = 0; i < 40; i++) { const d = alignCrossing(grid, p, 1, 0, body); p = moveFeet(grid, p, d.x, d.y, body); }
    return p;
  };
  for (const y of [5.1, 5.3, 5.5, 5.9]) expect(walk(y * TILE).x).toBeGreaterThan(6 * TILE);
  tileAt(grid, 5, 4)!.h = 0;
  expect(walk(5.1 * TILE).y).toBe(5.1 * TILE);
});
