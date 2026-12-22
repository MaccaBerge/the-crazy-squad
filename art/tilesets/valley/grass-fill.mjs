// Makes grass-fill.png: 8 plain grass tiles in the colours of the valley grass, each with its own seeded scatter of
// dark specks and small light tufts, so a large field doesn't show one tile repeating. Run: node art/tilesets/valley/grass-fill.mjs
import fs from 'node:fs';
import path from 'node:path';
import { png } from '../../png.mjs';

const N = 8, T = 16;
const BASE = 0x3f7a2e, DARK = 0x3e6a38, MID = 0x5e9640, LIGHT = 0x8ebe48;
const TUFTS = [ // L = light, m = mid, root row last
  ['L.L', 'mLm'],
  ['.L', 'Lm', 'm.'],
  ['L..L', '.LL.', '.mm.'],
  ['L', 'm'],
  ['.L.', 'LmL'],
];
let seed = 20261220;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const px = new Uint8Array(N * T * T * 4);
const put = (t, x, y, c) => {
  const i = (y * N * T + t * T + x) * 4;
  px.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i);
};
for (let t = 0; t < N; t++) {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) put(t, x, y, BASE);
  const specks = 5 + Math.floor(rnd() * 6);
  for (let s = 0; s < specks; s++) {
    const x = Math.floor(rnd() * T), y = Math.floor(rnd() * T);
    put(t, x, y, DARK);
    if (rnd() < 0.4 && x + 1 < T) put(t, x + 1, y, DARK);
  }
  const tufts = Math.floor(rnd() * 3); // 0–2: some tiles stay plain
  for (let k = 0; k < tufts; k++) {
    const shape = TUFTS[Math.floor(rnd() * TUFTS.length)];
    const w = shape[0].length, h = shape.length;
    const ox = 1 + Math.floor(rnd() * (T - w - 2)), oy = 1 + Math.floor(rnd() * (T - h - 2));
    shape.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && put(t, ox + dx, oy + dy, ch === 'L' ? LIGHT : MID)));
  }
}
fs.writeFileSync(path.join(import.meta.dirname, 'grass-fill.png'), png(N * T, T, px));
console.log('wrote grass-fill.png');
