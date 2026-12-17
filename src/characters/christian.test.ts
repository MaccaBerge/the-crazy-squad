import { describe, expect, it } from 'vitest';
import { christian } from './christian';
import { SQUAD } from './index';

describe('christian', () => {
  it('is noticeably the fastest mover of the squad', () => {
    const others = SQUAD.filter((c) => c !== christian).map((c) => c.stats.speed);
    expect(christian.stats.speed).toBeGreaterThanOrEqual(Math.max(...others) * 1.15);
  });
});
