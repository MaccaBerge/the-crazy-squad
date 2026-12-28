import { expect, it } from 'vitest';
import { MAX_HEIGHT, passable, tileAt } from '../world/iso';
import { newPainterly, readLevel, writeLevel, type Level } from '../world/levelFile';
import { MATERIALS } from '../world/painterly/pack';
import { cantClimb, DEFAULT_CLIMB, layClimb, lookRound, wayAlong, type ClimbLook, type ClimbWay } from './climb';
import { dice } from './terrain';

/** A block of high land in the middle of low land. */
const level = (h: number, size = 48) => { const l = newPainterly('Hill', size); l.grid.tiles.forEach((t, k) => { const x = k % size, y = (k - x) / size; t.h = x < 16 && y < 16 ? h : 0; }); l.things = l.things.filter((t) => t.kind === 'start'); Object.assign(l.things[0], { x: 40, y: 40 }); return l; };
const line = (...points: [number, number][]) => points.slice(1).flatMap(([x, y], i) => { const [a, b] = points[i], n = Math.max(Math.abs(x - a), Math.abs(y - b)); return Array.from({ length: n + 1 }, (_, j) => ({ x: Math.round(a + ((x - a) * j) / n), y: Math.round(b + ((y - b) * j) / n) })); });
/** Whether the squad gets from the one end of what was drawn to the other without leaving the path. */
function walks(l: Level, way: ClimbWay, from: { x: number; y: number }, to: { x: number; y: number }) {
  const { grid: g } = l, met = new Set([from.y * g.w + from.x]);
  for (const k of met) { const x = k % g.w, y = (k - x) / g.w; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * g.w + x + dx; if (way.tiles.has(n) && passable(g, x, y, x + dx, y + dy)) met.add(n); } }
  return met.has(to.y * g.w + to.x);
}
const round = (l: Level, drawn: { x: number; y: number }[], look: ClimbLook = DEFAULT_CLIMB) => { const on = lookRound(l, drawn, look, () => l.things, { small: new Set(), big: new Set() }), way = wayAlong(l, drawn, look, on)!; return { way, no: cantClimb(l, way, on) }; };
const make = (l: Level, drawn: { x: number; y: number }[], look: ClimbLook = DEFAULT_CLIMB) => { const { way, no } = round(l, drawn, look); expect(no).toBeUndefined(); layClimb(l, way, look, () => l.things); return way; };

it('climbs from low land to high land, whichever way it was drawn', () => {
  for (const back of [false, true]) {
    const l = level(5), drawn = line([38, 30], [30, 38], [8, 30], [8, 12]);
    if (back) drawn.reverse();
    const way = make(l, drawn);
    expect([way.up, way.need]).toEqual([5, 5]);
    expect(walks(l, way, drawn[0], drawn[drawn.length - 1])).toBe(true);
    expect(l.grid.soil!.filter((m) => m === MATERIALS.indexOf('trail')).length).toBeGreaterThan(60);
    expect(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))).grid.tiles).toEqual(l.grid.tiles);
  }
});
it('can be walked whatever is drawn', () => {
  let made = 0;
  for (let n = 0; n < 300; n++) {
    const r = (i: number) => dice(n, i, 7, 3), wide = 2 + Math.floor(r(0) * 5), l = level(1 + Math.floor(r(1) * MAX_HEIGHT)), at = (i: number): [number, number] => [6 + Math.floor(r(i) * 36), 6 + Math.floor(r(i + 50) * 36)];
    const drawn = line([6 + Math.floor(r(2) * 9), 6 + Math.floor(r(3) * 9)], at(4), at(5), at(6), at(7)), look = { wide, side: Math.floor(r(8) * 5), path: true };
    const { way, no } = round(l, drawn, look), last = drawn[drawn.length - 1];
    if (no) continue;
    layClimb(l, way, look, () => l.things), made++;
    expect(walks(l, way, drawn[0], last), `${n}`).toBe(true);
    for (const [k, t] of way.tiles) expect(l.grid.tiles[k]).toMatchObject(t);
    expect(Math.max(...l.grid.tiles.map((t) => t.h))).toBeLessThanOrEqual(MAX_HEIGHT);
  }
  expect(made).toBeGreaterThan(100);
});
it('says why it can not go there, and how long it has to be', () => {
  const l = level(9), short = line([20, 8], [12, 8]);
  expect(round(l, short).no).toMatch(/Room for \d of 9 steps/);
  const drawn = line([38, 30], [30, 38], [8, 30], [8, 12]);
  tileAt(l.grid, 38, 30)!.water = true;
  expect(round(l, drawn).no).toMatch(/Water/);
});
it('stays level under what was placed there', () => {
  const l = level(5), drawn = line([38, 30], [8, 30], [8, 12]);
  Object.assign(l.things[0], { x: 24, y: 30 });
  const way = make(l, drawn);
  expect(tileAt(l.grid, 24, 30)!.ramp).toBeUndefined();
  expect(walks(l, way, drawn[0], drawn[drawn.length - 1])).toBe(true);
});
it('leaves everything further away alone, and falls away to it in steps', () => {
  const l = level(4), was = l.grid.tiles.map((t) => t.h), way = make(l, line([44, 8], [12, 8]));
  const ground = Array.from({ length: 14 }, (_, i) => tileAt(l.grid, 17, 11 + i)!.h);
  expect(ground).toEqual([...ground].sort((a, b) => b - a));
  expect(ground[13]).toBe(0);
  expect(l.grid.tiles.map((t, k) => (Math.floor(k / 48) > 24 ? t.h : 0))).toEqual(was.map((h, k) => (Math.floor(k / 48) > 24 ? h : 0)));
  expect(way.tiles.size).toBeGreaterThan(90);
});
