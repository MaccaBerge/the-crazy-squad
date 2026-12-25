// Makes the text of a level as small as it can be, and gives back that very text. The editor packs a level before it sends or
// saves it. The service keeps it packed, and unpacks it for an editor from before this. How it works: docs/level-packing.md.
//
// NOTHING HERE MAY CHANGE what an already packed level unpacks to: the numbers, the contexts and their order are the format.
// A better way gets a new FORMAT beside this one. So it uses nothing from outside this file, also where the game has the same.
// It has to come out the same on every computer: whole numbers, and of the others only + - * /, never Math.exp and the like.

type Slices<T> = Generator<undefined, T>;
const MARK = [0x43, 0x53, 0x4c], FORMAT = 1; // "CSL"
const HEAD = 13; // the mark, the format, how it is packed, the length of the text and its sum
/** Far above any level there can be. A packed level that says it is longer is not unpacked. */
const LONGEST = 12_000_000;
const broken = () => new Error('This packed level is damaged.');

// ---------- numbers ----------
const exp = (x: number) => { let t = 1, s = 1; for (let i = 1, y = x / 1024; i < 9; i++) s += t *= y / i; for (let i = 0; i < 10; i++) s *= s; return s; };
/** A sum of evidence as a chance, for -12 to 12 in steps of 1/128. */
const CHANCE = Float64Array.from({ length: 3073 }, (_, i) => 1 / (1 + exp(-(i - 1536) / 128)));
/** And back, for 4096 chances. */
const EVIDENCE = Float64Array.from({ length: 4096 }, (_, i) => { const z = (i + 0.5) / (4095.5 - i); let y = 0; for (let n = 0; n < 40; n++) { const e = exp(y); y += 2 * (z - e) / (z + e); } return y; });
/** How fast a chance learns: at first quickly, then by less and less. */
const RATE = Float64Array.from({ length: 256 }, (_, n) => 1 / (n + 1.35));
const MOST_SEEN = 120;

/** Guesses the next bit from what came before in the same surroundings, and spends the less on it the better the guess was.
 *  Reading and writing go through the same calls, so they can't come apart: `bit` returns the bit that was given, or read. */
class Coder {
  private readonly chance: Uint16Array;
  private readonly seen: Uint8Array;
  private readonly from: Uint8Array | undefined;
  private readonly shift: number;
  private readonly weights = new Map<number, Float64Array>();
  /** What surrounds the next symbol. Whoever asks for one fills in as many as they use. */
  readonly ctx = new Int32Array(8);
  private readonly at = new Int32Array(8);
  private readonly say = new Float64Array(8);
  private low = 0; private high = 0xffffffff; private x = 0; private i = 0;
  private out: Uint8Array; private n = 0;
  constructor(from: Uint8Array | undefined, size: number) { // no shorthand here: Node runs this file as it is, and can't read it
    this.from = from, (this.shift = 32 - size), (this.chance = new Uint16Array(1 << size).fill(32768)), (this.seen = new Uint8Array(1 << size));
    this.out = new Uint8Array(from ? 0 : 4096);
    if (from) for (let k = 0; k < 4; k++) this.x = ((this.x << 8) | this.next()) >>> 0;
  }
  private next() { return this.i < this.from!.length ? this.from![this.i++] : (this.i++, 255); }
  /** More was read than there is: it was cut off. */
  get past() { return !!this.from && this.i > this.from.length + 4; }
  /** It only learns: nothing is written or read. */
  quiet = false;
  get reading() { return !!this.from; }
  private put(b: number) { if (this.n === this.out.length) { const o = new Uint8Array(this.n * 2); o.set(this.out), (this.out = o); } this.out[this.n++] = b; }
  /** What is read past the end is 255, so one byte says where it stops. */
  end(): Uint8Array { this.put(this.low >>> 24); return this.out.slice(0, this.n); }

  private bit(b: number, count: number, w: Float64Array, wAt: number): number {
    const { at, say, chance, seen } = this;
    let sum = 0;
    for (let k = 0; k < count; k++) sum += (say[k] = EVIDENCE[chance[at[k]] >> 4]) * w[wAt + k];
    const s = sum > 11.99 ? 11.99 : sum < -11.99 ? -11.99 : sum, f = (s + 12) * 128, i = Math.floor(f), p = CHANCE[i] + (CHANCE[i + 1] - CHANCE[i]) * (f - i);
    let P = Math.floor(p * 65536);
    P = P < 1 ? 1 : P > 65535 ? 65535 : P;
    if (!this.quiet) {
      const range = this.high - this.low, mid = this.low + Math.floor(range / 65536) * P + (((range % 65536) * P) >>> 16);
      if (this.from) b = this.x <= mid ? 1 : 0;
      if (b) this.high = mid; else this.low = mid + 1;
      while (((this.low ^ this.high) & 0xff000000) === 0) {
        if (this.from) this.x = ((this.x << 8) | this.next()) >>> 0; else this.put(this.high >>> 24);
        this.low = (this.low << 8) >>> 0, (this.high = ((this.high << 8) | 255) >>> 0);
      }
    }
    const err = (b - p) * 0.014;
    for (let k = 0; k < count; k++) {
      const a = at[k], n = seen[a];
      w[wAt + k] += err * say[k];
      chance[a] += Math.trunc(((b ? 65535 : 0) - chance[a]) * RATE[n]);
      if (n < MOST_SEEN) seen[a] = n + 1;
    }
    return b;
  }
  /** One symbol of so many bits, told by the first `count` of `ctx`. `field`: what kind of thing it is, each with its own experience. */
  sym(v: number, bits: number, count: number, field: number): number {
    let w = this.weights.get(field);
    if (!w) this.weights.set(field, (w = new Float64Array(count << bits).fill(1.4 / count)));
    const { ctx, at, shift } = this;
    let node = 1;
    for (let k = bits - 1; k >= 0; k--) {
      for (let c = 0; c < count; c++) at[c] = Math.imul(Math.imul(ctx[c] ^ (c * 0x3d4d51cb + field * 0x2545f491), 0x9e3779b1) + Math.imul(node, 0x6f4f2a35) ^ (ctx[c] >>> 15), 0x85ebca6b) >>> shift;
      node = (node << 1) | this.bit((v >>> k) & 1, count, w, node * count);
    }
    return node - (1 << bits);
  }
  /** Any whole number from 0, the small ones cheaply. */
  number(v: number, field: number): number {
    const { ctx } = this;
    ctx[0] = 0;
    const long = this.sym(32 - Math.clz32(v + 1), 6, 1, field);
    let n = 1;
    for (let k = long - 2; k >= 0; k--) (ctx[0] = long * 64 + k), (n = n * 2 + this.sym(((v + 1) >>> k) & 1, 1, 1, field + 1));
    return n - 1;
  }
}

