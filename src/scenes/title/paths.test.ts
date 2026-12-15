import { describe, expect, it } from 'vitest';
import { edgePaths, nearestOther, regionOutline } from './paths';

/** A w × h picture: a bright square from (a, a) to (b, b), transparent round it. */
const square = (w: number, a: number, b: number) => {
  const px = new Uint8ClampedArray(w * w * 4);
  for (let y = a; y < b; y++) for (let x = a; x < b; x++) px.set([255, 255, 255, 255], (y * w + x) * 4);
  return px;
};

describe('edgePaths', () => {
  it('traces the outline of a shape as one path round it, and nothing inside', () => {
    const paths = edgePaths(square(60, 15, 45), 60, 60);
    expect(paths.length).toBe(1);
    expect(paths[0].length).toBeGreaterThan(30);
    for (const [x, y] of paths[0]) expect(Math.min(Math.abs(x - 15), Math.abs(x - 45), Math.abs(y - 15), Math.abs(y - 45))).toBeLessThanOrEqual(3);
  });

  it('steps between touching cells only', () => {
    for (const p of edgePaths(square(60, 15, 45), 60, 60)) for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])).toBeLessThanOrEqual(3 * Math.SQRT2 + 1e-9);
  });

  it('finds nothing in a flat picture', () => {
    const flat = new Uint8ClampedArray(40 * 40 * 4).fill(255);
    expect(edgePaths(flat, 40, 40).filter((p) => p.some(([x, y]) => x > 3 && y > 3 && x < 37 && y < 37))).toEqual([]);
  });
});

describe('nearestOther', () => {
  const a = [[0, 0], [3, 0], [6, 0]], b = [[9, 0], [12, 0], [15, 0]], c = [[6, 40], [6, 43]];

  it('jumps from the end of one path to the nearest point on another, running away from its end', () => {
    expect(nearestOther([a, b, c], a, 6, 0)).toEqual({ path: b, i: 0, dir: 1 });
    expect(nearestOther([a, b, c], b, 9, 0)).toEqual({ path: a, i: 2, dir: -1 });
  });

  it('never lands back on the path it came from, nor jumps further than it reaches', () => {
    expect(nearestOther([a], a, 6, 0)).toBeUndefined();
    expect(nearestOther([a, c], a, 6, 0, 12)).toBeUndefined();
  });
});

describe('regionOutline', () => {
  const w = 60, bars = () => {
    const px = new Uint8ClampedArray(w * w * 4);
    for (let y = 10; y < 20; y++) for (let x = 10; x < 50; x++) px.set([255, 120, 40, 255], (y * w + x) * 4); // an orange bar
    for (let y = 40; y < 50; y++) for (let x = 10; x < 50; x++) px.set([255, 120, 40, 255], (y * w + x) * 4); // another, apart
    px.set([0, 0, 255, 255], (15 * w + 30) * 4); // a hole of another colour in the first
    return px;
  };
  const orange = (r: number, g: number, b: number) => r > 200 && b < 100;
  const loop = regionOutline(bars(), w, w, (r, g, b, x, y) => orange(r, g, b) && y < 30, orange);

  it('is one closed loop round the outside of the region grown from the seeds only, holes and all', () => {
    expect(loop.length).toBeGreaterThan(40);
    for (const [x, y] of loop) {
      expect(y).toBeLessThan(25);
      expect(Math.min(Math.abs(x - 9.5), Math.abs(x - 49.5), Math.abs(y - 9.5), Math.abs(y - 19.5))).toBeLessThanOrEqual(2); // on its edge, none round the hole
    }
    const [a, b] = [loop[0], loop[loop.length - 1]];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(4);
  });

  it('goes clockwise on screen', () => {
    let area = 0;
    for (let i = 0; i < loop.length; i++) { const [a, b] = [loop[i], loop[(i + 1) % loop.length]]; area += a[0] * b[1] - b[0] * a[1]; }
    expect(area).toBeGreaterThan(0); // y down: positive is clockwise
  });
});
