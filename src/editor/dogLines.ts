// The ways the dogs would run, as the editor draws them. Dogs that meet run on together, so where ways meet one line is
// drawn and not one a dog. The lines lie in short pieces, found by where they are: only what is on screen costs anything.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, surfaceZ, type IsoGrid } from '../world/iso';
import { Near, type Rect } from '../world/near';
import type { DogRoute } from '../world/checks';

const PIECE = 32; // points in one piece
export type DogLines = Near<Vec[]>;

/** Every way up to where it meets one that is there already. */
export function ownParts(routes: readonly DogRoute[], w: number): Vec[][] {
  const taken = new Set<number>(), out: Vec[][] = [];
  for (const { path } of routes) {
    if (path.length < 2) continue;
    // Straight to the squad: nothing to share.
    if (path.length === 2) { out.push(path); continue; }
    const own: Vec[] = [path[0]];
    for (const p of path.slice(1)) {
      const k = Math.floor(p.y / TILE) * w + Math.floor(p.x / TILE);
      own.push(p);
      if (taken.has(k)) break;
      taken.add(k);
    }
    out.push(own);
  }
  return out;
}

export function dogLines(routes: readonly DogRoute[], g: IsoGrid): DogLines {
  const out: DogLines = new Near();
  for (const part of ownParts(routes, g.w)) {
    // A long straight line follows the land under it too.
    const on = part.length > 2 ? part : (([a, b]) => { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / TILE)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })); })(part);
    const spots = on.map((p) => project(p.x, p.y, surfaceZ(g, p.x, p.y)));
    for (let i = 0; i < spots.length - 1; i += PIECE) {
      const piece = spots.slice(i, i + PIECE + 1), x = piece.map((p) => p.x), y = piece.map((p) => p.y);
      out.add(piece, { left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y) });
    }
  }
  return out;
}

/** One path round all that shows in this part of the picture. From far out, points that fall on the same spot are left out. */
export function dogPath(all: DogLines, part: Rect, origin: Vec, s: number): Path2D {
  const out = new Path2D(), least = 3 / s;
  for (const piece of all.in(part)) {
    let last = piece[0];
    out.moveTo(origin.x + last.x * s, origin.y + last.y * s);
    piece.forEach((p, i) => { if (i && (i === piece.length - 1 || Math.abs(p.x - last.x) + Math.abs(p.y - last.y) >= least)) out.lineTo(origin.x + p.x * s, origin.y + p.y * s), (last = p); });
  }
  return out;
}
