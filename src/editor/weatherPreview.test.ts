import { expect, test } from 'vitest';
import { Rects } from './weatherPreview';

test('rectangles become two triangles each, and keep their colour when there is no more room', () => {
  const r = new Rects();
  for (let i = 0; i < 3000; i++) r.fillStyle(0xc2e3f4, i % 2 ? 1 : 0.5).fillRect(i, 2, 1, 5);
  expect(r.floats.length).toBe(3000 * 18);
  const colours = new Uint8Array(r.floats.buffer), corners = (n: number) => Array.from({ length: 6 }, (_, c) => [r.floats[n * 18 + c * 3], r.floats[n * 18 + c * 3 + 1]]);
  expect(corners(7)).toEqual([[7, 2], [8, 2], [7, 7], [8, 7], [7, 7], [8, 2]]);
  for (const n of [0, 1, 1023, 1024, 2999]) expect([...colours.slice(n * 72 + 8, n * 72 + 12)]).toEqual([0xc2, 0xe3, 0xf4, n % 2 ? 255 : 128]);
});
