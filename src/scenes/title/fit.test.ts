import { describe, expect, it } from 'vitest';
import { posterFit } from './fit';

const covers = (W: number, H: number) => {
  const { sc, ox, oy } = posterFit(W, H);
  return ox <= 0 && oy <= 0 && ox + 1536 * sc >= W - 1 && oy + 1024 * sc >= H - 1;
};

describe('posterFit', () => {
  it('shows the painting at its own size when it covers the screen and all four fit', () => {
    expect(posterFit(1440, 860).sc).toBe(1);
  });

  it('covers every screen shape, never leaving bars', () => {
    for (const [W, H] of [[1440, 860], [1280, 800], [2560, 1440], [800, 1055], [1920, 1080], [1366, 768]]) expect(covers(W, H)).toBe(true);
  });

  it('shrinks on a narrow window so all four stay on screen', () => {
    const { sc, ox } = posterFit(1280, 800);
    expect(sc).toBeLessThan(1);
    expect(ox + 90 * sc).toBeGreaterThanOrEqual(-1); // Marcus' left edge, to the rounded pixel
    expect(ox + 1480 * sc).toBeLessThanOrEqual(1281); // Jonas' right edge
  });
});