// ---------- text ----------
/** What a level's text tends to say, so the first words of it are no surprise. */
const USUAL = '[{"format":12,"name":"My first level","look":"valley","scatter":true,"heights":["0",32,32,0],"ground":[".~ =NW",32,32,0],"path":[".#",32,32,0],"floor":[".derw",64,64,0],"pieces":{"3,12":"p1","14,12":"s1"},"light":{"time":18.5,"passes":true,"mist":35,"mood":"twilight"},"weather":{"rain":"clear","wind":40,"leaves":20,"puddles":50},"snow":[".123",32,32,0],"tall":[".^",32,32,0],"wild":{"much":50},"sound":{"music":"calm","nature":60},"soil":["012345",33,33,0],"keep":[".#",32,32,0],"groves":[{"id":1,"version":1,"preset":"Balanced","seed":57,"density":100,"cluster":62,"solids":true,"shrubs":true,"details":true,"keepClear":true,"x":0,"y":0,"rows":[".#",32,32,0]},{"id":2,"version":1,"preset":"Forest edge","seed":4821,"density":275,"cluster":40,"solids":false,"shrubs":true,"details":true,"keepClear":true,"x":1,"y":2,"rows":[".#",30,28,0]},{"id":3,"version":1,"preset":"Damp bank"},{"id":4,"version":1,"preset":"Sparse clearing"}],"things":[{"kind":"start","x":16,"y":16},{"kind":"exit","x":3,"y":28},{"kind":"checkpoint","x":12,"y":7},{"kind":"cabin","x":20,"y":20,"inside":{"look":"stone","light":"dim","floor":[],"things":[]}},{"kind":"lantern","x":5,"y":5,"lamp":{"power":150},"dx":-4,"dy":3},{"kind":"campfire","x":9,"y":9},{"kind":"treat","x":4,"y":21},{"kind":"twilight-spruce","x":11,"y":2,"flip":true,"turn":40,"dx":2,"dy":-6,"locked":true},{"kind":"gate","x":8,"y":3,"id":1},{"kind":"hack","x":8,"y":3,"opens":[1],"scene":{"start":"near","steps":[{"do":"say","who":"marcus","text":""}]}},{"kind":"air-mist","x":2,"y":2,"air":{}},{"kind":"lib-"},0],"plants":0},["twilight-grass-tuft","twilight-grass-clump","twilight-wildflowers","twilight-herb","twilight-maple-leaves","twilight-curled-fern","twilight-round-shrub","twilight-young-birch","twilight-berry-bush","twilight-fern","twilight-silver-birch","twilight-stump","twilight-arching-fern","twilight-pinecone","twilight-toadstools","twilight-branch","twilight-oak-leaf","twilight-young-spruce","twilight-juniper","twilight-blueberry","twilight-leaning-pine","twilight-spruce","twilight-windswept-pine","twilight-old-oak","twilight-fallen-log","twilight-bare-snag","twilight-broken-trunk","twilight-pebbles","twilight-twig","twilight-flat-slate","twilight-moss-stone","twilight-loose-stones","twilight-moss-boulder","twilight-slate-outcrop","twilight-reeds"],"012",[[1,240,0]]]';
/** Letters, each guessed from up to six before it. */
function* spell(c: Coder, given: Uint8Array | undefined, length: number, quiet = false): Slices<Uint8Array> {
  const out = quiet ? given! : new Uint8Array(length), { ctx } = c;
  let word = 0;
  for (let i = 0; i < length; i++) {
    const a = i ? out[i - 1] : 0, b = i > 1 ? out[i - 2] : 0, d = i > 2 ? out[i - 3] : 0, e = i > 3 ? out[i - 4] : 0, f = i > 4 ? out[i - 5] : 0, g = i > 5 ? out[i - 6] : 0;
    ctx[0] = a, (ctx[1] = a | (b << 8)), (ctx[2] = a | (b << 8) | (d << 16)), (ctx[3] = a | (b << 8) | (d << 16) | (e << 24)), (ctx[4] = Math.imul(ctx[3], 0x2f0b4c47) + f * 257 + g), (ctx[5] = Math.imul(word, 0x5bd1e995) + a), (ctx[6] = 0);
    const v = (out[i] = c.sym(given ? given[i] : 0, 8, 7, 1));
    word = (v >= 97 && v <= 122) || v > 127 ? Math.imul(word + v, 0x2c1b3c6d) : 0;
    if (i % 4000 === 3999) yield;
    if (c.past) throw broken();
  }
  return out;
}

