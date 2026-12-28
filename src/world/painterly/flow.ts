// Which way the rivers of a Painterly Twilight level run, tile by tile, and the stones on their beds. Nobody draws a current: it
// follows from where the water is. A river ends where it leaves the level at its lowest, or else in a lake, and all of its water
// goes the shortest way there. Lakes lie still. glsl.ts draws it. No Phaser.

import type { Slices } from '../../slices';
import type { IsoGrid } from '../iso';

const LAKE = 4; // tiles from the shore to the middle of a lake. Water up to six tiles wide is a river
const POND = 10; // tiles from end to end, or it is a pond
const NEAR = 4; // tiles round one that say which way the river lies there
const SOME = 2048; // tiles to do before anything else may go on

/** Four numbers for each tile: which way along x and y (128 is neither), how fast, and nothing. `undefined` where no water runs. */
export function* flowOf(g: IsoGrid): Slices<Uint8Array | undefined> {
  const { w, h, tiles } = g, wide = new Uint8Array(w * h), list: number[] = [];
  for (let k = 0; k < w * h; k++) {
    if (tiles[k].water || tiles[k].ground === 'bridge') (wide[k] = 255), list.push(k);
    if (k % (8 * SOME) === 0) yield;
  }
  if (!list.length) return;
  /** Goes out from the tiles in `line`, over water. `far`: 255 or `none` where it hasn't been. */
  const next = function* (line: number[], to: (k: number, from: number) => boolean): Slices<void> {
    for (let i = 0; i < line.length; i++) {
      const k = line[i], x = k % w;
      if (x > 0 && to(k - 1, k)) line.push(k - 1);
      if (x < w - 1 && to(k + 1, k)) line.push(k + 1);
      if (k >= w && to(k - w, k)) line.push(k - w);
      if (k < w * (h - 1) && to(k + w, k)) line.push(k + w);
      if (i % SOME === SOME - 1) yield;
    }
  };
  const each = function* (of: Iterable<number>, does: (k: number) => void): Slices<void> { let n = 0; for (const k of of) { does(k); if (++n % SOME === 0) yield; } };
  // How far each tile is from the shore, then how far from a lake.
  const dry = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !wide[y * w + x];
  const shore: number[] = [], cores: number[] = [];
  yield* each(list, (k) => { const x = k % w, y = (k - x) / w; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (dry(x + i, y + j)) return void shore.push(k); });
  for (const k of shore) wide[k] = 1;
  yield* next(shore, (k, from) => wide[k] === 255 && ((wide[k] = Math.min(254, wide[from] + 1)), true));
  const lake = new Uint8Array(w * h).fill(255);
  yield* each(list, (k) => { if (wide[k] >= LAKE) (lake[k] = 0), cores.push(k); });
  yield* next(cores, (k, from) => wide[k] > 0 && lake[k] === 255 && lake[from] < LAKE + 2 && ((lake[k] = lake[from] + 1), true));

  const far = new Int32Array(w * h).fill(-1), known = new Uint8Array(w * h), dx = new Float32Array(w * h), dy = new Float32Array(w * h), river: number[] = [];
  const edge = (k: number) => { const x = k % w; return x === 0 || x === w - 1 || k < w || k >= w * (h - 1); };
  for (const first of list) {
    if (known[first]) continue;
    const all = [first];
    known[first] = 1;
    yield* next(all, (k) => wide[k] > 0 && !known[k] && ((known[k] = 1), true));
    let low = Infinity;
    yield* each(all, (k) => { low = Math.min(low, tiles[k].h); });
    // Of several ways out the one furthest down the screen, so a river without a fall runs towards us.
    let end = -1, best = -1;
    yield* each(all, (k) => {
      const way = (tiles[k].h > low ? 0 : edge(k) ? 40000 : lake[k] === 0 ? 20000 : 10000) + (k % w) + Math.floor(k / w);
      if (way > best) (best = way), (end = k);
    });
    const ends = [end], brim = best >= 40000;
    far[end] = 0;
    if (brim) yield* next(ends, (k) => wide[k] > 0 && edge(k) && far[k] < 0 && ((far[k] = 0), true));
    yield* next(ends, (k, from) => wide[k] > 0 && far[k] < 0 && ((far[k] = far[from] + 1), true));
    if (!brim && far[ends[ends.length - 1]] < POND) continue;
    yield* each(all, (k) => { if (lake[k] >= LAKE) river.push(k); });
  }
  // Where falls land: how many steps from the north, and sixteen times those from the west.
  const feet: [number, number][] = [];
  yield* each(list, (k) => {
    const over = (to: number, ok: boolean) => (ok && tiles[to].water ? Math.max(0, Math.min(15, tiles[to].h - tiles[k].h)) : 0), n = over(k - w, k >= w) + 16 * over(k - 1, k % w > 0);
    if (n) feet.push([k, n]);
  });
  if (!river.length && !feet.length) return;
  // Down to where the way out is nearer. That goes in steps, so where the water round a tile lies in a clear line, it is that line.
  // Then it is evened out, so that bends are round.
  yield* each(river, (k) => {
    const x = k % w, down = (to: number, ok: boolean) => (ok && far[to] >= 0 ? far[k] - far[to] : 0);
    dx[k] = down(k + 1, x < w - 1) - down(k - 1, x > 0), dy[k] = down(k + w, k < w * (h - 1)) - down(k - w, k >= w);
    const y = (k - x) / w;
    let n = 0, a = 0, b = 0, aa = 0, ab = 0, bb = 0;
    for (let j = -NEAR; j <= NEAR; j++) for (let i = -NEAR; i <= NEAR; i++) {
      if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h || !wide[k + j * w + i]) continue;
      n++, (a += i), (b += j), (aa += i * i), (ab += i * j), (bb += j * j);
    }
    const xx = aa / n - (a / n) ** 2, yy = bb / n - (b / n) ** 2, xy = ab / n - (a * b) / n / n, long = Math.hypot(xx - yy, 2 * xy) / (xx + yy || 1);
    if (long < 0.35) return;
    const turn = Math.atan2(2 * xy, xx - yy) / 2, on = dx[k] * Math.cos(turn) + dy[k] * Math.sin(turn);
    if (Math.abs(on) > 0.5) (dx[k] = Math.sign(on) * Math.cos(turn)), (dy[k] = Math.sign(on) * Math.sin(turn));
  });
  const round = (k: number, does: (to: number) => void) => { const x = k % w; for (let j = -w; j <= w; j += w) for (let i = -1; i <= 1; i++) if (x + i >= 0 && x + i < w && k + j >= 0 && k + j < w * h) does(k + i + j); };
  for (let pass = 0; pass < 4; pass++) {
    const was = [dx.slice(), dy.slice()];
    yield* each(river, (k) => { let a = 0, b = 0; round(k, (to) => { a += was[0][to], b += was[1][to]; }); const n = Math.hypot(a, b) || 1; (dx[k] = a / n), (dy[k] = b / n); });
  }
  // The shader smooths between tiles, so the bank has the same numbers as the water beside it.
  const out = new Uint8Array(w * h * 4).fill(128), sum = new Map<number, number[]>();
  for (let k = 0; k < w * h; k++) out[4 * k + 2] = out[4 * k + 3] = 0;
  for (const [k, n] of feet) out[4 * k + 3] = n;
  yield* each(river, (k) => {
    const fast = 255 * Math.min(1, (lake[k] - LAKE + 1) / 3), put = [dx[k], dy[k], fast];
    out.set([Math.round(128 + 127 * dx[k]), Math.round(128 + 127 * dy[k]), fast], 4 * k);
    round(k, (to) => { if (!wide[to]) { const s = sum.get(to); if (s) (s[0] += put[0]), (s[1] += put[1]), (s[2] = Math.max(s[2], fast)); else sum.set(to, [...put]); } });
  });
  for (const [k, [a, b, fast]] of sum) { const n = Math.hypot(a, b) || 1; out.set([Math.round(128 + (127 * a) / n), Math.round(128 + (127 * b) / n), fast], 4 * k); }
  return out;
}

