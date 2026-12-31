import { describe, expect, it } from 'vitest';
import { BREEDS } from '../dogs/breeds';
import { TREE_TYPES } from '../nature/treeTypes';
import { moveFeet, surfaceZ, type IsoGrid } from '../world/iso';
import { isoTestLevel } from '../world/isoTestLevel';
import { biteHits, newBrain, think } from './dogBrain';
import { DOG_FEET, IsoNavigation, IsoPursuit } from './isoNavigation';
import { cellFeet } from './path';

const at = (x: number, y: number) => cellFeet({ x, y }, DOG_FEET.h);
const level = isoTestLevel();
const trunks = level.trees.filter(t => 'block' in TREE_TYPES[t.name]).map(t => {
  const x = t.tx * 16 + 8, y = t.ty * 16 + 8;
  return { x, y, z: surfaceZ(level.grid, x, y) };
});
const nav = new IsoNavigation(level.grid, trunks);

describe('isometric dog navigation', () => {
  it('keeps each dog on a legal tile outside initial detection range', () => {
    for (const dog of level.dogs) {
      const p = at(dog.tx, dog.ty);
      expect(nav.fits(p)).toBe(true);
      expect(Math.hypot(level.spawn.x - p.x, level.spawn.y - p.y)).toBeGreaterThan(BREEDS[dog.kind].brain.sight);
    }
  });

  it('routes around a ledge even though it can see over the lip', () => {
    const a = at(6, 14), b = at(6, 13);
    expect(nav.sees(a, b)).toBe(true);
    expect(nav.clear(a, b)).toBe(false);
    expect(nav.melee(a, b)).toBe(false);
    expect(nav.route(a, b)).toContainEqual(at(8, 14));
    expect(nav.melee(at(8, 14), at(8, 13))).toBe(true);
  });

  it('a bank hides someone set back from the edge, and a trunk blocks a ray', () => {
    expect(nav.sees(at(6, 14), at(6, 9))).toBe(false);
    expect(nav.sees(at(12, 24), at(14, 24))).toBe(false);
    expect(nav.clear(at(12, 24), at(14, 24))).toBe(false);
  });

  it('the view that the editor draws is what the dog sees', () => {
    let same = 0, all = 0;
    for (const a of [at(6, 14), at(12, 24), at(16, 22), ...level.dogs.map((d) => at(d.tx, d.ty))]) for (let n = 0; n < 48; n++) {
      const angle = n * Math.PI / 24, view = nav.view(a, angle, 140);
      for (let d = 10; d <= 138; d += 8) {
        const b = { x: a.x + Math.cos(angle) * d, y: a.y + Math.sin(angle) * d };
        if (b.x < 0 || b.y < 0 || b.x >= level.grid.w * 16 || b.y >= level.grid.h * 16) continue;
        all++;
        if (nav.sees(a, b) === view.some(([from, to]) => d >= from && d <= to)) same++;
      }
    }
    expect(all).toBeGreaterThan(3000);
    expect(same / all).toBeGreaterThan(0.98); // it looks every 2 px, not every px
  });

  it('sees over water but takes the bridge', () => {
    const a = at(16, 22), b = at(22, 22);
    expect(nav.sees(a, b)).toBe(true);
    expect(nav.melee(a, b)).toBe(false);
    expect(nav.route(a, b)).toContainEqual(at(18, 20));
  });

  it('never cuts a diagonal or pushes at a disconnected goal, then replans', () => {
    const grid: IsoGrid = { w: 2, h: 2, tiles: [0, 1, 1, 0].map(h => ({ h, ground: 'grass' })) };
    const chase = new IsoPursuit(new IsoNavigation(grid, []));
    const a = at(0, 0), b = at(1, 1);
    expect(chase.nav.clear(a, b)).toBe(false);
    expect(chase.nav.route(a, b)).toEqual([]);
    expect(chase.steer(a, b, 0.016)).toEqual(a);
    grid.tiles[1].h = 0;
    expect(chase.steer(a, b, 0.31)).toEqual(at(1, 0));
  });

  it('requires ground contact at both windup and impact', () => {
    const brain = newBrain(), def = BREEDS.bruiser.brain;
    brain.state = 'chase';
    const sense = { visible: true, dist: 16, arrived: false, told: false };
    const canBite = nav.melee(at(6, 14), at(6, 13));
    expect(think(brain, def, { ...sense, canBite }, 0.1)).toBeUndefined();
    expect(think(brain, def, { ...sense, canBite: true }, 0.1)).toBe('windup');
    expect(think(brain, def, { ...sense, canBite }, def.windup)).toBe('attack');
    const hit = (allowed: boolean) => biteHits(at(6, 14), { x: 0, y: -1 }, at(6, 13), BREEDS.bruiser.lunge, allowed);
    expect(hit(true)).toBe(true);
    expect(hit(canBite)).toBe(false);
  });

  it.each([[8, 12, 10, 18], [23, 20, 16, 22], [25, 18, 16, 22], [6, 14, 6, 13], [9, 16, 3, 2], [3, 2, 9, 16]])(
    'follows smoothed waypoints from (%i,%i) to (%i,%i) without getting stuck', (x, y, tx, ty) => {
      const chase = new IsoPursuit(nav);
      let p = at(x, y);
      const goal = at(tx, ty);
      for (let i = 0; i < 800; i++) {
        if (Math.hypot(p.x - goal.x, p.y - goal.y) < 2) break;
        const aim = chase.steer(p, goal, 1 / 60);
        const d = Math.hypot(aim.x - p.x, aim.y - p.y) || 1;
        p = moveFeet(level.grid, p, (aim.x - p.x) / d, (aim.y - p.y) / d, DOG_FEET, trunks);
      }
      expect(Math.hypot(p.x - goal.x, p.y - goal.y), JSON.stringify(p)).toBeLessThan(2);
    });
});

it('redirects from the bridge to the stairs after a chase interruption', () => {
  const chase = new IsoPursuit(nav);
  const p = at(16, 22);
  chase.steer(p, at(22, 22), 1 / 60);
  expect(chase.path.length).toBeGreaterThan(0);
  chase.reset();
  chase.steer(p, at(6, 13), 1 / 60);
  expect(chase.path).toContainEqual(at(8, 14));
  expect(chase.path).not.toContainEqual(at(18, 20));
});