// ---------- the map ----------
/** A row of characters for every row of tiles, as numbers in `chars`. */
const ALIKE = 100;
interface Plane { w: number; h: number; bits: number; cells: Uint8Array }
const around = (p: Plane | undefined, x: number, y: number) => (!p || x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : p.cells[y * p.w + x]);
const bitsFor = (n: number) => 32 - Math.clz32(n - 1);
/** `heights` and `ground` tell a lot about what lies on them. `corners`: it has a value for every corner of a tile, not for the tile. */
function* plane(c: Coder, p: Plane, field: number, heights?: Plane, ground?: Plane, corners = false, soil?: Plane, other?: Plane, ox = 0, oy = 0): Slices<void> {
  const { w, h, bits, cells } = p, { ctx } = c;
  if (!bits) return;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, W = x ? cells[i - 1] : 0, N = y ? cells[i - w] : 0, NW = x && y ? cells[i - w - 1] : 0, NE = y && x < w - 1 ? cells[i - w + 1] : 0, WW = x > 1 ? cells[i - 2] : 0, NN = y > 1 ? cells[i - 2 * w] : 0;
      const NNE = y > 1 && x < w - 1 ? cells[i - 2 * w + 1] : 0, NEE = y && x < w - 2 ? cells[i - w + 2] : 0, NNW = y > 1 && x ? cells[i - 2 * w - 1] : 0, NWW = y && x > 1 ? cells[i - w - 2] : 0;
      const X = x + ox, Y = y + oy, near = W | (N << 4) | (NW << 8) | (NE << 12);
      ctx[0] = W | (N << 4), (ctx[1] = near), (ctx[2] = near | (WW << 16) | (NN << 20)), (ctx[3] = Math.imul(ctx[2] ^ (NNE << 24) ^ (NEE << 28), 0x9e3779b1) + NNW * 17 + NWW);
      let count = 4;
      if (heights) {
        const here = around(heights, X, Y), s = (a: number) => (a > here ? 2 : a < here ? 1 : 0);
        const slope = corners ? s(around(heights, X - 1, Y)) * 9 + s(around(heights, X, Y - 1)) * 3 + s(around(heights, X - 1, Y - 1)) : s(around(heights, X - 1, Y)) * 27 + s(around(heights, X + 1, Y)) * 9 + s(around(heights, X, Y - 1)) * 3 + s(around(heights, X, Y + 1));
        const land = ground ? corners ? around(ground, X, Y) | (around(ground, X - 1, Y) << 3) | (around(ground, X, Y - 1) << 6) | (around(ground, X - 1, Y - 1) << 9) : around(ground, X, Y) | (around(ground, X + 1, Y) << 3) | (around(ground, X, Y + 1) << 6) | (around(ground, X - 1, Y) << 9) | (around(ground, X, Y - 1) << 12) : 0;
        ctx[4] = slope | (W << 8) | (N << 12) | ((around(other, X, Y)) << 16), (ctx[5] = land | (W << 16) | (N << 20) | (NE << 24)), (ctx[6] = Math.imul(near, 0x2f0b4c47) + slope * 32768 + land), (count = 7);
        if (soil) ctx[7] = around(soil, X, Y) | (around(soil, X + 1, Y) << 3) | (around(soil, X, Y + 1) << 6) | (around(soil, X + 1, Y + 1) << 9) | (around(other, X, Y) << 12) | (W << 16) | (N << 20), (count = 8);
      }
      // Where all round it is one thing, it most often is that too, and one bit says so.
      if (bits > 1 && y && W === N && W === NW && W === NE && W === NN && W === WW) { if (c.sym(cells[i] === W ? 1 : 0, 1, count, field + ALIKE)) { cells[i] = W; continue; } }
      cells[i] = c.sym(cells[i], bits, count, field);
    }
    if (y % 4 === 3) yield;
    if (c.past) throw broken();
  }
}

// ---------- plants ----------
interface Plant { kind: number; x: number; y: number; flip: boolean; dx: number; dy: number }
/** The dice of the nature brush (scatterSteps in groves.ts), as they were when this format was made. They only help to guess where
 *  plants stand. Every plant is still in here: if the brush changes, new levels take a little more room and old ones stay the same. */
function dice(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1597334677);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d), (h = Math.imul(h ^ (h >>> 15), 0x846ca68b));
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** What it picks from: by ground, then details, shrubs and solid things. */
const POOLS = [
  ['grass-tuft grass-clump wildflowers herb grass-tuft maple-leaves curled-fern', 'round-shrub young-birch berry-bush fern', 'silver-birch stump'],
  ['arching-fern curled-fern pinecone toadstools branch oak-leaf grass-clump', 'young-spruce juniper blueberry fern leaning-pine', 'spruce windswept-pine old-oak fallen-log bare-snag broken-trunk'],
  ['pebbles twig oak-leaf', '', ''],
  ['pebbles maple-leaves pinecone twig', '', ''],
  ['flat-slate moss-stone pebbles pebbles grass-tuft', 'loose-stones', 'moss-boulder slate-outcrop'],
  ['reeds reeds moss-stone herb arching-fern curled-fern', 'fern blueberry', ''],
].map((all) => all.map((s) => (s ? s.split(' ').map((n) => `twilight-${n}`) : [])));
/** A planted area. `sx`, `sy`: how far the level has grown up and to the left since, so the dice are those of where it was. */
interface Area { seed: number; cluster: number; x: number; y: number; rows: Plane; sx: number; sy: number }
const roll = (a: Area, x: number, y: number, n: number) => dice(x - a.sx, y - a.sy, a.seed * 31 + n);

