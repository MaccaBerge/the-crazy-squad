// The search behind every dog's way in an isometric level: it spreads out from where they want to be, tile by tile, so one
// search does for a whole pack, and it can stop and go on later. No Phaser.

import { reachable, type IsoGrid } from '../world/iso';
import type { Cell } from './path';

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** What a step costs, straight and across. Whole numbers, close to 1 and √2, so that what is next needs no sorting. */
const STRAIGHT = 5, ACROSS = 7;
const RINGS = 16; // more than one step can add, also with `toward`
const cost = (n: number) => (n < 4 ? STRAIGHT : ACROSS);

/** What a search writes down for every tile. Used again and again, or a chase in a gigantic level would throw away megabytes a second. */
export class Sheet {
  readonly far: Int32Array; // how far each tile is from the goal, or -1
  readonly done: Uint8Array;
  readonly free: Uint8Array; // 0 not looked at yet, 1 free, 2 not
  readonly used: number[] = [];
  constructor(n: number) { (this.far = new Int32Array(n).fill(-1)), (this.done = new Uint8Array(n)), (this.free = new Uint8Array(n)); }
  clean() { for (const k of this.used) (this.far[k] = -1), (this.done[k] = this.free[k] = 0); this.used.length = 0; }
}

export class Flood {
  private readonly far: Int32Array;
  private readonly done: Uint8Array;
  private readonly free: Uint8Array;
  private rings: number[][] = Array.from({ length: RINGS }, () => []);
  private waiting = 0;
  private ring = 0;
  /** Tiles gone through so far. */
  spent = 0;

  /** `goals`: free tiles where a way may end. `toward`: look mainly in this direction, for one dog alone. */
  constructor(private readonly grid: IsoGrid, private readonly blocked: (x: number, y: number) => boolean, readonly goals: readonly Cell[], private readonly toward?: Cell, readonly sheet = new Sheet(grid.w * grid.h)) {
    ({ far: this.far, done: this.done, free: this.free } = sheet);
    const first = goals.filter((c) => this.on(c.x, c.y) && this.isFree(c.x, c.y));
    if (first.length) this.ring = Math.min(...first.map((c) => this.guess(c.x, c.y)));
    for (const c of first) this.add(c.y * grid.w + c.x, 0, c.x, c.y);
  }

  /** How far it has looked, in tiles. */
  get radius() { return this.ring / STRAIGHT; }

  /** Spreads out until it gets to this tile, over `most` more tiles. False when there is no way, undefined when it has to go on later. */
  reach(c: Cell, most = Infinity): boolean | undefined {
    if (!this.on(c.x, c.y)) return false;
    for (const until = this.spent + most; ;) {
      if (this.from(c)) return true;
      if (!this.waiting) return false;
      if (this.spent >= until) return undefined;
      this.spread();
    }
  }

  /** Steps to the goal from a tile it has reached: that tile, and all the way to the goal. */
  path(c: Cell): Cell[] {
    const start = this.from(c), out: Cell[] = [];
    if (!start) return out;
    if (start.x !== c.x || start.y !== c.y) out.push({ x: c.x, y: c.y });
    let { x, y } = start, last = -1;
    for (;;) {
      out.push({ x, y });
      const here = this.far[y * this.grid.w + x];
      if (!here) return out;
      // Straight on where that is as short, so nobody zigzags over open ground.
      const good = (n: number) => { const X = x + STEPS[n][0], Y = y + STEPS[n][1]; return this.on(X, Y) && this.far[Y * this.grid.w + X] === here - cost(n) && this.step(x, y, X, Y); };
      if (last < 0 || !good(last)) last = STEPS.findIndex((_, n) => good(n));
      (x += STEPS[last][0]), (y += STEPS[last][1]);
    }
  }
  /** How long that way is, in tiles. */
  length(c: Cell) { const s = this.from(c); return s ? this.far[s.y * this.grid.w + s.x] / STRAIGHT : Infinity; }

  /** Where a way from this tile begins: right there, or beside it for someone who stands at the edge of a trunk's tile. */
  private from(c: Cell): Cell | undefined {
    const { w } = this.grid, k = c.y * w + c.x;
    if (this.done[k]) return c;
    if (this.isFree(c.x, c.y)) return;
    let best: Cell | undefined;
    for (const [dx, dy] of STEPS) {
      const x = c.x + dx, y = c.y + dy;
      if (this.on(x, y) && this.done[y * w + x] && (!best || this.far[y * w + x] < this.far[best.y * w + best.x]) && this.step(c.x, c.y, x, y)) best = { x, y };
    }
    return best;
  }
  private on(x: number, y: number) { return x >= 0 && y >= 0 && x < this.grid.w && y < this.grid.h; }
  private isFree(x: number, y: number) {
    const k = y * this.grid.w + x;
    if (!this.free[k]) (this.free[k] = this.blocked(x, y) ? 2 : 1), this.sheet.used.push(k);
    return this.free[k] === 1;
  }
  /** From one tile to the next, never round a corner that is closed. */
  private step(x: number, y: number, X: number, Y: number) { return reachable(this.grid, x, y, X, Y) && (x === X || y === Y || (this.isFree(X, y) && this.isFree(x, Y))); }
  private guess(x: number, y: number) {
    if (!this.toward) return 0;
    const dx = Math.abs(x - this.toward.x), dy = Math.abs(y - this.toward.y);
    return STRAIGHT * Math.max(dx, dy) + (ACROSS - STRAIGHT) * Math.min(dx, dy);
  }
  private add(k: number, far: number, x: number, y: number) { (this.far[k] = far), this.rings[(far + this.guess(x, y)) % RINGS].push(k), this.waiting++; }

  /** One tile more, the nearest one that is left. */
  private spread() {
    const { w } = this.grid;
    while (!this.rings[this.ring % RINGS].length) this.ring++;
    const k = this.rings[this.ring % RINGS].pop()!;
    this.waiting--;
    if (this.done[k]) return; // a shorter way there came first
    (this.done[k] = 1), this.spent++;
    const x = k % w, y = (k - x) / w;
    for (let n = 0; n < 8; n++) {
      const X = x + STEPS[n][0], Y = y + STEPS[n][1];
      if (!this.on(X, Y)) continue;
      const to = Y * w + X, far = this.far[k] + cost(n), had = this.far[to];
      if (this.done[to] || (had >= 0 && had <= far) || !this.isFree(X, Y) || !this.step(x, y, X, Y)) continue;
      this.add(to, far, X, Y);
    }
  }
}
