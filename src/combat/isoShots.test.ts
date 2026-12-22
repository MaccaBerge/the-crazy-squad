import { describe, expect, it } from 'vitest';
import { advanceShot, chestZ, clearRay, elevate } from './isoShots';
import { fire, iceBall, sendBack } from './shots';
import { scrapShot } from '../abilities/minigun';

const row = (levels: string) => ({
  grid: { w: levels.length, h: 1, tiles: [...levels].map(c => ({
    ground: c === '~' ? 'water' : 'grass', h: Number(c) || 0, water: c === '~',
  })) },
  trunks: [] as { x: number; y: number; z: number }[],
});
const a = { x: 8, y: 8 }, b = { x: 72, y: 8 }, right = { x: 1, y: 0 };

describe('isometric combat', () => {
  it('hits uphill and downhill when the trajectory clears the lip', () => {
    const terrain = row('00011');
    for (const [start, end] of [[a, b], [b, a]]) {
      const shot = elevate(terrain, fire(start, end), end);
      expect(clearRay(terrain, start, chestZ(terrain, start), end)).toBe(true);
      expect(advanceShot(terrain, shot, 1, [end])).toBe(0);
    }
  });

  it('stops a flat round at the bank and misses a dog well below it', () => {
    const terrain = row('00011');
    const low = elevate(terrain, fire(a, b)), high = elevate(terrain, fire(b, a));
    expect(advanceShot(terrain, low, 0.6, [b])).toBe('wall');
    expect(low.pos.x).toBeLessThan(48);
    expect(advanceShot(terrain, high, 0.6, [a])).toBe('flying');
  });

  it('hits the first dog across water even if a later dog is listed first', () => {
    const terrain = row('0~~00');
    const shot = elevate(terrain, scrapShot(a, right, 0.5), b);
    expect(advanceShot(terrain, shot, 0.5, [b, { x: 53, y: 8 }])).toBe(1);
  });

  it('bounces small ice from trunks and stops big ice before the obstruction', () => {
    const terrain = row('00000');
    terrain.trunks.push({ x: 40, y: 8, z: 0 });
    const ball = elevate(terrain, iceBall(a, right));
    expect(advanceShot(terrain, ball, 0.25, [b])).toBe('bounce');
    expect(ball.vel.x).toBeLessThan(0);
    expect(ball.bounces).toBe(1);
    const big = elevate(terrain, iceBall(a, right, true));
    expect(advanceShot(terrain, big, 0.25, [b])).toBe('wall');
    expect(big.pos.x).toBeLessThan(35);
    expect(clearRay(terrain, big.pos, big.flight!.z, b)).toBe(false);
  });

  it('blocks a freeze burst behind a ridge while allowing a high drone ray', () => {
    const terrain = row('00100');
    expect(clearRay(terrain, a, 9, b)).toBe(false);
    expect(clearRay(terrain, a, 32, b)).toBe(true);
  });

  it('preserves impact height and reverses vertical aim on deflection', () => {
    const terrain = row('00011');
    const shot = elevate(terrain, fire(a, b), b);
    expect(advanceShot(terrain, shot, 0.6, [b])).toBe(0);
    const height = shot.flight!.z;
    sendBack(shot, a);
    elevate(terrain, shot, a);
    expect(shot.flight!.z).toBe(height);
    expect(shot.flight!.vz).toBeLessThan(0);
    expect(advanceShot(terrain, shot, 0.4, [a])).toBe(0);
  });
});

it('signals one actual ice contact, never an overflight or raised bank collision',()=>{
  const terrain=row('0~~10');
  const hits:{x:number;y:number;z:number}[]=[];
  const impact=(p:typeof a,z:number)=>hits.push({...p,z});
  const high=elevate(terrain,iceBall(a,right,true));
  expect(advanceShot(terrain,high,.5,[],impact)).toBe('wall');
  expect(hits).toEqual([]);
  const low=elevate(terrain,iceBall(a,right,true));
  low.flight!.vz=-low.vel.x*.5;
  expect(advanceShot(terrain,low,.5,[],impact)).toBe('wall');
  expect(hits).toHaveLength(1);
  expect(hits[0].x).toBeCloseTo(26);
  expect(hits[0].z).toBe(0);
});