/** How near something stands, from 0 (out of reach) to 7 (here), for the tiles round it. */
const REACH = 3, NEAR = Array.from({ length: 49 }, (_, n) => { const i = (n % 7) - REACH, j = Math.floor(n / 7) - REACH, a = 16 * (i - j), b = 8 * (i + j), d = a * a + b * b; return d === 0 ? 7 : d < 290 ? 6 : d < 400 ? 5 : d < 900 ? 4 : d < 1100 ? 3 : d < 1600 ? 2 : d < 2500 ? 1 : 0; });
/** The ground, and what stands on it so far. */
class Ground {
  readonly near: Uint8Array[]; // of solid things, shrubs and details
  readonly m: Uint8Array; // what most of it is, times 4, with 2 for a path or a clearing and 1 where two kinds meet
  readonly level: Uint8Array; // the tiles round it are as high, and dry
  readonly w: number;
  readonly h: number;
  readonly land?: Plane;
  constructor(w: number, h: number, soil?: Plane, heights?: Plane, land?: Plane) {
    (this.w = w), (this.h = h), (this.land = land);
    this.near = [0, 1, 2].map(() => new Uint8Array(w * h)), (this.m = new Uint8Array(w * h)), (this.level = new Uint8Array(w * h));
    const many = new Uint8Array(16);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
      const c = [around(soil, x, y), around(soil, x + 1, y), around(soil, x + 1, y + 1), around(soil, x, y + 1)];
      for (const v of c) many[v]++;
      let m = 0;
      for (let v = 1; v < 16; v++) if (many[v] > many[m]) m = v;
      this.m[k] = (m & 15) * 4 + (many[2] || many[3] ? 2 : 0) + (many[m] < 4 ? 1 : 0);
      for (const v of c) many[v] = 0;
      const high = around(heights, x, y);
      let same = 1;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (around(heights, x + i, y + j) !== high) same = 0;
      this.level[k] = same;
    }
  }
  put(x: number, y: number, size: number) {
    const on = this.near[size], { w, h } = this;
    for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) { const X = x + i, Y = y + j, n = NEAR[(j + REACH) * 7 + i + REACH]; if (X >= 0 && Y >= 0 && X < w && Y < h && on[Y * w + X] < n) on[Y * w + X] = n; }
  }
}
const KIND = 40, FLIP = 41, OFFSET = 42, AGAIN = 45, TURN = 46, RUN = 47, STANDS = 50, STEP = 60;

/** What one plant is, once it is known where it stands. */
function onePlant(c: Coder, t: Plant, size: number, bits: number, g: Ground, names: Map<string, number>, a: Area | undefined, last: number): Plant {
  const { ctx } = c, k = t.y * g.w + t.x, m = g.m[k] >> 2, at = (n: number) => (a ? roll(a, t.x, t.y, n) : 0), r3 = at(3), r8 = at(8);
  const pool = POOLS[m]?.[2 - size], guess = a && pool?.length ? names.get(pool[Math.floor(r3 * pool.length)]) ?? 1023 : 1022, here = m * 4 + size;
  ctx[0] = here, (ctx[1] = guess * 64 + here), (ctx[2] = Math.floor(r3 * 60) * 64 + here), (ctx[3] = (Math.floor(r3 * 24) * 16 + Math.floor(r8 * 12)) * 64 + here), (ctx[4] = a ? guess * 16 + Math.floor(r8 * 12) : last);
  t.kind = c.sym(t.kind, bits, 5, KIND);
  const f = at(7) < 0.5 ? 1 : 0;
  ctx[0] = f + (a ? 2 : 0), (ctx[1] = t.kind * 4 + ctx[0]);
  t.flip = !!c.sym(t.flip ? 1 : 0, 1, 2, FLIP);
  const X = a ? 2 * Math.floor(at(4) * 5) + 4 : 0, Y = a ? 2 * Math.floor(at(5) * 5) + 4 : 0;
  ctx[0] = X * 4 + size, (ctx[1] = t.kind * 16 + X), (ctx[2] = t.kind);
  t.dx = c.sym(t.dx + 8, 4, 3, OFFSET) - 8;
  ctx[0] = Y * 4 + size, (ctx[1] = t.kind * 16 + Y), (ctx[2] = t.kind * 16 + t.dx + 8);
  t.dy = c.sym(t.dy + 8, 4, 3, OFFSET + 1) - 8;
  return t;
}

/** How a group of plants is kept. By tile: only whether something stands there is told, and the order follows from it. GROWN: they are in
 *  the order the brush makes them. LISTED: one after the other. */
