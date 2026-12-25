// A ring at the foot of everything that is chosen, for when that is a great deal. A few hundred are drawn as they are; more than
// that, as when everything in a big level is chosen, in squares that are kept (kept.ts).

import { project, STEP, surfaceZ, type IsoGrid } from '../world/iso';
import { MAX_HEIGHT, type Thing } from '../world/levelFile';
import type { Rect } from '../world/near';
import { footOf } from '../world/way';
import { mix, type Corner, type Overlay } from './kept';

const WIDE = 7; // px of the level from the middle of a ring to its side
/** One path with a ring for each of them that is in this part, or none. */
export function footRings(g: IsoGrid, all: Iterable<Thing>, part: Rect, left: number, top: number, scale: number): Path2D | undefined {
  let to: Path2D | undefined;
  for (const t of all) {
    const f = footOf(t), p = project(f.x, f.y, surfaceZ(g, f.x, f.y));
    if (p.x < part.left - WIDE || p.x > part.right + WIDE || p.y < part.top - WIDE || p.y > part.bottom + WIDE) continue;
    const x = p.x * scale - left, y = p.y * scale - top;
    (to ??= new Path2D()).moveTo(x + WIDE * scale, y), to.ellipse(x, y, WIDE * scale, (WIDE / 2) * scale, 0, 0, 7);
  }
  return to;
}
export function strokeRings(ctx: CanvasRenderingContext2D, all: Path2D, colour: string, dpr: number) {
  for (const [line, width] of [['#241520', 4], [colour, 2]] as const) (ctx.strokeStyle = line), (ctx.lineWidth = width * dpr), ctx.stroke(all);
}

export class Chosen implements Overlay {
  readonly name = 'chosen';
  /** `near`: the things of the level that may be in a part of it. */
  constructor(private readonly g: IsoGrid, private readonly all: ReadonlySet<Thing>, private readonly near: (part: Rect) => readonly Thing[], private readonly colour: string) {}
  more(scale: number) { return 2 + WIDE * scale; }
  private in(part: Rect) { return this.near({ ...part, bottom: part.bottom + MAX_HEIGHT * STEP }).filter((t) => this.all.has(t)); }
  mark(part: Rect) { return this.in(part).reduce((n, t) => mix(mix(mix(n, t.x * 65536 + t.y), ((t.dx ?? 0) + 64) * 256 + (t.dy ?? 0)), this.g.tiles[t.y * this.g.w + t.x]?.h ?? 0), 0); }
  paint(ctx: CanvasRenderingContext2D, part: Rect, { left, top, scale, dpr }: Corner) { const all = footRings(this.g, this.in(part), part, left, top, scale); if (all) strokeRings(ctx, all, this.colour, dpr); }
}
