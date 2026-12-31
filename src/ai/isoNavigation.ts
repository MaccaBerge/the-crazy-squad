import type { Vec } from '../movement';
import { hit } from '../world/blocks';
import { TILE } from '../world/constants';
import { fitsFeet, reachable, surfaceZ, tileAt, trunksNear, type IsoGrid, type Trunk } from '../world/iso';
import { Flood, Sheet } from './flood';
import { cellFeet, type Cell } from './path';

export const DOG_FEET = { w: 12, h: 6 };
const ALONE = 4000; // tiles one dog looks over by itself
const A_STEP = 1000; // tiles all dogs together look over in one physics step
const KEPT = 1; // s a shared search is used, and longer if it is big
const LOOK = 2; // px between two spots of a line of sight
const HUNTS = 3; // shared searches at once
const point = { w: 0.1, h: 0.1 };
const cell = (p: Vec) => ({ x: Math.floor(p.x / TILE), y: Math.floor((p.y - DOG_FEET.h / 2) / TILE) });
const middle = (c: Cell) => cellFeet(c, DOG_FEET.h);

/** Static terrain shared by the pack. A legal shortcut must fit every foot
 * along the way. A bite only needs a continuous ground line between feet. */
export class IsoNavigation {
  constructor(readonly grid: IsoGrid, readonly trunks: readonly Trunk[]) {}

  fits(p: Vec) {
    return fitsFeet(this.grid, p, DOG_FEET, this.trunks);
  }