const BY_ROW = 0, GROWN = 1, LISTED = 2;
interface Group { sx?: number; sy?: number; made: number; how: number; plants: Plant[]; count: number }
/** `sizes`: for each kind 0 solid, 1 shrub, 2 detail. Big ones go first, since the small ones make room for them. */
function* group(c: Coder, one: Group, g: Ground, kinds: string[], sizes: number[], area: Area | undefined): Slices<void> {
  const { w, h } = g, { ctx } = c, bits = bitsFor(kinds.length), names = new Map(kinds.map((k, i) => [k, i])), given = c.reading ? undefined : one.plants;
  if (one.how === LISTED) {
    let x = 0, y = 0, last = 0;
    const step = (d: number, most: number) => { const v = ((d % most) + most) % most; return c.number(v * 2 < most ? v * 2 : (most - v) * 2 - 1, STEP); }, back = (v: number, most: number) => (v % 2 ? most - (v + 1) / 2 : v / 2);
    for (let i = 0; i < one.count; i++) {
      const t = given ? { ...given[i] } : { kind: 0, x: 0, y: 0, flip: false, dx: 0, dy: 0 };
      x = (x + back(step(t.x - x, w), w)) % w, (y = (y + back(step(t.y - y, h), h)) % h), (t.x = x), (t.y = y);
      onePlant(c, t, 2, bits, g, names, area, last), (last = t.kind);
      if (!given) one.plants.push(t);
      if (i % 500 === 499) yield;
      if (c.past) throw broken();
    }
    return;
  }
  // By tile. `first` and `after` hold the plants of each tile, in order.
  const found: { t: Plant; run: number; size: number }[] = [], tiles = new Map<number, { t: Plant; run: number; size: number }[]>(), sorted = one.how === GROWN && area ? area : undefined;
  if (given) {
    let run = 0, was = 2;
    for (const p of given) { const t = { ...p }, k = t.y * w + t.x, r = sorted ? roll(sorted, t.x, t.y, 6) : 0; if (sorted && r > was) run++; was = r; const e = { t, run, size: sizes[t.kind] }, on = tiles.get(k); if (on) on.push(e); else tiles.set(k, [e]); }
  }
  // What is not in this group is not asked about on every tile.
  let has = 0, strays = 0;
  for (const on of tiles.values()) for (const { t, size } of on) (has |= 1 << size), (strays |= area && !around(area.rows, t.x - area.x, t.y - area.y) ? 1 : 0);
  (has = c.number(has, 92)), (strays = c.number(strays, 92));
  const full = new Uint8Array(w * h), done = new Map<number, { t: Plant; run: number; size: number }[]>();
  for (let size = 0; size < 3; size++) {
    if (!(has & (1 << size))) continue;
    const field = STANDS + size, [solid, shrub, detail] = g.near;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x, m = g.m[k], inside = area ? around(area.rows, x - area.x, y - area.y) : 0;
        if (area && !inside && !strays) continue;
        const land = around(g.land, x, y);
        let q = 0, kind = 0;
        if (area && inside) {
          const ax = x - area.sx, ay = y - area.sy, chance = 1 + (area.cluster / 100) * (dice(ax >> 2, ay >> 2, area.seed) + dice((ax + 2) >> 2, (ay + 1) >> 2, area.seed + 11) - 1) * 1.6, t = roll(area, x, y, 0) / ((chance < 0.12 ? 0.12 : chance) * (m & 1 ? 1.3 : 1));
          q = t < 0.1 ? Math.floor(t * 200) : t < 2.5 ? 20 + Math.floor(t * 40) : 120, (kind = (roll(area, x, y, 1) < 0.15 ? 1 : 0) + (roll(area, x, y, 2) < 0.28 ? 2 : 0));
        }
        const flags = inside * 4 + kind, spot = full[k], beside = (x && full[k - 1]) | ((y && full[k - w]) << 2), close = solid[k] | (shrub[k] << 3) | (detail[k] << 6);
        ctx[0] = (q << 10) | (m << 3) | flags, (ctx[1] = ((q >> 2) << 14) | (solid[k] << 6) | (shrub[k] << 3) | flags | (g.level[k] << 9) | (spot << 10)), (ctx[2] = (close << 9) | (m << 3) | flags | (spot << 18)), (ctx[3] = land | (flags << 3) | (spot << 6) | (g.level[k] << 8) | (beside << 9)), (ctx[4] = ((q >> 1) << 16) | (kind << 13) | (inside << 12) | ((solid[k] >> 1) << 10) | (m << 2) | spot), (ctx[5] = (beside << 14) | (m << 3) | flags | (detail[k] << 10));
        const here = tiles.get(k)?.filter((e) => e.size === size);
        let n = 0;
        while (n ? ((ctx[0] = n), c.sym(here && here.length > n ? 1 : 0, 1, 1, AGAIN)) : c.sym(here?.length ? 1 : 0, 1, 6, field)) {
          const e = here?.[n] ?? { t: { kind: 0, x, y, flip: false, dx: 0, dy: 0 }, run: 0, size };
          onePlant(c, e.t, size, bits, g, names, area, 0);
          if (sorted) (ctx[0] = size), (ctx[1] = e.t.kind), (e.run = c.sym(e.run, 3, 2, RUN));
          found.push(e), g.put(x, y, size), (full[k] = 3 - size), n++;
          const on = done.get(k);
          if (on) on.push(e); else done.set(k, [e]);
          if (c.past || n > 5000) throw broken();
        }
      }
      if (y % 4 === 3) yield;
      if (c.past) throw broken();
    }
  }
  if (sorted) {
    const key = new Map(found.map((e) => [e, roll(sorted, e.t.x, e.t.y, 6)]));
    found.sort((a, b) => a.run - b.run || key.get(b)! - key.get(a)! || a.t.y - b.t.y || a.t.x - b.t.x);
    if (!given) one.plants = found.map((e) => e.t);
    return;
  }
  // Where big and small things share a tile, it says which was first.
  const out: Plant[] = [];
  for (const k of [...done.keys()].sort((a, b) => a - b)) {
    const on = done.get(k)!, order = tiles.get(k);
    for (let i = 0; on.length; i++) {
      let n = 0;
      if (on.some((e) => e.size !== on[0].size)) (ctx[0] = on.length), (n = c.sym(order ? order[i].size : 0, 2, 1, TURN)); else n = on[0].size;
      const at = on.findIndex((e) => e.size === n);
      if (at < 0) throw broken();
      out.push(on.splice(at, 1)[0].t);
    }
  }
  if (!given) one.plants = out;
}

