import { expect, test } from 'vitest';
import { newLevel, type Thing } from '../world/levelFile';
import { TILE } from '../world/constants';
import { project, unproject } from '../world/iso';
import { gripsOf, pulled, seenGround } from './dogView';
import { mirrored } from './area';

const level = () => newLevel('x', 32), dog = (d: Thing['dog']): Thing => ({ kind: 'bruiser', x: 16, y: 16, dog: d });
/** Whether it sees the middle of this tile. */
const sees = (l: ReturnType<typeof level>, t: Thing, x: number, y: number) => seenGround(l, t, l.things).some((q) => {
  const p = q.map((c) => unproject(c.x, c.y)), at = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
  const side = p.map((a, i) => { const b = p[(i + 1) % 4]; return Math.sign((b.x - a.x) * (at.y - a.y) - (b.y - a.y) * (at.x - a.x)); });
  return side.every((s) => s >= 0) || side.every((s) => s <= 0);
});

test('it sees what it looks at, and not what is behind it, too far off or behind a wall', () => {
  const l = level(), t = dog({ cone: 90, sees: 8 });
  expect([sees(l, t, 20, 16), sees(l, t, 12, 16), sees(l, t, 26, 16)]).toEqual([true, false, false]);
  expect(sees(l, dog({ cone: 360, sees: 8 }), 12, 16)).toBe(true);
  for (let y = 10; y < 22; y++) l.grid.tiles[y * 32 + 19].h = 3;
  expect([sees(l, t, 18, 16), sees(l, t, 21, 16)]).toEqual([true, false]);
  l.things.push({ kind: 'gate', x: 16, y: 18 });
  const down = dog({ cone: 90, look: 90, sees: 8 });
  expect([sees(l, down, 16, 17), sees(l, down, 16, 21)]).toEqual([true, false]);
});

test('its handles turn it, and make its view wider and longer', () => {
  const l = level(), t = dog({ cone: 100 }), to = (x: number, y: number) => project((16.5 + x) * TILE, 16 * TILE + 11 + y * TILE);
  expect(pulled(l, t, 'turn', to(0, 4), 5).look).toBe(90);
  expect(pulled(l, t, 'turn', to(4, -4), 45)).toMatchObject({ look: 315, cone: 100 });
  expect(pulled(l, t, 'right', to(0, 6), 5)).toMatchObject({ cone: 180, sees: 6 });
  expect(pulled(l, t, 'left', to(-5, 0.1), 5).cone).toBe(360);
  expect(pulled(l, t, 'right', to(99, 0), 5)).toMatchObject({ cone: 30, sees: 18 });
  for (const [grip, p] of gripsOf(l, t)) expect(pulled(l, t, grip, p, 5)).toMatchObject({ cone: 100 });
});

test('in a mirrored copy it looks to the other side of the screen', () => {
  const l = level();
  l.things.push(dog({ cone: 90 })); // down to the right
  expect(mirrored(l).things.at(-1)!.dog!.look).toBe(90); // down to the left
});
