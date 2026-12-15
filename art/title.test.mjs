import { expect, test } from 'vitest';
import { blendBlades, retouchStripe, stripeWeight, toneDown, cloudy, fillHoles, inside, keyGrey, padSides, pawAlpha, spearAlpha, windAt } from './title.mjs';

test('fillHoles fills a hole with the colours round it and leaves the rest alone', () => {
  const w = 5, h = 5, rgb = new Uint8Array(w * h * 3), hole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) rgb.set(i % w < 2 ? [200, 0, 0] : [0, 0, 200], i * 3); // red left, blue right
  hole[2 * w + 2] = 1;
  rgb.set([0, 255, 0], (2 * w + 2) * 3); // the hole's own colour must not leak in
  const out = fillHoles(w, h, rgb, hole);
  expect(out[(2 * w + 2) * 3 + 1]).toBe(0);
  expect(out[(2 * w + 2) * 3] + out[(2 * w + 2) * 3 + 2]).toBeGreaterThan(150);
  expect([...out.subarray(0, 3)]).toEqual([200, 0, 0]);
});

test('windAt: nothing inside r0 or outside the fan, full past r1, moving across the fan', () => {
  const fans = [{ c: [0, 0], r0: 10, r1: 20, a0: 150, a1: 210, gain: 1 }]; // pointing left
  expect(windAt(fans, -5, 0)[0]).toBe(0);
  expect(windAt(fans, 30, 0)[0]).toBe(0);
  const [k, dx, dy] = windAt(fans, -30, 0);
  expect(k).toBe(1);
  expect(Math.abs(dx)).toBeCloseTo(0);
  expect(Math.abs(dy)).toBeCloseTo(1);
});

test('inside: a point in a triangle, one out', () => {
  expect(inside([[0, 0], [10, 0], [0, 10]], 2, 2)).toBe(true);
  expect(inside([[0, 0], [10, 0], [0, 10]], 8, 8)).toBe(false);
});

test('keyGrey: clears the grey round a figure, keeps the figure and grey enclosed by it', () => {
  const w = 7, h = 7, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([131, 131, 131, 255], i * 4);
  for (let y = 1; y < 6; y++) for (let x = 1; x < 6; x++) px.set([20, 20, 60, 255], (y * w + x) * 4); // a dark square
  px.set([131, 131, 131, 255], (3 * w + 3) * 4); // grey inside it
  keyGrey(w, h, px);
  expect(px[3]).toBe(0);
  expect(px[(2 * w + 2) * 4 + 3]).toBe(255);
  expect(px[(3 * w + 3) * 4 + 3]).toBe(255);
});

test('spearAlpha keeps the spear\'s glow and shaft, not Christian\'s red suit or the orange clouds', () => {
  expect(spearAlpha(255, 208, 255)).toBe(1); // glow
  expect(spearAlpha(56, 0, 49)).toBe(1); // shaft
  expect(spearAlpha(236, 7, 71)).toBe(0); // his suit
  expect(spearAlpha(60, 2, 10)).toBe(0); // his dark shadow
  expect(spearAlpha(253, 39, 27)).toBe(0); // cloud
});

test('pawAlpha keeps the paw\'s gold rim and shading, not Christian\'s red round it', () => {
  expect(pawAlpha(255, 196, 69)).toBe(1); // gold rim
  expect(pawAlpha(97, 0, 16)).toBe(1); // shading
  expect(pawAlpha(250, 41, 25)).toBe(0); // his suit
  expect(pawAlpha(254, 76, 25)).toBe(0); // his suit, lighter
});

test('padSides adds clear px left and right and keeps the image in the middle', () => {
  const im = { w: 2, h: 1, px: Uint8Array.from([1, 2, 3, 255, 4, 5, 6, 255]) };
  const out = padSides(im, 1);
  expect([out.w, out.h]).toEqual([4, 1]);
  expect([...out.px]).toEqual([0, 0, 0, 0, 1, 2, 3, 255, 4, 5, 6, 255, 0, 0, 0, 0]);
  expect(padSides(im, 0)).toEqual(im);
});

test('cloudy is smooth noise in 0..1', () => {
  for (let k = 0; k < 200; k++) {
    const x = k * 3.7, y = k * 1.3, v = cloudy(x, y);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
    expect(Math.abs(cloudy(x + 1, y) - v)).toBeLessThan(0.25); // no jumps between neighbours
  }
});

test('toneDown takes yellow toward pink and leaves pink and f = 0 alone', () => {
  const [r, g, b] = toneDown(255, 119, 34, 1);
  expect(r).toBe(255);
  expect(g).toBeLessThan(80);
  expect(b).toBeGreaterThan(34);
  expect(toneDown(255, 50, 100, 1)).toEqual([255, 50, 100]);
  expect(toneDown(255, 119, 34, 0)).toEqual([255, 119, 34]);
});

test('stripeWeight is 0 before the crease and to the sides, 1 down the middle near the tip', () => {
  const end = { from: [0, 0], to: [0, 100], r: 10 };
  expect(stripeWeight(end, 0, -5)).toBe(0);
  expect(stripeWeight(end, 0, 80)).toBe(1);
  expect(stripeWeight(end, 12, 80)).toBe(0);
});

test('retouchStripe darkens gold toward the dark beside it and leaves the rest', () => {
  const w = 40, h = 60, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set(i % w >= 18 && i % w < 22 ? [250, 140, 40, 255] : [90, 10, 30, 255], i * 4);
  const poster = { w, h, px }, at = (x, y) => [...px.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  retouchStripe(poster, { from: [20, 10], to: [20, 50], r: 8 });
  expect(at(20, 45)[1]).toBeLessThan(40); // the gold near the tip is dark now
  expect(at(20, 5)).toEqual([250, 140, 40]); // above the crease, as it was
  expect(at(5, 45)).toEqual([90, 10, 30]); // the suit, as it was
});

test('blendBlades fills red points in from the plum round them, the lower the more', () => {
  const w = 60, h = 60, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set(i % w >= 28 && i % w < 32 && i / w < 46 ? [230, 50, 30, 255] : [150, 10, 80, 255], i * 4); // a point ending in plum
  const at = (x, y) => [...px.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  blendBlades({ w, h, px }, [20, 15, 40, 45]);
  expect(at(30, 10)).toEqual([230, 50, 30]); // above the box, as it was
  expect(at(30, 15)).toEqual([230, 50, 30]); // the box's top: not yet
  expect(at(30, 44)[2]).toBeGreaterThan(60); // near the bottom: plum
  expect(at(10, 44)).toEqual([150, 10, 80]); // the clouds, as they were
});
