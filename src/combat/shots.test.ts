import { describe, expect, it } from 'vitest';
import { fire, ICE, iceBall, meet, SHOT, sendBack } from './shots';

describe('shots', () => {
  const down = { x: 0, y: 1 };
  // A shot from below flies up into someone facing down.
  const fromFront = () => fire({ x: 0, y: 100 }, { x: 0, y: 0 });

  it('flies at the target at shot speed', () => {
    expect(fromFront().vel).toEqual({ x: 0, y: -SHOT.speed });
  });

  it('hits someone not guarding', () => {
    expect(meet(fromFront(), down)).toBe('hit');
  });

  it('is deflected early in a guard and blocked later', () => {
    expect(meet(fromFront(), down, 0.05)).toBe('deflect');
    expect(meet(fromFront(), down, 1)).toBe('block');
  });

  it('gets through a guard from behind or the side', () => {
    expect(meet(fire({ x: 0, y: -100 }, { x: 0, y: 0 }), down, 1)).toBe('hit');
    expect(meet(fire({ x: 100, y: 0 }, { x: 0, y: 0 }), down, 1)).toBe('hit');
  });

  it('goes back at the dog that fired it, faster, now hurting dogs', () => {
    const s = fromFront();
    s.pos = { x: 0, y: 0 };
    sendBack(s, { x: 0, y: 100 });
    expect(s.back).toBe(true);
    expect(s.vel).toEqual({ x: 0, y: SHOT.back });
  });
});

describe('ice balls', () => {
  it('fly along the facing, hurt dogs and last as long as their range', () => {
    const b = iceBall({ x: 0, y: 0 }, { x: 1, y: 0 });
    expect(b).toMatchObject({ vel: { x: ICE.speed, y: 0 }, back: true, ice: 'ball' });
    expect(b.life! * ICE.speed).toBeCloseTo(ICE.range);
    expect(iceBall({ x: 0, y: 0 }, { x: 0, y: 1 }, true).ice).toBe('big');
  });
});
