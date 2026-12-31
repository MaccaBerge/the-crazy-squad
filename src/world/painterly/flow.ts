// Which way the water of a Painterly Twilight level runs, tile by tile, and the stones on its bed. Nobody draws a current: it
// follows from where the water is. Water comes in at the edge of the level, at springs and out of lakes, and goes the shortest way
// to where it leaves. The same water has to pass everywhere, so it is quick where a river is narrow and slow where it is wide, and
// a lake is nothing but a place so wide that one no longer sees it run. waters.ts says what each water is like, glsl.ts draws it. No Phaser.

import type { Slices } from '../../slices';
import type { IsoGrid } from '../iso';
import { paceOf, springs, watersOf, type Arm } from './waters';

const ASIDE = 2; // steps out of the way of a river, from where on its water begins to lie still
const EVEN = 8; // times that the way down is evened out. A river as wide as seven tiles is then smooth from bank to bank
const SOME = 2048; // tiles to do before anything else may go on
export const RUNS = 0.75; // of the third number: a river that runs as it is wide. What is above is how much a narrow place squeezes it

/** Four numbers for each tile: which way along x and y (128 is neither), how much it runs, and where falls land. After all of those, four more for each: what the water is like (waters.ts). `undefined` where there is no water. */
export function* flowOf(g: IsoGrid): Slices<Uint8Array | undefined> {
  const { w, h, tiles } = g, size = w * h, wide = new Uint8Array(size), list: number[] = [];
  for (let k = 0; k < size; k++) {
    if (tiles[k].water || tiles[k].ground === 'bridge' || tiles[k].ground === 'water') (wide[k] = 255), list.push(k); // also where it froze over, or a path of ice would make two waters of one
    if (k % (8 * SOME) === 0) yield;
  }
  if (!list.length) return;
  /** Goes out from the tiles in `line`, over water. */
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
  /** The four beside a tile that are water. */
  const beside = (k: number, does: (to: number) => void) => { const x = k % w; if (x > 0 && wide[k - 1]) does(k - 1); if (x < w - 1 && wide[k + 1]) does(k + 1); if (k >= w && wide[k - w]) does(k - w); if (k < w * (h - 1) && wide[k + w]) does(k + w); };
  const round = (k: number, does: (to: number) => void) => { const x = k % w; for (let j = -w; j <= w; j += w) for (let i = -1; i <= 1; i++) if (x + i >= 0 && x + i < w && k + j >= 0 && k + j < size) does(k + i + j); };
  const edge = (k: number) => { const x = k % w; return x === 0 || x === w - 1 || k < w || k >= w * (h - 1); };

  // How far each tile is from the shore.
  const shore: number[] = [];
  yield* each(list, (k) => { let dry = false; round(k, (to) => { dry ||= !wide[to]; }); if (dry) shore.push(k); });
  for (const k of shore) wide[k] = 1;
  yield* next(shore, (k, from) => wide[k] === 255 && ((wide[k] = Math.min(254, wide[from] + 1)), true));

  const far = new Int32Array(size).fill(-1), across = new Int32Array(size).fill(-1), aside = new Uint8Array(size).fill(255), known = new Uint8Array(size);
  const runs = new Float32Array(size), down = new Float32Array(size), pace = new Float32Array(size), river: number[] = [];
  for (const first of list) {
    if (known[first]) continue;
    yield;
    const all = [first];
    known[first] = 1;
    yield* next(all, (k) => wide[k] > 0 && !known[k] && ((known[k] = 1), true));
    let low = Infinity, high = -Infinity;
    yield* each(all, (k) => { (low = Math.min(low, tiles[k].h)), (high = Math.max(high, tiles[k].h)); });
    // It leaves over the edge of the level where that is lowest, or else gathers where the lowest water is widest. Of several ways out the one furthest down the screen, so a river without a fall runs towards us.
    let end = -1, best = -1;
    yield* each(all, (k) => {
      const way = (tiles[k].h > low ? 0 : edge(k) ? 1e6 : 1e4 + 2e3 * wide[k]) + (k % w) + Math.floor(k / w);
      if (way > best) (best = way), (end = k);
    });
    const order = [end], out = best >= 1e6;
    far[end] = 0;
    if (out) yield* next(order, (k) => wide[k] > 0 && edge(k) && far[k] < 0 && ((far[k] = 0), true));
    yield* next(order, (k, from) => wide[k] > 0 && far[k] < 0 && ((far[k] = far[from] + 1), true));

    // All that is as far from there and joined lies across the water: a cut from bank to bank. `cuts`: the tiles of each, the nearest first.
    const cuts: number[][] = [], broad: number[] = [];
    for (const k of order) {
      if (across[k] >= 0) continue;
      const cut = [k], n = cuts.length;
      let most = wide[k];
      across[k] = n;
      for (const c of cut) round(c, (to) => { if (far[to] === far[k] && across[to] < 0) (across[to] = n), cut.push(to), (most = Math.max(most, wide[to])); });
      cuts.push(cut), broad.push(Math.max(!out && far[k] < 2 * wide[end] ? 2 * wide[end] : 1, Math.min(cut.length, 2 * most))); // a bay beside a river makes the cut long, but not the river wide
      if (n % 256 === 255) yield;
    }
    // From the far ends down: each arm goes on until it meets a longer one or opens into a lake, and from a lake another one goes on.
    const arms: (Arm | undefined)[] = [], least = new Float32Array(cuts.length), begins: number[] = [];
    const done = (a: Arm, ends: 'joins' | 'ends') => { if (a.from !== 'lake' && springs(a, ends, out)) (least[a.at] = a.brings || a.sum / a.long), begins.push(a.at); };
    const start = (from: Arm['from'], at: number): Arm => ({ from, at, long: 0, sum: 0, most: 0, drop: 0, brings: 0 });
    for (let n = cuts.length - 1; n >= 0; n--) {
      const cut = cuts[n], b = broad[n];
      let a = arms[n] ?? start(cut.some(edge) && far[cut[0]] > 0 ? 'edge' : 'land', n);
      if (a.from !== 'lake' && b > (1.8 * a.sum) / a.long + 2) {
        if (a.long < b) (a.sum = b * a.long), (a.brings = 0); // it was only the corner where a wide water begins
        else done(a, 'joins'), (a = start('lake', n));
      } else if (b * 2 < a.most && (a.from === 'lake' || a.long < 1.5 * a.most)) a = start('outlet', n);
      a.long++, (a.sum += b), (a.most = Math.max(a.most, b));
      if (a.long === 8) a.brings = a.sum / 8; // what it widens to further on brings no more water
      const to = new Map<number, number>();
      for (const k of cut) beside(k, (d) => { if (far[d] === far[k] - 1) { to.set(across[d], (to.get(across[d]) ?? 0) + 1); a.drop = Math.max(a.drop, tiles[k].h - tiles[d].h); } });
      let on = -1, most = 0, less = 0;
      for (const [d, share] of to) if (share > most) (less = most), (most = share), (on = d); else less = Math.max(less, share);
      if (less > 0.3 * most) (a.most = broad[on]), (a.sum = broad[on] * a.long); // it parts round an island, which is no narrower river
      if (on < 0) { done(a, out ? 'joins' : 'ends'); continue; }
      const other = arms[on], worth = (o: Arm) => o.long + (o.from === 'edge' ? 6 : 0); // the edge of the level is a surer place for water to come from than a bend in the bank
      if (!other) arms[on] = a; else if (worth(other) >= worth(a)) done(a, 'joins'); else done(other, 'joins'), (arms[on] = a);
      if (n % 256 === 0) yield;
    }
    if (!begins.length && low === high) continue;
    // Then the water itself: as much has to pass every cut. Where it parts round an island each way gets its share.
    const passes = least.slice(), speed = new Float32Array(cuts.length);
    let long = 0;
    for (let n = cuts.length - 1; n >= 0; n--) {
      const to: number[] = [];
      let falls = false;
      for (const k of cuts[n]) beside(k, (d) => { if (far[d] === far[k] - 1) to.push(across[d]), (falls ||= tiles[d].h < tiles[k].h); });
      passes[n] = Math.max(passes[n], least[n]);
      if (falls && !passes[n]) (passes[n] = broad[n]), begins.push(n); // a still tarn that spills over
      if (passes[n]) for (const d of to) passes[d] += passes[n] / to.length;
      if (passes[n]) long = Math.max(long, far[cuts[n][0]]);
      speed[n] = passes[n] / broad[n];
      if (n % 256 === 0) yield;
    }
    if (!begins.length) continue;
    // What lies aside from all the ways the water goes is a bay, and still. `aside`: how many steps aside.
    let line = begins.flatMap((n) => cuts[n]);
    for (const k of line) aside[k] = 0;
    for (const k of line) if (edge(k)) beside(k, (to) => { if (edge(to) && aside[to]) (aside[to] = 0), line.push(to); }); // over the edge it comes in all along
    for (let side = 0; line.length && side <= ASIDE + 3; side++) {
      const off: number[] = [];
      yield* next(line, (k, by) => aside[k] === 255 && (far[k] < far[by] ? ((aside[k] = side), true) : (off.push(k), false)));
      line = off.filter((k) => aside[k] === 255 && ((aside[k] = side + 1), true));
      yield;
    }
    // From the far ends down, so that a river which runs out into a lake is only spent some tiles from its mouth.
    const mine: number[] = [];
    for (let i = order.length - 1; i >= 0; i--) {
      const k = order[i], v = speed[across[k]], near = out ? 1 : Math.max(0, Math.min(1, (far[k] - 3) / 7)); // it comes to rest where it gathers
      let r = aside[k] === 255 ? 0 : (RUNS * smooth(0.28, 0.7, v) + (1 - RUNS) * smooth(1.15, 2.4, v)) * Math.min(1, Math.max(0, 1 - (aside[k] - ASIDE) / 3)) * near;
      if (aside[k] <= ASIDE) beside(k, (up) => { if (far[up] === far[k] + 1) r = Math.max(r, (runs[up] - 0.13) * near); });
      if (r > 0.02) (runs[k] = r), (down[k] = far[k]), mine.push(k), river.push(k); else down[k] = far[k];
      if (i % SOME === 0) yield;
    }
    // One stretch between still water and falls has one pace: two paces side by side would tear what is drawn on the water.
    for (const from of mine) {
      if (pace[from]) continue;
      const reach = [from], lies = tiles[from].h;
      let sum = 0;
      pace[from] = 1;
      yield* next(reach, (k) => runs[k] > 0 && !pace[k] && tiles[k].h === lies && ((pace[k] = 1), true));
      yield* each(reach, (k) => { sum += broad[across[k]]; });
      const p = paceOf({ wide: sum / reach.length, long, drop: high - low, open: out || high > low });
      yield* each(reach, (k) => { pace[k] = p; });
    }
  }
  // Where falls land: how many steps from the north, and sixteen times those from the west.
  const feet: [number, number][] = [];
  yield* each(list, (k) => {
    const over = (to: number, ok: boolean) => (ok && tiles[to].water ? Math.max(0, Math.min(15, tiles[to].h - tiles[k].h)) : 0), n = over(k - w, k >= w) + 16 * over(k - 1, k % w > 0);
    if (n) feet.push([k, n]);
  });
  // Down to where the way out is nearer. Counted in steps that is only ever straight or slanted, so it is evened out until water runs along its banks and round its bends.
  for (let pass = 0; pass < EVEN; pass++) yield* each(river, (k) => {
    if (!far[k] || !aside[k] && edge(k)) return;
    const x = k % w;
    let sum = 0, n = 0;
    if (x > 0 && wide[k - 1]) (sum += down[k - 1]), n++;
    if (x < w - 1 && wide[k + 1]) (sum += down[k + 1]), n++;
    if (k >= w && wide[k - w]) (sum += down[k - w]), n++;
    if (k < w * (h - 1) && wide[k + w]) (sum += down[k + w]), n++;
    if (n > 1) down[k] += 1.5 * (sum / n - down[k]); // a little too far, which gets there in half the times
  });
  const dx = new Float32Array(size), dy = new Float32Array(size);
  yield* each(river, (k) => { beside(k, (to) => { const by = Math.max(-1.5, Math.min(1.5, down[k] - down[to])); if (to === k + 1) dx[k] += by; else if (to === k - 1) dx[k] -= by; else if (to > k) dy[k] += by; else dy[k] -= by; }); });
  for (let pass = 0; pass < 3; pass++) {
    const was = [dx.slice(), dy.slice(), runs.slice()];
    yield* each(river, (k) => {
      let a = 0, b = 0, r = 0, c = 0;
      round(k, (to) => { if (wide[to]) (a += was[0][to]), (b += was[1][to]), (r += was[2][to]), c++; });
      const n = Math.hypot(a, b) || 1;
      (dx[k] = a / n), (dy[k] = b / n), (runs[k] = r / c);
    });
  }
  // The shader smooths between tiles, so the bank has the same numbers as the water beside it.
  const flow = new Uint8Array(size * 8).fill(128, 0, size * 4), sum = new Map<number, number[]>();
  for (let k = 0; k < size; k++) flow[4 * k + 2] = flow[4 * k + 3] = 0;
  for (const [k, n] of feet) flow[4 * k + 3] = n;
  yield* each(river, (k) => {
    const put = [dx[k], dy[k], 255 * runs[k]];
    flow.set([Math.round(128 + 127 * dx[k]), Math.round(128 + 127 * dy[k]), put[2]], 4 * k);
    round(k, (to) => { if (!wide[to]) { const s = sum.get(to); if (s) (s[0] += put[0]), (s[1] += put[1]), (s[2] = Math.max(s[2], put[2])); else sum.set(to, [...put]); } });
  });
  for (const [k, [a, b, fast]] of sum) { const n = Math.hypot(a, b) || 1; flow.set([Math.round(128 + (127 * a) / n), Math.round(128 + (127 * b) / n), fast], 4 * k); }
  yield* watersOf(g, list, wide, pace, flow.subarray(size * 4));
  return flow;
}
const smooth = (low: number, high: number, v: number) => { const t = Math.max(0, Math.min(1, (v - low) / (high - low))); return t * t * (3 - 2 * t); };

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
