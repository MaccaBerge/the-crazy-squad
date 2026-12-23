import { expect, test } from 'vitest';
import { newPainterly, readLevel, writeLevel } from '../levelFile';
import { mirrored } from '../../editor/area';
import { project } from '../iso';
import { flora } from './pack';
import { put } from './parts';
import { placed } from './place';
import { boxOf, onGround, readTurn, solidOf, turned } from './turn';

test('angles are whole, and the short way round', () => {
  expect([0, 5, 180, 181, 270, -90, -180, 725.4, NaN, '9'].map(readTurn)).toEqual([0, 5, 180, -179, -90, -90, 180, 5, 0, 0]);
});
test('what it blocks turns as the picture does', () => {
  const log = flora('twilight-fallen-log'), at = { x: 5, y: 5 }, on = (turn: number) => { const p = placed(log, { ...at, turn }), foot = project(p.x, p.y, 0); return p.blockers.map((b) => { const q = project(b.x, b.y, 0); return [q.x - foot.x, q.y - foot.y] as const; }); };
  const was = on(0), now = on(50);
  was.forEach((p, i) => { const [x, y] = turned(p, 50); expect(now[i][0]).toBeCloseTo(x), expect(now[i][1]).toBeCloseTo(y); });
  expect(onGround([3, 4], 0)).toEqual([3, 4]);
  expect(boxOf([-1, -2, 3, 4], 90)).toEqual([-4, -1, 2, 3]);
});
test('nobody gets through where the turn pulls the circles apart', () => {
  const row = [[-9, 9], [0, 0], [9, -9]].map(([a, b]) => [a * 0.7, b * 0.7]);
  for (let deg = -175; deg <= 180; deg += 5) {
    const all = solidOf(row, false, deg), seen = new Set([0]), todo = [0];
    while (todo.length) { const i = todo.pop()!; all.forEach((q, j) => { if (!seen.has(j) && Math.hypot(q[0] - all[i][0], q[1] - all[i][1]) < 12) seen.add(j), todo.push(j); }); }
    expect(seen.size).toBe(all.length);
  }
});
test('a level keeps it, and an older editor refuses it', () => {
  const l = newPainterly('t', 12);
  l.things.push({ kind: 'twilight-fallen-log', x: 5, y: 5, turn: 50 }, { kind: 'twilight-spruce', x: 8, y: 8 });
  const f = writeLevel(l);
  expect(f.format).toBe(17);
  expect(readLevel(JSON.parse(JSON.stringify(f))).things.find((t) => t.kind === 'twilight-fallen-log')!.turn).toBe(50);
  delete l.things.at(-2)!.turn;
  expect(writeLevel(l).format).toBeLessThan(17);
  const s = mirrored({ look: l.look, grid: l.grid, things: [{ kind: 'twilight-fallen-log', x: 5, y: 5, turn: 50 }] } as never);
  expect(s.things[0]).toMatchObject({ flip: true, turn: -50 });
});
test('its parts stay the same, only their depth goes with the ground', () => {
  const g = newPainterly('t', 12).grid, a = flora('twilight-fallen-log'), one = put(g, a, { x: 5, y: 5 }), two = put(g, a, { x: 5, y: 5, turn: 90 });
  expect(two.parts.map((p) => [p.from, p.to])).toEqual(one.parts.map((p) => [p.from, p.to]));
});
