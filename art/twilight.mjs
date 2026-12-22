// Packs the Painterly Twilight art (PixelLab, sources and ids in art/pixellab/twilight/) for the isometric world.
// `node art/twilight.mjs` writes public/assets/iso/twilight/. Its pixels are twice as big as the other looks' art, so
// everything is doubled here and drawn at the same half size as the rest.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const read = (name) => decode(readFileSync(new URL(`./pixellab/twilight/${name}.png`, import.meta.url)));
const out = new URL('../public/assets/iso/twilight/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name, w, px) => writeFileSync(new URL(`${name}.png`, out), png(w, px.length / 4 / w, px));

// ---------- ground: six materials, each a square that repeats without a seam ----------

// The source tiles all share one border, so laid side by side they show a grid of dashes. Instead, patches from inside
// the tiles are laid in a loose pattern, and the shared border never shows.
export const MATERIALS = ['grass', 'deep', 'earth', 'trail', 'rock', 'wet'], FIELD = 256;
const CELL = 16, N = FIELD / CELL, INSET = 4;
const rnd = (a, b, c = 0) => { let n = (a * 374761393 + b * 668265263 + c * 1442695040) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
// Which of a material's 16 tiles are used, quiet ones oftener. Later tiles are richer.
const PICKS = { grass: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], deep: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11], earth: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12], trail: [0, 1, 2, 3, 4, 5, 6, 8, 9], rock: [], wet: [] };
const atlas = read('ground');
const source = (k, v, x, y) => { const X = (k % 3) * 128 + (v % 4) * 32 + x, Y = Math.floor(k / 3) * 128 + (v >> 2) * 32 + y, p = (Y * atlas.w + X) * 4; return atlas.px.subarray(p, p + 4); };
const field = new Uint8Array(FIELD * FIELD * MATERIALS.length * 4);
MATERIALS.forEach((name, k) => {
  const picks = PICKS[name], wrap = (n) => ((n % N) + N) % N;
  for (let y = 0; y < FIELD; y++) for (let x = 0; x < FIELD; x++) {
    let c;
    if (!picks.length) c = source(k, Math.floor(rnd(x >> 5, y >> 5, k) ** (name === 'wet' ? 1.8 : 1) * 16), x & 31, y & 31); // slabs and puddles hide the border already
    else {
      let best = Infinity, at;
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
        const a = wrap(i), b = wrap(j), px = (i + 0.5 + (rnd(a, b, k + 10) - 0.5) * 0.55) * CELL, py = (j + 0.5 + (rnd(a, b, k + 20) - 0.5) * 0.55) * CELL;
        const d = Math.hypot(x - px, y - py) + 2.6 * rnd(x >> 1, y, k + 30);
        if (d < best) (best = d), (at = [a, b, x - px, y - py]);
      }
      const [a, b, dx, dy] = at, span = 31 - 2 * INSET, into = (d, r) => { const t = Math.round(d + 16 + (r - 0.5) * 6) - INSET, m = ((t % (2 * span)) + 2 * span) % (2 * span); return INSET + (m > span ? 2 * span - m : m); };
      c = source(k, picks[Math.floor(rnd(a, b, k + 40) * picks.length)], into(dx, rnd(a, b, 50)), into(dy, rnd(a, b, 60)));
    }
    field.set(c, ((k * FIELD + y) * FIELD + x) * 4);
  }
});
write('ground', FIELD, field);

// ---------- plants, rocks and wood ----------

function twice({ w, h, px }) {
  const big = new Uint8Array(w * h * 16);
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) big.set(px.subarray(((y >> 1) * w + (x >> 1)) * 4, ((y >> 1) * w + (x >> 1)) * 4 + 4), (y * w * 2 + x) * 4);
  return { w: w * 2, h: h * 2, px: big };
}
/** One picture of a sheet, cut off under its lowest pixel so it stands on its bottom edge. */
function cut(sheet, size, n) {
  const across = sheet.w / size, X = (n % across) * size, Y = Math.floor(n / across) * size, px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) px.set(sheet.px.subarray(((Y + y) * sheet.w + X) * 4, ((Y + y) * sheet.w + X + size) * 4), y * size * 4);
  let last = size * size - 1;
  while (!px[last * 4 + 3]) last--;
  const h = Math.floor(last / size) + 1;
  return { w: size, h, px: px.slice(0, size * h * 4) };
}
const trees = read('trees'), props = read('props');
const PLANTS = {
  spruce: [trees, 0], pine: [trees, 1], birch: [trees, 2], oak: [trees, 3],
  shrub: [props, 0], blueberry: [props, 1], sapling: [props, 2], 'young-birch': [props, 3], boulder: [props, 4], granite: [props, 5],
  stump: [props, 6], log: [props, 7], snag: [props, 8], fern: [props, 10], heather: [props, 11], juniper: [props, 12], stones: [props, 15],
};
for (const [name, [sheet, n]] of Object.entries(PLANTS)) { const { w, px } = twice(cut(sheet, sheet === trees ? 96 : 48, n)); write(name, w, px); }

// ---------- small things on the ground: 8 pictures of 64 × 32, four for the edges of paths and four for anywhere ----------

const details = read('details'), tufts = new Uint8Array(512 * 32 * 4);
[[[12, 24], [0, 42]], [[11, 38]], [[2, 20], [1, 42]], [[5, 34]], [[1, 26]], [[0, 22], [0, 40]], [[13, 34]], [[4, 28]]].forEach((spots, f) => {
  for (const [n, at] of spots) {
    const t = twice(cut(details, 16, n));
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
      const c = t.px.subarray((y * t.w + x) * 4, (y * t.w + x) * 4 + 4), X = Math.max(0, Math.min(32, at - 16)) + x, Y = 32 - t.h + y;
      if (c[3] && Y >= 0) tufts.set(c, (Y * 512 + f * 64 + X) * 4);
    }
  }
});
write('tufts', 512, tufts);
