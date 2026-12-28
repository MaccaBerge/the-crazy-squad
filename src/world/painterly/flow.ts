// Which way the rivers of a Painterly Twilight level run, tile by tile, and the stones on their beds. Nobody draws a current: it
// follows from where the water is. A river ends where it leaves the level at its lowest, or else in a lake, and all of its water
// goes the shortest way there. Lakes and ponds lie still. waters.ts says what each water is like. glsl.ts draws it. No Phaser.

import type { Slices } from '../../slices';
import type { IsoGrid } from '../iso';
import { paceOf, watersOf, type Reach } from './waters';

const LAKE = 4; // tiles from the shore to the middle of a lake. Water up to six tiles wide is a river
const ASIDE = 2; // steps out of the way of a river, from where on its water begins to lie still
const NEAR = 4; // tiles round one that say which way the river lies there
const SOME = 2048; // tiles to do before anything else may go on

/** Four numbers for each tile: which way along x and y (128 is neither), how much of a river it is, and where falls land. After all of those, four more for each: what the water is like (waters.ts). `undefined` where there is no water. */
export function* flowOf(g: IsoGrid): Slices<Uint8Array | undefined> {
  const { w, h, tiles } = g, wide = new Uint8Array(w * h), list: number[] = [];
  for (let k = 0; k < w * h; k++) {
    if (tiles[k].water || tiles[k].ground === 'bridge' || tiles[k].ground === 'water') (wide[k] = 255), list.push(k); // also where it froze over, or a path of ice would make two waters of one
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

  const far = new Int32Array(w * h).fill(-1), known = new Uint8Array(w * h), dx = new Float32Array(w * h), dy = new Float32Array(w * h), river: number[] = [], pace = new Float32Array(w * h), still = new Uint8Array(w * h);
  const edge = (k: number) => { const x = k % w; return x === 0 || x === w - 1 || k < w || k >= w * (h - 1); };
  for (const first of list) {
    if (known[first]) continue;
    yield;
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
    // What is no lake may be a river, or only a pond, a bay or the corner of a lake: its shape and its ends tell.
    for (const from of all) {
      if (lake[from] < LAKE || known[from] > 1) continue;
      const arm = [from], r: Reach = { tiles: 0, long: 0, drop: 0, ends: 0 };
      known[from] = 2;
      yield* next(arm, (k) => wide[k] > 0 && lake[k] >= LAKE && known[k] !== 2 && ((known[k] = 2), true));
      let near = Infinity, most = 0, down = Infinity, up = 0, sides = 0;
      yield* each(arm, (k) => {
        const x = k % w, d = far[k], t = tiles[k].h;
        (near = Math.min(near, d)), (most = Math.max(most, d)), (down = Math.min(down, t)), (up = Math.max(up, t));
        if (x === 0) sides |= 1; if (x === w - 1) sides |= 2; if (k < w) sides |= 4; if (k >= w * (h - 1)) sides |= 8;
        if (lake[k] === LAKE) sides |= 16;
      });
      for (; sides; sides &= sides - 1) r.ends++;
      (r.tiles = arm.length), (r.long = most - near + 1), (r.drop = up - down);
      const p = paceOf(r);
      if (!p) continue;
      yield* each(arm, (k) => { river.push(k), (pace[k] = p); });
      // Water comes in at the edge of the level, under falls and out of lakes, and goes the shortest way out. What lies aside from all of those ways
      // is a bay, and still too, unless it is a brook of its own. `side`: how many steps aside.
      const fed = (k: number, to: number, ok: boolean) => ok && wide[to] > 0 && (tiles[to].h > tiles[k].h || (lake[to] < LAKE && far[to] > far[k]));
      let line: number[] = [];
      yield* each(arm, (k) => { const x = k % w; if (edge(k) || fed(k, k + 1, x < w - 1) || fed(k, k - 1, x > 0) || fed(k, k + w, k < w * (h - 1)) || fed(k, k - w, k >= w)) line.push(k); });
      for (const k of line) known[k] = 3;
      for (let side = 0; line.length; side++) {
        const aside: number[] = [];
        yield* next(line, (k, by) => known[k] === 2 && (far[k] < far[by] ? ((known[k] = 3), (still[k] = side), true) : (aside.push(k), false)));
        line = aside.filter((k) => known[k] === 2 && ((known[k] = 3), (still[k] = Math.min(255, side + 1)), true));
        yield;
      }
      for (const k of arm) {
        if (known[k] !== 3 || still[k] <= ASIDE) continue;
        const bay = [k];
        let end = 0;
        known[k] = 4;
        yield* next(bay, (to) => known[to] === 3 && still[to] > ASIDE && ((known[to] = 4), true));
        yield* each(bay, (to) => { end = Math.max(end, still[to]); });
        if (paceOf({ tiles: bay.length, long: end - ASIDE, drop: 0, ends: 1 })) yield* each(bay, (to) => { still[to] = 0; });
      }
    }
  }
  // Where falls land: how many steps from the north, and sixteen times those from the west.
  const feet: [number, number][] = [];
  yield* each(list, (k) => {
    const over = (to: number, ok: boolean) => (ok && tiles[to].water ? Math.max(0, Math.min(15, tiles[to].h - tiles[k].h)) : 0), n = over(k - w, k >= w) + 16 * over(k - 1, k % w > 0);
    if (n) feet.push([k, n]);
  });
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
  const out = new Uint8Array(w * h * 8).fill(128, 0, w * h * 4), sum = new Map<number, number[]>();
  for (let k = 0; k < w * h; k++) out[4 * k + 2] = out[4 * k + 3] = 0;
  for (const [k, n] of feet) out[4 * k + 3] = n;
  yield* each(river, (k) => {
    const fast = 255 * Math.min(1, (lake[k] - LAKE + 1) / 3) * Math.min(1, Math.max(0, 1 - (still[k] - ASIDE) / 3)), put = [dx[k], dy[k], fast];
    out.set([Math.round(128 + 127 * dx[k]), Math.round(128 + 127 * dy[k]), fast], 4 * k);
    round(k, (to) => { if (!wide[to]) { const s = sum.get(to); if (s) (s[0] += put[0]), (s[1] += put[1]), (s[2] = Math.max(s[2], fast)); else sum.set(to, [...put]); } });
  });
  for (const [k, [a, b, fast]] of sum) { const n = Math.hypot(a, b) || 1; out.set([Math.round(128 + (127 * a) / n), Math.round(128 + (127 * b) / n), fast], 4 * k); }
  yield* watersOf(g, list, wide, pace, out.subarray(w * h * 4));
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