// ---------- a level taken apart, and put together again ----------
type Json = any;
/** The packed rows and plants of a gigantic level (src/world/compact.ts, format 20), as they were when this format was made. */
const shortRows = (rows: readonly string[]) => rows.map((r, i) => (i && r === rows[i - 1] ? '' : r.replace(/(.)\1{5,}/g, (all, c: string) => `(${all.length}x${c})`)));
function longRows(rows: readonly string[]) { let last = ''; return rows.map((r) => (last = r ? r.replace(/\((\d{1,4})x(.)\)/g, (_, n: string, c: string) => c.repeat(+n)) : last)); }
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VALUE = new Map([...DIGITS].map((c, i) => [c, i]));
function rowsOf(plants: readonly Plant[], h: number): string[] {
  const rows = Array.from({ length: h }, () => ''), end = new Array<number>(h).fill(0);
  for (const t of plants) {
    let gap = t.x - end[t.y], out = '';
    for (; gap >= 63; gap -= 63) out += '_';
    const n = (t.kind * 2 + (t.flip ? 1 : 0)) * 256 + (t.dx + 8) * 16 + t.dy + 8;
    (rows[t.y] += out + DIGITS[gap] + DIGITS[n >> 12] + DIGITS[(n >> 6) & 63] + DIGITS[n & 63]), (end[t.y] = t.x);
  }
  return rows;
}
function plantsIn(rows: readonly string[]): Plant[] {
  return rows.flatMap((r, y) => {
    const out: Plant[] = [], d = (i: number) => VALUE.get(r[i])!;
    for (let i = 0, x = 0; i < r.length;) {
      if (r[i] === '_') { x += 63, i++; continue; }
      const n = d(i + 1) * 4096 + d(i + 2) * 64 + d(i + 3);
      (x += d(i)), (i += 4), out.push({ kind: n >> 9, x, y, flip: !!(n & 256), dx: ((n >> 4) & 15) - 8, dy: (n & 15) - 8 });
    }
    return out;
  });
}

const ROWS = ['heights', 'ground', 'path', 'floor', 'soil', 'keep', 'snow', 'tall'] as const, MOST_CHARS = 16, MOST_KINDS = 512, WORTH = 16;
/** What the words of a level leave out, for the map and the plants to fill in: [the level, its kinds of plants, their sizes, the groups]. */
type Bones = [Json, string[], string, [made: number, count: number, how: number, sx?: number, sy?: number][]];
interface Level { bones: Bones; planes: Map<string, Plane>; groups: Group[] }
const whole = (n: unknown, from: number, to: number): n is number => Number.isInteger(n) && (n as number) >= from && (n as number) < to;

/** Rows as a plane, and what is written in their place. */
function flat(rows: unknown): { p: Plane; say: Json[] } | undefined {
  if (!Array.isArray(rows) || !rows.length || !rows.every((r) => typeof r === 'string') || !rows[0]) return;
  const long = longRows(rows), again = shortRows(long), short = rows.every((r, i) => r === again[i]) ? 1 : 0, all = short ? long : (rows as string[]), w = all[0].length, h = all.length;
  if (!all.every((r) => r.length === w)) return;
  const chars = [...new Set(all.join(''))].sort().join('');
  if (chars.length > MOST_CHARS || !/^[ -~]*$/.test(chars)) return;
  const cells = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = chars.indexOf(all[y][x]);
  return { p: { w, h, bits: bitsFor(chars.length), cells }, say: [chars, w, h, short] };
}
const MOST_CELLS = 30_000_000; // in all, so a made-up level can't fill the memory
const blank = (say: Json): Plane => { const [chars, w, h] = say; if (typeof chars !== 'string' || !chars || chars.length > MOST_CHARS || !whole(w, 1, 5000) || !whole(h, 1, 5000)) throw broken(); return { w, h, bits: bitsFor(chars.length), cells: new Uint8Array(w * h) }; };
const written = ({ w, h, cells }: Plane, [chars, , , short]: Json[]) => { const rows = Array.from({ length: h }, (_, y) => { let r = ''; for (let x = 0; x < w; x++) r += chars[cells[y * w + x]]; return r; }); return short ? shortRows(rows) : rows; };

const areaOf = (l: Json, planes: Map<string, Plane>, made: number, sx = 0, sy = 0): Area | undefined => {
  const i = Array.isArray(l.groves) ? l.groves.findIndex((g: Json) => g?.id === made) : -1, g = l.groves?.[i], rows = planes.get(`groves${i}`);
  return rows && whole(g.seed, 0, 1e6) && whole(g.cluster, 0, 101) && whole(g.x, 0, 5000) && whole(g.y, 0, 5000) ? { seed: g.seed, cluster: g.cluster, x: g.x, y: g.y, rows, sx, sy } : undefined;
};
/** Finds out how far everything moved when the level was made bigger: the place where the dice agree with the plants again. */
function moved(a: Area | undefined, plants: readonly Plant[]): Area | undefined {
  const small = a ? plants.filter((t) => t.dx || t.dy) : [], fits = (t: Plant, sx: number, sy: number) => 2 * Math.floor(dice(t.x - sx, t.y - sy, a!.seed * 31 + 4) * 5) - 4 === t.dx && 2 * Math.floor(dice(t.x - sx, t.y - sy, a!.seed * 31 + 5) * 5) - 4 === t.dy;
  if (!a || small.length < 8 || small.filter((t) => fits(t, 0, 0)).length * 2 > small.length) return a;
  for (let go = 0; go < 3; go++) {
    const some = Array.from({ length: 6 }, (_, i) => small[Math.floor(((i * 3 + go) * small.length) / 18)]);
    for (let sy = 0; sy < 512; sy++) for (let sx = 0; sx < 512; sx++) if (some.every((t) => fits(t, sx, sy))) return { ...a, sx, sy };
  }
  return a;
}
/** Rows of an area say # where it is. As one of only # has nothing to tell, its tiles are 0 there. */
const inArea = (a: Area, say: Json[]) => { const on = String(say[0]).indexOf('#'); return { ...a, rows: { ...a.rows, cells: a.rows.cells.map((v) => (v === on ? 1 : 0)) } }; };