  clear(a: Vec, b: Vec, body = DOG_FEET) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n };
      if (!fitsFeet(this.grid, p, body, this.trunks, prev)) return false;
      prev = p;
    }
    return true;
  }

  melee(a: Vec, b: Vec) {
    return this.clear(a, b, point);
  }

  /** Eye-to-eye ray in world space. Water is transparent. A high bank can
   * hide a target set back from the lip, even on the next tile. */
  sees(a: Vec, b: Vec) {
    const start = surfaceZ(this.grid, a.x, a.y) + 12, end = surfaceZ(this.grid, b.x, b.y) + 12;
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    const at = (x: number, y: number) => Math.floor(y / TILE) * this.grid.w + Math.floor(x / TILE), from = at(a.x, a.y), to = at(b.x, b.y);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = start + (end - start) * t;
      if (this.grid.tiles[Math.floor(y / TILE) * this.grid.w + Math.floor(x / TILE)]?.gate || surfaceZ(this.grid, x, y) >= z) return false;
      const k = at(x, y);
      if (this.grid.tiles[k]?.veil && k !== from && k !== to) return false; // a hidden path hides who is behind it, not who is in it
      if (trunksNear(this.trunks, { x, y }).some(r => z >= r.z && z < r.z + (r.height ?? 32) && hit(r, x, y))) return false;
    }
    return true;
  }

  /** All that is seen from `a` in one direction, as stretches from px to px: `sees` for every spot on the way, in one go. */
  view(a: Vec, angle: number, reach: number): [from: number, to: number][] {
    const eye = surfaceZ(this.grid, a.x, a.y) + 12, out: [number, number][] = [], dx = Math.cos(angle), dy = Math.sin(angle);
    const tile = (d: number) => tileAt(this.grid, Math.floor((a.x + dx * d) / TILE), Math.floor((a.y + dy * d) / TILE)), home = tile(0);
    let rise = -Infinity, open = false, veil: ReturnType<typeof tile>; // how steeply it has to look up to see past what it met
    for (let d = LOOK; d <= reach; d += LOOK) {
      const x = a.x + dx * d, y = a.y + dy * d, t = tile(d), z = surfaceZ(this.grid, x, y);
      if (!t || t.gate || (veil && t !== veil)) break;
      const seen = (z + 12 - eye) / d > rise;
      if (seen && open) out[out.length - 1][1] = d;
      else if (seen) out.push([d - LOOK, d]);
      open = seen;
      if (t.veil && t !== home) veil = t;
      rise = Math.max(rise, (z - eye) / d);
      for (const r of trunksNear(this.trunks, { x, y })) if (hit(r, x, y)) rise = Math.max(rise, (r.z + (r.height ?? 32) - eye) / d);
    }
    return out;
  }

  /** The search that spreads out from a place. */
  flood(b: Vec, toward?: Cell) {
    const blocked = (x: number, y: number) => !this.fits(middle({ x, y }));
    const goal = cell(b);
    // The player can stand at the edge of a trunk tile. Approach from a
    // neighbouring cell with a legal bite line instead of entering the trunk.
    const goals = [goal];
    if (blocked(goal.x, goal.y)) {
      goals.pop();
      for (let y = goal.y - 1; y <= goal.y + 1; y++) for (let x = goal.x - 1; x <= goal.x + 1; x++) {
        const p = middle({ x, y });
        if (!blocked(x, y) && Math.hypot(p.x - b.x, p.y - b.y) <= 22 && this.melee(p, b)) goals.push({ x, y });
      }
    }
    return new Flood(this.grid, blocked, goals, toward, this.sheets.pop());
  }

  /** The way for one dog alone, or none if there is no way or it would take too long to find. */
  route(a: Vec, b: Vec, most = ALONE) {
    const from = cell(a), f = this.flood(b, from), there = f.reach(from, most);
    this.left -= f.spent;
    const path = there ? f.path(from).map(middle) : [];
    this.done(f);
    return path;
  }
  private sheets: Sheet[] = [];
  private done(f: Flood) { f.sheet.clean(), this.sheets.push(f.sheet); }

  /** The way a search found from here. */
  wayFrom(f: Flood, a: Vec) { return f.path(cell(a)).map(middle); }
  reached(f: Flood, a: Vec, most?: number) { return f.reach(cell(a), most); }

  private left = Infinity; // for those who never call `tick`
  private clock = 0;
  private hunts: { flood: Flood; goal: Cell; born: number; asked: number }[] = [];

  /** Once every physics step: the pack may look over some more tiles. */
  tick(dt: number) {
    (this.left = A_STEP), (this.clock += dt);
    // The land can change under a search, as when a gate opens. A big one took longer to make, so it is kept longer.
    if (this.hunts.length) this.hunts = this.hunts.filter((h) => this.clock - h.born < KEPT + (4 * h.flood.spent) / (A_STEP * 60) || this.done(h.flood));
  }
  /** Whether there is time in this step for a search of one dog's own. */
  get hasTime() { return this.left > 0; }

  /** The way to the one the whole pack is after, from a search they share. None: there is no way. Undefined: ask again in the next step. */
  hunt(a: Vec, b: Vec): Vec[] | undefined {
    const goal = cell(b), from = cell(a);
    for (const h of this.hunts) {
      const moved = Math.max(Math.abs(h.goal.x - goal.x), Math.abs(h.goal.y - goal.y));
      // From far away it makes no difference that the squad has moved a little since.
      if (moved > Math.min(h.flood.length(from), h.flood.radius) / 8) continue;
      h.asked = this.clock;
      return this.go(h.flood, from);
    }
    if (!this.hasTime) return;
    if (this.hunts.length >= HUNTS) this.hunts.splice(this.hunts.reduce((old, h, i) => (h.asked < this.hunts[old].asked ? i : old), 0), 1).forEach((h) => this.done(h.flood));
    const flood = this.flood(b);
    this.hunts.unshift({ flood, goal, born: this.clock, asked: this.clock });
    return this.go(flood, from);
  }
  private go(f: Flood, from: Cell) {
    const was = f.spent, there = f.reach(from, Math.max(0, this.left));
    this.left -= f.spent - was;
    return there === undefined ? undefined : there ? f.path(from).map(middle) : [];
  }
}

/** Each dog keeps its own route. Failed searches are throttled too, more and more. */
export class IsoPursuit {
  path: Vec[] = [];
  private retry = 0;
  private failed = 0;
  constructor(readonly nav: IsoNavigation) {}

  reset() {
    this.path = [];
    this.retry = this.failed = 0;
  }

  /** `prey`: who the whole pack is after, when `target` is a spot beside them. */
  steer(from: Vec, target: Vec, dt: number, prey?: Vec) {
    if (this.nav.clear(from, target)) {
      if (this.retry || this.path.length) this.reset();
      return target;
    }
    this.retry -= dt;
    if (this.retry <= 0) {
      const path = prey ? this.nav.hunt(from, prey) : this.nav.hasTime ? this.nav.route(from, target) : undefined;
      if (path) {
        this.path = path;
        this.failed = path.length || prey ? 0 : Math.min(3, this.failed + 1);
        this.retry = 0.3 * 2 ** Math.max(0, this.failed - 1);
      }
    }
    while (this.path.length > 1 && this.nav.clear(from, this.path[1])) this.path.shift();
    const next = this.path[0];
    return next && this.nav.clear(from, next) ? next : from;
  }
}
