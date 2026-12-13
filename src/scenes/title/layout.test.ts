import { describe, expect, it } from 'vitest';
import { panelLayout } from './layout';

describe('panelLayout', () => {
  it('splits evenly with equal weights', () => {
    expect(panelLayout(304, [1, 1, 1, 1])).toEqual([{ x: 0, w: 76 }, { x: 76, w: 76 }, { x: 152, w: 76 }, { x: 228, w: 76 }]);
  });

  it('widens the focused panel and always fills the total exactly', () => {
    for (const f of [1.1, 1.27, 1.3]) {
      const l = panelLayout(304, [1, f, 1, 1]);
      expect(l.reduce((s, p) => s + p.w, 0)).toBe(304);
      expect(l[1].w).toBeGreaterThan(l[0].w);
      l.forEach((p, i) => i && expect(p.x).toBe(l[i - 1].x + l[i - 1].w));
    }
  });
});
