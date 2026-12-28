// What goes with the areas that are marked, in red over the level. It can be all of a gigantic level, so it is drawn in squares that
// are kept (kept.ts), and while an area is moved only the squares its edges go through are drawn again.

import { project, STEP, tileAt, type IsoGrid } from '../world/iso';
import { TILE } from '../world/constants';
import type { Level, Thing } from '../world/levelFile';
import { tilesIn, type Rect } from '../world/near';
import { drawArea } from './areaLine';
import { isGoing, type Marked } from './areas';
import type { Cell } from './edit';
import { takesBuilt } from './eraser';
import { builtOn, isThere, wants, type Eraser } from './eraser';
import { mix, sideAt, type Corner, type Overlay } from './kept';
import { drawItems, type Item } from './picture';

const TALL = 160, WIDE = 64; // px of the level: how far a picture reaches from the tile it stands on
const TINY = 0.3; // px on the screen for each of the level. Where things are this small a dot shows as much

export class Doomed implements Overlay {
  readonly name = 'doomed';
  readonly pictures = true;
  /** `look`: a number for all else it goes by: the version of the level, and what the eraser takes. `safe`: the tiles whose ground stays. */
  constructor(private readonly l: Level, private readonly e: Eraser, private readonly marked: Marked, private readonly safe: ReadonlySet<number>, private readonly near: { items(part: Rect): Item[]; things(part: Rect): Thing[] }, private readonly look: number) {}
  more() { return 4; }

  mark(part: Rect) {
    const { l: { grid: g }, marked: { tiles, outside } } = this, none = outside ? 1 : 0;
    let n = 7, any = false;
    tilesIn(g, { left: part.left - WIDE, right: part.right + WIDE, top: part.top, bottom: part.bottom + TALL }, (x, y) => { const v = tiles[y * g.w + x]; if (v !== none) any = true; n = mix(n, v); });
    return any ? mix(n, this.look) || 1 : 0;
  }

  private cells(part: Rect): Cell[] {
    const { l, e, marked, safe } = this, { grid: g } = l, out: Cell[] = [], built = takesBuilt(e);
    if (e.ground || built) tilesIn(g, part, (x, y) => {
      const k = y * g.w + x;
      if (!marked.tile(k) || (e.ground ? safe.has(k) || !isThere(l, { x, y }) : !(builtOn(l, x, y) && wants(e, builtOn(l, x, y)!)))) return;
      out.push({ x, y });
    });
    return out;
  }

  paint(ctx: CanvasRenderingContext2D, part: Rect, at: Corner) {
    const { l, e, marked, safe } = this, { grid: g } = l, known = new Map<Thing, boolean>(), side = sideAt(at.scale);
    const goes = (t?: Thing) => { if (!t) return false; let on = known.get(t); if (on === undefined) known.set(t, (on = isGoing(e, marked, g.w, t, (k) => safe.has(k)))); return on; };
    if (at.scale / at.dpr < TINY) dots(ctx, g, this.near.things(part).filter(goes), at);
    else {
      drawItems(ctx, this.near.items(part).filter((i) => goes(i.thing)), { x: -at.left, y: -at.top }, at.scale, 0, () => 1);
      // The colour only goes where something is drawn already.
      (ctx.globalCompositeOperation = 'source-atop'), (ctx.fillStyle = '#ff4b32b8'), ctx.fillRect(0, 0, side, side);
    }
    const room = 2 * TILE, cells = this.cells({ left: part.left - room, right: part.right + room, top: part.top - room, bottom: part.bottom + room }), listed = new Set(cells.map((c) => c.y * g.w + c.x));
    ctx.globalCompositeOperation = 'destination-over';
    if (cells.length) drawArea(ctx, g, cells, listed, listed, at, side, side, '#ff8d78', '#d2452f70', 1.5);
    ctx.globalCompositeOperation = 'source-over';
  }
}

function dots(ctx: CanvasRenderingContext2D, g: IsoGrid, things: readonly Thing[], { left, top, scale }: Corner) {
  const w = Math.max(1, 16 * scale), h = Math.max(1, 28 * scale);
  ctx.fillStyle = '#ff5f48d0';
  for (const t of things) { const p = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, (tileAt(g, t.x, t.y)?.h ?? 0) * STEP); ctx.fillRect(p.x * scale - left - w / 2, p.y * scale - top - h, w, h); }
}
