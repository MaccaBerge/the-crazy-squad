import { describe, expect, it } from 'vitest';
import { closest, Drone, DRONE } from './drone';

describe('closest', () => {
  it('picks the nearest point in range that passes the check', () => {
    const pts = [{ x: 50, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 0 }];
    expect(closest({ x: 0, y: 0 }, pts, 60)).toBe(2);
    expect(closest({ x: 0, y: 0 }, pts, 60, (i) => i !== 2)).toBe(1);
    expect(closest({ x: 0, y: 0 }, pts, 5)).toBe(-1);
  });
});

describe('Drone', () => {
  const fly = (d: Drone, secs: number, owner: { x: number; y: number }, dogs: { x: number; y: number }[]) => {
    const zaps: number[] = [];
    for (let i = 1; i <= secs * 100; i++) if (d.tick(0.01, owner, dogs) >= 0) zaps.push(i);
    return zaps;
  };

  it('flies out to a dog away from its owner and zaps it every DRONE.every s', () => {
    const d = new Drone({ x: 0, y: 0 }), dog = [{ x: 90, y: 0 }];
    const zaps = fly(d, 3, { x: 0, y: 0 }, dog);
    expect(d.target).toBe(dog[0]);
    expect(Math.hypot(d.pos.x - 90, d.pos.y)).toBeLessThan(DRONE.range);
    expect(zaps.length).toBeGreaterThan(2);
    expect(zaps[1] - zaps[0]).toBe(DRONE.every * 100);
  });

  it('ignores dogs out of hunting range and stays round its owner', () => {
    const d = new Drone({ x: 0, y: 0 });
    expect(fly(d, 2, { x: 0, y: 0 }, [{ x: 200, y: 0 }])).toEqual([]);
    expect(Math.hypot(d.pos.x, d.pos.y)).toBeLessThan(DRONE.idle + 6);
  });

  it('drops its dog past the leash and comes back', () => {
    const d = new Drone({ x: 0, y: 0 }), dog = [{ x: 80, y: 0 }];
    fly(d, 2, { x: 0, y: 0 }, dog);
    fly(d, 3, { x: -100, y: 0 }, dog); // owner walked away: the dog is 180 px off
    expect(d.target).toBeUndefined();
    expect(Math.hypot(d.pos.x + 100, d.pos.y)).toBeLessThan(DRONE.idle + 6);
  });

  it('spreads over different dogs, and shares once there are more drones than dogs', () => {
    const owner = { x: 0, y: 0 }, dogs = [{ x: 60, y: 0 }, { x: -60, y: 0 }];
    const drones = [0, 1, 2].map((i) => new Drone(owner, i / 3));
    for (let i = 0; i < 300; i++)
      drones.forEach((d) => d.tick(0.01, owner, dogs, () => true, drones.filter((o) => o !== d && o.target).map((o) => o.target!), drones.filter((o) => o !== d).map((o) => o.pos)));
    const on = drones.map((d) => d.target);
    expect(on).toContain(dogs[0]);
    expect(on).toContain(dogs[1]);
    expect(on.every((t) => t)).toBe(true); // the third shares one rather than idling
  });

  it('keeps the drones apart while they share one dog', () => {
    const owner = { x: 0, y: 0 }, dogs = [{ x: 50, y: 0 }];
    const drones = [0, 1, 2].map((i) => new Drone(owner, i / 3));
    let near = Infinity;
    for (let i = 0; i < 400; i++) {
      drones.forEach((d) => d.tick(0.01, owner, dogs, () => true, [], drones.filter((o) => o !== d).map((o) => o.pos)));
      if (i > 100) for (const a of drones) for (const b of drones) if (a !== b) near = Math.min(near, Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y));
    }
    expect(near).toBeGreaterThan(6);
  });

  it('flies off once the ability ends, and stops zapping', () => {
    const owner = { x: 0, y: 0 }, d = new Drone(owner), dog = [{ x: 20, y: 0 }];
    fly(d, 1, owner, dog);
    d.leave(owner);
    expect(fly(d, 2, owner, dog)).toEqual([]);
    expect(Math.hypot(d.pos.x, d.pos.y)).toBeGreaterThan(300);
    expect(d.pos.y).toBeLessThan(0); // up the screen
  });
});
