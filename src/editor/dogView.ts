// What a dog sees, drawn on the level: its view as a slice of a circle, filled only where it really sees, and the handles that
// turn and shape it. All in px of the level. The line of sight is the game's own (IsoNavigation.view).

import { DOG_FEET, IsoNavigation } from '../ai/isoNavigation';
import { angleTo } from '../ai/senses';
import { cellFeet } from '../ai/path';
import type { Vec } from '../movement';
import { trunksIn } from '../world/checks';
import { TILE } from '../world/constants';
import { CONE, degrees, SEES, type DogPlan } from '../world/enemies';
import { project, surfaceZ, unproject } from '../world/iso';
import type { Level, Thing } from '../world/levelFile';
import { ground, sight } from './enemyTool';

const RAD = Math.PI / 180, SLICE = 3, STEP = 4; // degrees between two lines of sight, and px between two heights along one
const eyeOf = (t: Pick<Thing, 'x' | 'y'>) => cellFeet(t, DOG_FEET.h);
const cone = (t: Thing) => t.dog?.cone ?? 360, look = (t: Thing) => t.dog?.look ?? 0;

/** The tiles a dog could see, from the first to the last, both along. */
export const viewTiles = (t: Thing) => { const r = sight(t) + 1; return { x0: t.x - r, y0: t.y - r, x1: t.x + r, y1: t.y + r }; };
/** The level round one dog and no more, so a gigantic level takes no longer than a small one. `things`: those on these tiles. */
function round(l: Level, t: Thing, things: readonly Thing[]) {
  const r = viewTiles(t), x0 = Math.max(0, r.x0), y0 = Math.max(0, r.y0), w = Math.min(l.grid.w - 1, r.x1) - x0 + 1, h = Math.min(l.grid.h - 1, r.y1) - y0 + 1;
  const tiles = Array.from({ length: w * h }, (_, i) => l.grid.tiles[(y0 + Math.floor(i / w)) * l.grid.w + x0 + (i % w)]);
  const part: Level = { ...l, grid: { w, h, tiles }, things: things.filter((o) => o !== t && o.x >= x0 && o.y >= y0 && o.x < x0 + w && o.y < y0 + h).map((o) => ({ ...o, x: o.x - x0, y: o.y - y0 })) };
  return { nav: new IsoNavigation(ground(part, true), trunksIn(part)), x0: x0 * TILE, y0: y0 * TILE };
}

/** Four corners each: the pieces of ground it sees. */
export function seenGround(l: Level, t: Thing, things: readonly Thing[]): Vec[][] {
  const { nav, x0, y0 } = round(l, t, things), eye = eyeOf(t), from = { x: eye.x - x0, y: eye.y - y0 }, reach = sight(t) * TILE, n = Math.ceil(cone(t) / SLICE), wide = (cone(t) / n) * RAD, first = (look(t) - cone(t) / 2) * RAD, out: Vec[][] = [];
  for (let i = 0; i < n; i++) {
    const a = first + i * wide, mid = a + wide / 2, z = (d: number) => surfaceZ(nav.grid, from.x + Math.cos(mid) * d, from.y + Math.sin(mid) * d);
    const at = (angle: number, d: number, high: number) => project(eye.x + Math.cos(angle) * d, eye.y + Math.sin(angle) * d, high);
    const piece = (d0: number, d1: number, z0: number, z1: number) => { if (d1 > d0) out.push([at(a, d0, z0), at(a, d1, z1), at(a + wide, d1, z1), at(a + wide, d0, z0)]); };
    for (const [d0, d1] of nav.view(from, mid, reach)) {
      let start = d0, low = z(d0 + 1);
      for (let d = d0 + STEP; d < d1; d += STEP) { const high = z(d); if (high !== low) piece(start, d, low, low), (start = d), (low = high); } // each height is a piece of its own
      piece(start, d1, low, low);
    }
  }
  return out;
}

/** Keeps what the last few dogs see, for as long as nothing changes. */
export class DogViews {
  private readonly kept = new Map<string, Path2D>();
  private of?: unknown;
  /** `version`: another one when the level changes. */
  get(l: Level, version: unknown, t: Thing, things: () => readonly Thing[]): Path2D {
    if (this.of !== version || this.kept.size > 16) this.kept.clear(), (this.of = version);
    const key = [t.x, t.y, sight(t), cone(t), look(t)].join();
    let path = this.kept.get(key);
    if (path) return path;
    path = new Path2D();
    for (const [first, ...rest] of seenGround(l, t, things())) { path.moveTo(first.x, first.y); for (const p of rest) path.lineTo(p.x, p.y); path.closePath(); }
    return this.kept.set(key, path), path;
  }
}

const height = (l: Level, t: Thing) => { const e = eyeOf(t); return surfaceZ(l.grid, e.x, e.y); };
const spotAt = (l: Level, t: Thing, angle: number, reach: number): Vec => { const e = eyeOf(t); return project(e.x + Math.cos(angle * RAD) * reach, e.y + Math.sin(angle * RAD) * reach, height(l, t)); };
/** The edge of its view, as if nothing was in the way. */
export function viewEdge(l: Level, t: Thing, reach = sight(t) * TILE, wide = cone(t)): Vec[] {
  const n = Math.ceil(wide / 6), arc = Array.from({ length: n + 1 }, (_, i) => spotAt(l, t, look(t) - wide / 2 + (i * wide) / n, reach));
  return wide >= 360 ? arc : [spotAt(l, t, 0, 0), ...arc];
}

export type Grip = 'turn' | 'left' | 'right';
/** Where the handles are: one that turns it, and the two corners of its view. */
export const gripsOf = (l: Level, t: Thing): [Grip, Vec][] => {
  const far = sight(t) * TILE;
  return [['turn', spotAt(l, t, look(t), Math.min(3 * TILE, far * 0.6))], ['left', spotAt(l, t, look(t) - cone(t) / 2, far)], ['right', spotAt(l, t, look(t) + cone(t) / 2, far)]];
};
/** What pulling a handle to here makes of it. `step`: degrees it turns at a time. */
export function pulled(l: Level, t: Thing, grip: Grip, to: Vec, step: number): DogPlan {
  const e = eyeOf(t), at = unproject(to.x, to.y, height(l, t)), angle = angleTo(e, at) / RAD;
  if (grip === 'turn') return { ...t.dog, cone: cone(t), look: degrees(Math.round(angle / step) * step) };
  const off = degrees(angle - look(t)), wide = 2 * Math.min(off, 360 - off), far = Math.round(Math.hypot(at.x - e.x, at.y - e.y) / TILE);
  return { ...t.dog, cone: Math.max(CONE[0], Math.min(CONE[1], Math.round(wide / (2 * step)) * 2 * step)), sees: Math.max(SEES[0], Math.min(SEES[1], far)) };
}
