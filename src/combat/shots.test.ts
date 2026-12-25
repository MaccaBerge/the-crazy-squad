import { describe, expect, it } from 'vitest';
import { defaultStamina, Stamina } from '../party/stamina';
import { bounceMove, fire, ICE, iceBall, meet, onGuard, SHOT, sendBack } from './shots';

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

  it('costs stamina to block a shot, and more to block a bite', () => {
    const shot = new Stamina(defaultStamina), bite = new Stamina(defaultStamina);
    expect(onGuard(fromFront(), down, 1, shot, SHOT.blockShot)).toBe('block');
    expect(shot.value).toBeCloseTo(0.88);
    expect(onGuard({ vel: { x: 0, y: -60 } }, down, Infinity, bite, SHOT.blockBite)).toBe('block'); // as LevelScene.hit asks
    expect(bite.value).toBeCloseTo(0.8);
  });

  it('is free to deflect, and to be hit', () => {
    const s = new Stamina(defaultStamina);
    expect(onGuard(fromFront(), down, 0.05, s, SHOT.blockShot)).toBe('deflect');
    expect(onGuard(fromFront(), down, undefined, s, SHOT.blockShot)).toBe('hit');
    expect(onGuard(fire({ x: 0, y: -100 }, { x: 0, y: 0 }), down, 1, s, SHOT.blockShot)).toBe('hit');
    expect(s.value).toBe(1);
  });

  it('runs dry after five blocked bites on a bar of the usual size, and the guard waits until 40% is back', () => {
    const s = new Stamina(defaultStamina), bite = { vel: { x: 0, y: -60 } };
    for (let i = 0; i < 4; i++) onGuard(bite, down, Infinity, s, SHOT.blockBite);
    expect(s.winded).toBe(false);
    onGuard(bite, down, Infinity, s, SHOT.blockBite), onGuard(bite, down, Infinity, s, SHOT.blockBite);
    expect(s.winded).toBe(true);
    while (s.winded) s.tick(0.05, false);
    expect(s.value).toBeGreaterThanOrEqual(defaultStamina.recoverAt);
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
  it('fly along the facing and hurt dogs', () => {
    const b = iceBall({ x: 0, y: 0 }, { x: 1, y: 0 });
    expect(b).toMatchObject({ vel: { x: ICE.speed, y: 0 }, back: true, ice: 'ball', life: ICE.life });
    expect(iceBall({ x: 0, y: 0 }, { x: 0, y: 1 }, true).ice).toBe('big');
  });
});

describe('bounceMove', () => {
  const wall = (x: number) => x >= 10; // solid from x = 10 on

  it('flies on through open space', () => {
    const b = iceBall({ x: 0, y: 0 }, { x: 1, y: 0 });
    expect(bounceMove(b, 0.01, wall)).toBe(false);
    expect(b.pos.x).toBeCloseTo(ICE.speed * 0.01);
  });

  it('flips only the axis that hits, so a diagonal ball glances off', () => {
    const b = iceBall({ x: 9, y: 0 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 });
    expect(bounceMove(b, 0.01, wall)).toBe(true);
    expect(b.vel.x).toBeLessThan(0);
    expect(b.vel.y).toBeGreaterThan(0);
    expect(b.pos.x).toBe(9); // stays out of the wall
    expect(b.pos.y).toBeGreaterThan(0);
  });
});

describe('ice balls and tree trunks', () => {
  // The thinnest trunk, a slender tree's 4×3 px body with the 3 px pad shots give trunks, seen from a ball flying 8 px up.
  const trunk = { x: 100 - 2 - 3, y: 200 - 3 - 3, w: 4 + 6, h: 3 + 6 };
  const solid = (x: number, y: number) => x >= trunk.x && x <= trunk.x + trunk.w && y + 8 >= trunk.y && y + 8 <= trunk.y + trunk.h;
  const fly = (from: { x: number; y: number }, dir: { x: number; y: number }) => {
    const b = iceBall(from, dir);
    let bounced = 0;
    for (let i = 0; i < 60 && b.t < b.life!; i++, b.t += 1 / 60) {
      if (bounceMove(b, 1 / 60, solid)) bounced++;
      expect(solid(b.pos.x, b.pos.y), 'never inside the trunk').toBe(false);
    }
    return { b, bounced };
  };

  it('bounces straight back off the thinnest trunk at full speed, in every straight direction', () => {
    const at = { x: 100, y: 200 - 1.5 - 8 }; // the trunk's middle, at ball height
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const { b, bounced } = fly({ x: at.x - d.x * 40, y: at.y - d.y * 40 }, d);
      expect(bounced).toBe(1);
      expect(b.vel.x * d.x + b.vel.y * d.y).toBeLessThan(0); // on its way back
    }
  });

  it('glances off a trunk it clips at an angle, without sticking', () => {
    const d = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
    const { b, bounced } = fly({ x: 100 - 40, y: 200 - 1.5 - 8 - 40 }, d);
    expect(bounced).toBe(1);
    expect(Math.hypot(b.vel.x, b.vel.y)).toBeCloseTo(ICE.speed); // the scene slows it after; bounceMove only turns it
  });
});
