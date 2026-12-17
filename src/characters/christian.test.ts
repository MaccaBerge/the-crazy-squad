import { describe, expect, it } from 'vitest';
import { christian } from './christian';
import { SQUAD } from './index';

describe('christian', () => {
  const others = SQUAD.filter((c) => c !== christian);

  it('is noticeably the fastest mover of the squad', () => {
    expect(christian.stats.speed).toBeGreaterThanOrEqual(Math.max(...others.map((c) => c.stats.speed)) * 1.15);
  });

  it('pays for it with the smallest stamina bar (a fast metabolism)', () => {
    expect(christian.stats.stamina).toBe(1);
    for (const c of others) expect(c.stats.stamina).toBeGreaterThan(christian.stats.stamina);
  });
});
