import { describe, expect, it } from 'vitest';
import { fire, meet, SHOT, sendBack } from './shots';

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
