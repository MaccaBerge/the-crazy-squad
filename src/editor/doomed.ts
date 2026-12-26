// What a drawn shape takes, in red over the level. It can be all of a gigantic level, so it is drawn in squares that are kept.

import { STEP, type IsoGrid } from '../world/iso';
import { MAX_HEIGHT, type Thing } from '../world/levelFile';
import { tilesIn, type Rect } from '../world/near';
import { drawArea } from './areaLine';
import { footRings } from './chosen';
import type { Cell } from './edit';
import type { Taken } from './eraser';
import { mix, sideAt, type Corner, type Overlay } from './kept';

export const RED_LINE = '#ff7a64';

export class Doomed implements Overlay {
  readonly name = 'doomed';
  private readonly cells: ReadonlySet<number>;
  private readonly things: ReadonlySet<Thing>;
  /** `rings`: a ring at the foot of each thing, for when they are too many for a line round each. */
  constructor(private readonly g: IsoGrid, { things, built, ground }: Taken, private readonly near: (part: Rect) => readonly Thing[], private readonly rings: boolean) {
    (this.things = new Set(things)), (this.cells = new Set((ground.length ? ground : built).map((c) => c.y * g.w + c.x)));
  }
  more(scale: number) { return 4 + 7 * scale; }
  private on(part: Rect): Cell[] { const out: Cell[] = []; if (this.cells.size) tilesIn(this.g, part, (x, y) => { if (this.cells.has(y * this.g.w + x)) out.push({ x, y }); }); return out; }
  private in(part: Rect) { return this.rings ? this.near({ ...part, bottom: part.bottom + MAX_HEIGHT * STEP }).filter((t) => this.things.has(t)) : []; }
  mark(part: Rect) {
    const { g } = this;
    let n = 0;
    for (const c of this.on(part)) n = mix(n, (c.y * g.w + c.x) * 16 + g.tiles[c.y * g.w + c.x].h + 1);
    return this.in(part).reduce((k, t) => mix(mix(mix(k, t.x * 65536 + t.y + 1), ((t.dx ?? 0) + 64) * 256 + (t.dy ?? 0)), g.tiles[t.y * g.w + t.x]?.h ?? 0), n);
  }
  paint(ctx: CanvasRenderingContext2D, part: Rect, at: Corner) {
    const cells = this.on(part), side = sideAt(at.scale);
    if (cells.length) drawArea(ctx, this.g, cells, new Set(cells.map((c) => c.y * this.g.w + c.x)), this.cells, at, side, side, '#ff8d78', '#d2452f66', 1.5);
    footRings(ctx, this.g, this.in(part), part, at, RED_LINE);
  }
}