function apart(l: Json): Level {
  const out = { ...l }, planes = new Map<string, Plane>(), groups: Group[] = [], take = (name: string, rows: unknown) => { const f = flat(rows); if (f) planes.set(name, f.p); return f ? f.say : rows; };
  for (const k of ROWS) if (k in l) out[k] = take(k, l[k]);
  if (Array.isArray(l.groves)) out.groves = l.groves.map((g: Json, i: number) => (g && typeof g === 'object' && !Array.isArray(g) ? { ...g, rows: take(`groves${i}`, g.rows) } : g));
  const size = planes.get('heights');
  let kinds: string[] = [];
  if (size && l.plants && Array.isArray(l.plants.kinds) && l.plants.kinds.length <= MOST_KINDS && Array.isArray(l.plants.sets)) {
    kinds = l.plants.kinds;
    out.plants = l.plants.sets.map(({ made, rows }: Json) => { const plants = plantsIn(rows); const { sx, sy } = moved(areaOf(l, planes, made ?? -1), plants) ?? {}; groups.push({ made: made ?? -1, how: plants.length * 100 > size.w * size.h ? BY_ROW : LISTED, plants, count: plants.length, sx, sy }); return 0; }).length;
  } else if (size && Array.isArray(l.things)) {
    const number = new Map<string, number>(), rest: Json[] = [];
    /** A plant with nothing of its own, its keys as they are always written. */
    const plain = (t: Json): Plant | undefined => {
      if (!t || typeof t.kind !== 'string' || !whole(t.x, 0, size.w) || !whole(t.y, 0, size.h)) return;
      const keys = ['kind', 'x', 'y', ...(t.flip === true ? ['flip'] : []), ...(t.dx && whole(t.dx, -8, 8) ? ['dx'] : []), ...(t.dy && whole(t.dy, -8, 8) ? ['dy'] : []), ...(whole(t.made, 0, 1e9) ? ['made'] : [])];
      let i = 0;
      for (const k in t) if (k !== keys[i++]) return;
      if (i !== keys.length || (t.made === undefined && !/^(twilight|lib)-/.test(t.kind))) return;
      if (!number.has(t.kind)) { if (number.size === MOST_KINDS) return; number.set(t.kind, number.size); }
      return { kind: number.get(t.kind)!, x: t.x, y: t.y, flip: !!t.flip, dx: t.dx ?? 0, dy: t.dy ?? 0 };
    };
    const { things } = l, all = things.map(plain) as (Plant | undefined)[], areas = new Map<number, Area | undefined>();
    for (let i = 0; i < all.length;) {
      if (!all[i]) { rest.push(things[i++]); continue; }
      const made = things[i].made ?? -1;
      if (!areas.has(made)) areas.set(made, moved(areaOf(l, planes, made), all.filter((t, k): t is Plant => !!t && things[k].made === made)));
      const area = areas.get(made), ends = (how: number) => {
        const seen = new Set<number>();
        let j = i, run = 0, was = how === GROWN ? 2 : -1;
        for (; j < all.length && all[j] && (things[j].made ?? -1) === made; j++) {
          const { x, y } = all[j]!, k = y * size.w + x;
          if (how === GROWN) { const r = roll(area!, x, y, 6); if (seen.has(k) || (r >= was && ++run === 8)) break; seen.add(k), (was = r); } else { if (k < was) break; was = k; }
        }
        return j;
      };
      const row = ends(BY_ROW), grown = area ? ends(GROWN) : i, to = Math.max(row, grown), last = groups.at(-1), worth = to - i >= WORTH && (to - i) * 100 > (area ? area.rows.cells.length : size.cells.length);
      const plants = all.slice(i, to) as Plant[];
      if (!worth && last?.how === LISTED && last.made === made && rest.at(-1) === 0) last.plants.push(...plants), (last.count += plants.length);
      else rest.push(0), groups.push({ made, how: worth ? (grown >= row ? GROWN : BY_ROW) : LISTED, plants, count: plants.length, sx: area?.sx, sy: area?.sy });
      i = to;
    }
    out.things = rest, (kinds = [...number.keys()]);
  }
  return { bones: [out, kinds, sizesOf(kinds, groups, (g) => areaOf(l, planes, g.made, g.sx, g.sy)).join(''), groups.map((g) => (g.sx || g.sy ? [g.made, g.count, g.how, g.sx, g.sy] : [g.made, g.count, g.how]))], planes, groups };
}
/** Which kinds are trees and the like, which are shrubs, and which small things: told by how the brush rolled them. */
function sizesOf(kinds: string[], groups: Group[], areaFor: (g: Group) => Area | undefined): number[] {
  const all = kinds.map(() => ({ n: 0, solid: 0, off: 0 }));
  for (const g of groups) { const a = areaFor(g); if (a) for (const t of g.plants) { const k = all[t.kind]; k.n++; if (roll(a, t.x, t.y, 1) < 0.15) k.solid++; if (t.dx || t.dy) k.off++; } }
  return all.map(({ n, solid, off }) => (!n || off * 2 > n ? 2 : solid * 2 > n ? 0 : 1));
}

function together({ bones: [out, kinds, , list], planes, groups }: Level): Json {
  const l = { ...out };
  for (const k of ROWS) if (planes.has(k)) l[k] = written(planes.get(k)!, out[k]);
  if (Array.isArray(out.groves)) l.groves = out.groves.map((g: Json, i: number) => (planes.has(`groves${i}`) ? { ...g, rows: written(planes.get(`groves${i}`)!, g.rows) } : g));
  if (typeof out.plants === 'number') l.plants = { kinds, sets: groups.map((g) => ({ ...(g.made >= 0 ? { made: g.made } : {}), rows: rowsOf(g.plants, planes.get('heights')!.h) })) };
  else if (list.length) { let n = 0; l.things = out.things.flatMap((t: Json) => (t === 0 ? groups[n++].plants.map(({ kind, x, y, flip, dx, dy }, _i, _a, made = groups[n - 1].made) => ({ kind: kinds[kind], x, y, ...(flip ? { flip } : {}), ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(made >= 0 ? { made } : {}) })) : [t])); }
  return l;
}

