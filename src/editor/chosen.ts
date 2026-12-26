// A ring at the foot of everything that is chosen, for when that is a great deal. A few hundred are drawn as they are; more than
// that, as when everything in a big level is chosen, in squares that are kept (kept.ts).

import { project, STEP, surfaceZ, type IsoGrid } from '../world/iso';
import { MAX_HEIGHT, type Thing } from '../world/levelFile';
import type { Rect } from '../world/near';
import { footOf } from '../world/way';
import { mix, type Corner, type Overlay } from './kept';

const WIDE = 7; // px of the level from the middle of a ring to its side
/** How far a ring reaches from its middle, in device px. */
export const ringRoom = (scale: number, dpr: number) => Math.ceil(WIDE * scale + 4 * dpr);
const stamps = new Map<string, HTMLCanvasElement>();
/** The picture of one ring. Thousands of lines a frame hold up the graphics card, thousands of the same small picture don't. */
function stamp(line: string, width: number, scale: number) {
  const key = `${line},${width},${scale}`, had = stamps.get(key);
  if (had) return had;
  if (stamps.size > 40) stamps.clear();
  const c = document.createElement('canvas'), x = Math.ceil(WIDE * scale + width), y = Math.ceil((WIDE / 2) * scale + width), ctx = ((c.width = 2 * x), (c.height = 2 * y), c.getContext('2d')!);
  ctx.beginPath(), ctx.ellipse(x, y, WIDE * scale, (WIDE / 2) * scale, 0, 0, 7), (ctx.strokeStyle = line), (ctx.lineWidth = width), ctx.stroke();
  return stamps.set(key, c), c;
}
/** A ring at the foot of each of them that is in this part. */
export function footRings(ctx: CanvasRenderingContext2D, g: IsoGrid, all: Iterable<Thing>, part: Rect, { left, top, scale, dpr }: Corner, colour: string) {
  const at: number[] = [];
  for (const t of all) {
    const f = footOf(t), p = project(f.x, f.y, surfaceZ(g, f.x, f.y));
    if (p.x >= part.left - WIDE && p.x <= part.right + WIDE && p.y >= part.top - WIDE && p.y <= part.bottom + WIDE) at.push(Math.round(p.x * scale - left), Math.round(p.y * scale - top));
  }
  if (!at.length) return;
  // Every dark edge first, so none lies over the colour of the ring beside it.
  for (const [line, width] of [['#241520', 4], [colour, 2]] as const) {
    const pic = stamp(line, width * dpr, scale), x = pic.width / 2, y = pic.height / 2;
    for (let i = 0; i < at.length; i += 2) ctx.drawImage(pic, at[i] - x, at[i + 1] - y);
  }
}

export class Chosen implements Overlay {
  readonly name = 'chosen';
  /** `near`: the things of the level that may be in a part of it. */
  constructor(private readonly g: IsoGrid, private readonly all: ReadonlySet<Thing>, private readonly near: (part: Rect) => readonly Thing[], private readonly colour: string) {}
  more(scale: number) { return 2 + WIDE * scale; }
  private in(part: Rect) { return this.near({ ...part, bottom: part.bottom + MAX_HEIGHT * STEP }).filter((t) => this.all.has(t)); }
  mark(part: Rect) { return this.in(part).reduce((n, t) => mix(mix(mix(n, t.x * 65536 + t.y), ((t.dx ?? 0) + 64) * 256 + (t.dy ?? 0)), this.g.tiles[t.y * this.g.w + t.x]?.h ?? 0), 0); }
  paint(ctx: CanvasRenderingContext2D, part: Rect, at: Corner) { footRings(ctx, this.g, this.in(part), part, at, this.colour); }
}
