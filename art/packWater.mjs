// Packs Codex's water (art/codex/twilight-water) for the Painterly look: `node art/packWater.mjs`. A column for each of its 81 tiles,
// a row for each set of sides where the water runs on through a tile whose two corners there are bank: rivers one tile wide.
// Codex drew no tile for those, so they are put together from its straight banks, moved closer. The bank itself is left out,
// so the ground of the level shows there. The alpha says what a pixel is to the shader: water 255, a fleck on deep or on shallow
// water FLECK, the stone edge LIP. Every tile has the same flecks, so all of them at once would show as a grid.
import { readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const read = (name) => decode(readFileSync(new URL(`./codex/twilight-water/${name}.png`, import.meta.url)));
const art = read('water'), mask = read('water-mask');
const W = 32, H = 16, FRAMES = 81, ROWS = 16, LIP = 250, FLECK = new Map([[0x0d1034, 253], [0x13638d, 252]]), NEAR = 4, STONE = [0x9b81a9, 0x4cb6cf]; // NEAR: px of the ground a bank is moved out
const frameOf = (n, e, s, w) => n + 3 * e + 9 * s + 27 * w;
const colour = (p) => (art.px[p] << 16) | (art.px[p + 1] << 8) | art.px[p + 2];
/** The alpha of every water pixel. A fleck is a few pixels with nothing but plain water of one kind round them. */
const alpha = new Uint8Array(art.w * art.h).fill(255);
for (const [plain, is] of FLECK) {
  const done = new Set(), wet = (k) => mask.px[k * 4 + 3] > 0;
  for (let start = 0; start < alpha.length; start++) {
    if (done.has(start) || !wet(start) || colour(start * 4) === plain) continue;
    const group = [start], left = Math.floor((start % art.w) / W) * W, top = Math.floor(start / art.w / H) * H;
    let alone = true;
    done.add(start);
    for (const k of group) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = (k % art.w) + i, y = Math.floor(k / art.w) + j, to = y * art.w + x;
      if (x < left || y < top || x >= left + W || y >= top + H || !art.px[to * 4 + 3] || done.has(to)) continue;
      if (!wet(to)) alone = false;
      else if (colour(to * 4) !== plain) done.add(to), group.push(to);
    }
    if (alone && group.length <= 16) for (const k of group) alpha[k] = is;
  }
}
/** A pixel of a tile of Codex's: 2 water, 1 stone edge, 0 bank, and where it is. */
function at(frame, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return { is: 0 };
  const p = ((Math.floor(frame / 9) * H + y) * art.w + (frame % 9) * W + x) * 4;
  return { p, is: mask.px[p + 3] ? 2 : art.px[p + 3] && STONE.includes(colour(p)) ? 1 : 0 };
}
// Its straight banks: the tile, and which way it moves to come closer to its own side.
const SIDE = { w: [frameOf(2, 1, 1, 2), 1, 1], e: [frameOf(1, 2, 2, 1), -1, -1], n: [frameOf(2, 2, 1, 1), -1, 1], s: [frameOf(1, 1, 2, 2), 1, -1] };
const near = (side, x, y) => { const [frame, i, j] = SIDE[side]; return at(frame, x + i * NEAR, y + (j * NEAR) / 2); };

const out = new Uint8Array(W * FRAMES * H * ROWS * 4);
for (let row = 0; row < ROWS; row++) for (let frame = 0; frame < FRAMES; frame++) {
  const [n, e, s, w] = [1, 3, 9, 27].map((k) => Math.floor(frame / k) % 3 === 2);
  if ((row & 1 && !(n && w)) || (row & 2 && !(e && s)) || (row & 4 && !(n && e)) || (row & 8 && !(w && s))) continue; // never asked for
  const narrow = row > 0 || (n && e && s && w);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!art.px[at(frame, x, y).p + 3]) continue;
    const u = y + x / 2 - 7.5, v = y - x / 2 + 8, far = { w: u, e: 16 - u, n: v, s: 16 - v }; // px of the ground from each side
    const nearest = (sides) => near(sides.reduce((a, b) => (far[b] < far[a] ? b : a)), x, y);
    const layers = [at(frame, x, y)];
    if (narrow) layers.push(nearest(['w', 'e', 'n', 's']));
    if ((row & 1 && u <= 8) || (row & 2 && u >= 8)) layers.push(nearest(['n', 's']));
    if ((row & 4 && v <= 8) || (row & 8 && v >= 8)) layers.push(nearest(['w', 'e']));
    const top = layers.reduce((a, b) => (b.is > a.is ? b : a));
    if (top.is) out.set([...art.px.subarray(top.p, top.p + 3), top.is === 2 ? alpha[top.p / 4] : LIP], ((row * H + y) * W * FRAMES + frame * W + x) * 4);
  }
}
writeFileSync(new URL('../public/assets/iso/painterly/water.png', import.meta.url), png(W * FRAMES, H * ROWS, out));