/** Everything but the words, in the one order for writing and reading. When reading, `level` is filled in. */
function* rest(c: Coder, { bones: [out, kinds, sizes, list], planes, groups }: Level): Slices<void> {
  let room = MOST_CELLS;
  const get = (name: string, say: Json) => {
    if (c.reading && Array.isArray(say) && say.length === 4 && typeof say[1] === 'number') planes.set(name, blank(say));
    const p = planes.get(name);
    if (p && (room -= p.cells.length) < 0) throw broken();
    return p;
  };
  const high = get('heights', out.heights), land = get('ground', out.ground);
  if (high) yield* plane(c, high, 2);
  if (land) yield* plane(c, land, 3, high);
  for (const [i, k] of ROWS.entries()) if (i > 1) { const p = get(k, out[k]); if (p) yield* plane(c, p, 2 + i, high, land, k === 'soil'); }
  const soil = planes.get('soil'), taken: Plane | undefined = high && { ...high, cells: new Uint8Array(high.cells.length) };
  if (Array.isArray(out.groves)) for (const [i, g] of out.groves.entries()) {
    const p = get(`groves${i}`, g?.rows);
    if (!p) continue;
    const x = whole(g.x, 0, 5000) ? g.x : 0, y = whole(g.y, 0, 5000) ? g.y : 0, on = String(g.rows[0]).indexOf('#');
    yield* plane(c, p, 12, high, land, false, soil, taken, x, y);
    if (taken) for (let j = 0; j < p.h; j++) for (let k = 0; k < p.w; k++) if (p.cells[j * p.w + k] === on && x + k < taken.w && y + j < taken.h) taken.cells[(y + j) * taken.w + x + k] = Math.min(3, i + 1);
  }
  if (!list.length || !high) return;
  const ground = new Ground(high.w, high.h, soil, high, land), all = [...sizes].map(Number);
  for (const [i, [made, count, how, sx, sy]] of list.entries()) {
    const a = areaOf(out, planes, made, sx, sy), n = Array.isArray(out.groves) ? out.groves.findIndex((g: Json) => g?.id === made) : -1;
    if (c.reading) { if (!whole(count, 0, 1e7) || !whole(how, 0, 3)) throw broken(); groups[i] = { made, how, count, plants: [] }; }
    yield* group(c, groups[i], ground, kinds, all, a && inArea(a, out.groves[n].rows));
  }
}

// ---------- in and out ----------
const sumOf = (b: Uint8Array) => { let c = ~0; for (let i = 0; i < b.length; i++) c = SUMS[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const SUMS = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** How much the coder remembers: more for a longer text. */
const roomFor = (length: number) => (length < 60_000 ? 18 : length < 300_000 ? 19 : 20);
const WORDS = 0, LEVEL = 1;

function* write(text: Uint8Array, level: Level | undefined): Slices<Uint8Array<ArrayBuffer>> {
  const c = new Coder(undefined, roomFor(text.length)), words = level ? new TextEncoder().encode(JSON.stringify(level.bones)) : text;
  yield* warm(c);
  if (level) c.number(words.length, 90);
  yield* spell(c, words, words.length);
  if (level) yield* rest(c, level);
  const body = c.end(), out = new Uint8Array(HEAD + body.length), v = new DataView(out.buffer);
  out.set(MARK), (out[3] = FORMAT), (out[4] = level ? LEVEL : WORDS), v.setUint32(5, text.length), v.setUint32(9, sumOf(text)), out.set(body, HEAD);
  return out;
}
/** Lets it read the usual words first, writing nothing down. */
function* warm(c: Coder): Slices<void> { const b = new TextEncoder().encode(USUAL); c.quiet = true; yield* spell(c, b, b.length, true); c.quiet = false; }

/** Whether this can be a packed level, and how long its text is. */
export function packedLength(b: Uint8Array): number | undefined {
  if (b.length < HEAD || MARK.some((m, i) => b[i] !== m) || b[3] !== FORMAT || b[4] > LEVEL) return;
  const n = new DataView(b.buffer, b.byteOffset).getUint32(5);
  return n <= LONGEST ? n : undefined;
}

export function* unpackSteps(b: Uint8Array): Slices<string> {
  const length = packedLength(b);
  if (length === undefined) throw new Error('This is not a packed level, or it comes from a newer editor.');
  const c = new Coder(b.subarray(HEAD), roomFor(length));
  let bytes: Uint8Array;
  yield* warm(c);
  if (b[4] === WORDS) bytes = yield* spell(c, undefined, length);
  else {
    const n = c.number(0, 90);
    if (n > length + 10_000) throw broken();
    let bones: Bones;
    try { bones = JSON.parse(new TextDecoder().decode(yield* spell(c, undefined, n))); } catch { throw broken(); }
    const level: Level = { bones, planes: new Map(), groups: [] };
    yield* rest(c, level);
    bytes = new TextEncoder().encode(JSON.stringify(together(level)));
  }
  if (bytes.length !== length || sumOf(bytes) !== new DataView(b.buffer, b.byteOffset).getUint32(9)) throw broken();
  return new TextDecoder().decode(bytes);
}

/** Packs a text, and unpacks it again to be sure. A level it can't take apart is packed as the plain text it is. */
export function* packSteps(text: string): Slices<Uint8Array<ArrayBuffer>> {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > LONGEST) throw new Error('This level is too long to pack.');
  for (const how of [LEVEL, WORDS]) {
    try {
      const out = yield* write(bytes, how === LEVEL ? apart(JSON.parse(text)) : undefined);
      if ((yield* unpackSteps(out)) === text) return out;
    } catch (e) { if (how === WORDS) throw e; }
  }
  throw new Error('This level could not be packed.');
}
/** For JSON, which has no place for bytes. */
export const letters = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
export const bytesOf = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const finish = <T>(work: Slices<T>): T => { for (;;) { const r = work.next(); if (r.done) return r.value; } };
export const pack = (text: string) => finish(packSteps(text));
export const unpack = (b: Uint8Array) => finish(unpackSteps(b));
