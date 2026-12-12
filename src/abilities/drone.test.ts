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
  it('waits to lift off, then zaps every DRONE.every s while a dog is in range', () => {
    const d = new Drone({ x: 0, y: 0 }), dog = [{ x: 30, y: 0 }];
    const zaps: number[] = [];
    for (let i = 1; i <= 150; i++) if (d.tick(0.01, { x: 0, y: 0 }, dog) === 0) zaps.push(Math.round(i));
    expect(zaps[0]).toBeGreaterThanOrEqual(DRONE.first * 100);
    expect(zaps.length).toBe(3); // at ~0.25, 0.85 and 1.45 s
    expect(zaps[1] - zaps[0]).toBe(DRONE.every * 100);
  });

  it('holds its zap until a dog comes in range, then fires at once', () => {
    const d = new Drone({ x: 0, y: 0 });
    for (let i = 0; i < 100; i++) expect(d.tick(0.01, { x: 0, y: 0 }, [{ x: 200, y: 0 }])).toBe(-1);
    expect(d.tick(0.01, { x: 0, y: 0 }, [{ x: 20, y: 0 }])).toBe(0);
  });

  it('stays close to its owner', () => {
    const d = new Drone({ x: 0, y: 0 });
    for (let i = 0; i < 200; i++) d.tick(0.01, { x: 100, y: 50 }, []);
    expect(Math.hypot(d.pos.x - 100, d.pos.y - 50)).toBeLessThan(DRONE.orbit + 4);
  });
});
