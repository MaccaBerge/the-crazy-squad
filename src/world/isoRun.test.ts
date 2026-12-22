import { expect, test } from 'vitest';
import { IsoNavigation } from '../ai/isoNavigation';
import { clearRay } from '../combat/isoShots';
import { isoTestLevel } from './isoTestLevel';
import { isoRun, syncGate } from './isoRun';
import { solve } from './puzzles';
import { TILE } from './constants';
import { inside } from './zones';

test('the last staircase blocks pursuit, sight and shots until the terminal opens it', () => {
  const { grid } = isoTestLevel();
  const run = isoRun(grid), nav = new IsoNavigation(grid, []);
  const a = run.puzzles[0], b = { x: 56, y: 40 };
  expect(nav.route(a, b)).toEqual([]);
  expect(nav.sees(a, b)).toBe(false);
  expect(clearRay(nav, a, 41, b)).toBe(false);
  syncGate(grid, solve(a, run.doors)[0]);
  expect(nav.route(a, b).length).toBeGreaterThan(0);
  expect(nav.sees(a, b)).toBe(true);
  expect(clearRay(nav, a, 41, b)).toBe(true);
});

test('checkpoint restores the gate and a new run locks it again', () => {
  const { grid } = isoTestLevel();
  const id = isoRun(grid).puzzles[0].id;
  const restored = isoRun(grid, [id]);
  expect(restored.doors[0].open).toBe(true);
  expect(restored.puzzles[0].done).toBe(true);
  expect(isoRun(grid).doors[0].open).toBe(false);
});

test('the first checkpoint triggers the exit reveal and each pickup has a stable id', () => {
  const run = isoRun(isoTestLevel().grid);
  const trigger = run.zones.find(z => z.kind === 'Trigger')!;
  expect(run.zones.some(z => z.kind === 'Checkpoint' && inside(z, trigger))).toBe(true);
  expect(run.zones.find(z => z.id === trigger.props.target)?.kind).toBe('LevelExit');
  expect(run.pickups.filter(p => p.kind === 'treat')).toHaveLength(3);
  expect(new Set(run.pickups.map(p => p.id)).size).toBe(run.pickups.length);
});

test('the cabin blocks movement, sight and fire but leaves a route to the bridge', () => {
  const { grid, cabins: [cabin] } = isoTestLevel();
  const nav = new IsoNavigation(grid, []);
  const at = (x:number,y:number) => ({x:(x+.5)*TILE,y:(y+.5)*TILE});
  const door = at(cabin.x+3,cabin.y+1), rear = at(cabin.x-1,cabin.y+1);
  for (let y=0;y<3;y++) for (let x=0;x<3;x++)
    expect(nav.fits(at(cabin.x+x,cabin.y+y))).toBe(false);
  expect(nav.sees(door,rear)).toBe(false);
  expect(clearRay(nav,door,9,rear)).toBe(false);
  expect(nav.route(door,rear).length).toBeGreaterThan(0);
  expect(nav.route(door,at(17,20)).length).toBeGreaterThan(0);
});
