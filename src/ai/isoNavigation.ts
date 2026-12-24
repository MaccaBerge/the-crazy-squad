import type { Vec } from '../movement';
import { hit } from '../world/blocks';
import { TILE } from '../world/constants';
import { fitsFeet, reachable, surfaceZ, trunksNear, type IsoGrid, type Trunk } from '../world/iso';
import { cellFeet, findPath, type Cell } from './path';

export const DOG_FEET = { w: 12, h: 6 };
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

  route(a: Vec, b: Vec) {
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
    for (const to of goals) {
      const path = findPath(blocked, cell(a), to, 4000, (u, v) => reachable(this.grid, u.x, u.y, v.x, v.y));
      if (path) return path.map(middle);
    }
    return [];
  }
}

/** Each dog keeps its own route. Failed searches are throttled too. */
export class IsoPursuit {
  path: Vec[] = [];
  private retry = 0;
  constructor(readonly nav: IsoNavigation) {}

  reset() {
    this.path = [];
    this.retry = 0;
  }

  steer(from: Vec, target: Vec, dt: number) {
    if (this.nav.clear(from, target)) {
      if (this.retry || this.path.length) this.reset();
      return target;
    }
    this.retry -= dt;
    if (this.retry <= 0) {
      this.path = this.nav.route(from, target);
      this.retry = 0.3;
    }
    while (this.path.length > 1 && this.nav.clear(from, this.path[1])) this.path.shift();
    const next = this.path[0];
    return next && this.nav.clear(from, next) ? next : from;
  }
}
