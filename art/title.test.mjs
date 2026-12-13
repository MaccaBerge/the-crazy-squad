import { expect, test } from 'vitest';
import { hologram, keyOut } from './title.mjs';

// 7×5 grey backdrop; a red ring (3×3 with a grey middle) and a lone grey pixel inside it.
const W = 7, H = 5, GREY = [130, 130, 130, 255], RED = [200, 40, 40, 255];
const image = () => {
  const px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) px.set(GREY, i * 4);
  for (let y = 1; y <= 3; y++) for (let x = 2; x <= 4; x++) if (x !== 3 || y !== 2) px.set(RED, (y * W + x) * 4);
  return { w: W, h: H, px };
};
const alpha = ({ px }, x, y) => px[(y * W + x) * 4 + 3];

test('keyOut clears the grey reachable from the edges and keeps the figure', () => {
  const out = keyOut(image());
  expect(alpha(out, 0, 0)).toBe(0);
  expect(alpha(out, 2, 1)).toBe(255);
  expect(alpha(out, 3, 2)).toBe(255); // a small grey patch shut inside the figure stays
});

test('hologram turns every kept pixel blue and leaves cleared ones clear', () => {
  const holo = hologram(keyOut(image()));
  expect(alpha(holo, 0, 0)).toBe(0);
  const o = (1 * W + 2) * 4;
  expect(holo.px[o + 2]).toBeGreaterThan(holo.px[o]); // blue over red
});