/** Round stones side by side on 256 × 256 px of the world, that go on into themselves, in the numbers `into` has for green (how bright, 0 between them) and blue (one for each stone). */
export function stones(into: Uint8Array) {
  const SIZE = 256, CELL = 8, N = SIZE / CELL, at = new Float32Array(N * N * 3);
  // Some places have no stone of their own, so those round them are larger.
  for (let k = 0; k < at.length; k += 3) (at[k] = Math.random() > 0.28 ? 0.12 + 0.76 * Math.random() : 99), (at[k + 1] = 0.12 + 0.76 * Math.random()), (at[k + 2] = 255 * Math.random());
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const cx = x >> 3, cy = y >> 3;
    let one = 1e6, two = 1e6, ox = 0, oy = 0, tone = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const k = 3 * (((cy + j) & (N - 1)) * N + ((cx + i) & (N - 1)));
      if (at[k] === 99) continue;
      const a = x + 0.5 - (cx + i + at[k]) * CELL, b = y + 0.5 - (cy + j + at[k + 1]) * CELL, d = a * a + b * b;
      if (d < one) (two = one), (one = d), (ox = a), (oy = b), (tone = at[k + 2]); else if (d < two) two = d;
    }
    const top = Math.max(0, Math.min(1, (Math.sqrt(two) - Math.sqrt(one) - 0.7) / 2.2)), n = 4 * (y * SIZE + x);
    into[n + 1] = 255 * Math.max(0, Math.min(1, top * top * (3 - 2 * top) * (0.62 - 0.045 * (ox + 0.55 * oy)))); // lit from the upper left of the screen
    into[n + 2] = tone;
  }
  return into;
}
