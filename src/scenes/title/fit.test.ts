import { describe, expect, it } from 'vitest';
import { posterFit } from './fit';

describe('posterFit', () => {
  it('shows all of the painting, in its own shape, inside any screen, in the middle', () => {
    for (const [W, H] of [[1440, 860], [1280, 800], [2560, 1440], [800, 1055], [1920, 1080], [1366, 768], [545, 757], [3000, 600]]) {
      const { sc, x, y, w, h } = posterFit(W, H);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(W);
      expect(y + h).toBeLessThanOrEqual(H);
      expect(Math.abs(w - 1536 * sc)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(h - 1024 * sc)).toBeLessThanOrEqual(0.5);
      expect(Math.min(W - w, H - h)).toBeLessThanOrEqual(1); // as big as fits: one side touches the edges
      expect(Math.abs(W - w - 2 * x)).toBeLessThanOrEqual(1); // in the middle
      expect(Math.abs(H - h - 2 * y)).toBeLessThanOrEqual(1);
    }
  });

  it('bars a tall window top and bottom, a wide one at the sides', () => {
    expect(posterFit(800, 1055)).toMatchObject({ x: 0, w: 800 });
    expect(posterFit(3000, 600)).toMatchObject({ y: 0, h: 600 });
  });
});
