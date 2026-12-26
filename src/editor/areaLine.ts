// An area of tiles, lying on the land: a light over it and a line round it. Tiles in a row at one height are one shape, and so
// are their sides, as a path of thousands of tiles takes far longer than a frame.

import { project, STEP, tileAt, type IsoGrid } from '../world/iso';
import { TILE } from '../world/constants';
import type { Cell } from './edit';
import type { Corner } from './kept';

/** `listed`: these cells as numbers. `all`: those of the whole area, when these are only a part of it. `w`, `h`: how much shows. */
export function drawArea(ctx: CanvasRenderingContext2D, g: IsoGrid, cells: readonly Cell[], listed: ReadonlySet<number>, all: ReadonlySet<number>, { left, top, scale: s, dpr }: Corner, w: number, h: number, line: string, fill: string, width: number) {
  const edges = new Path2D(), tiles = new Path2D();
  const at = (x: number, y: number, high: number) => { const p = project(x * TILE, y * TILE, high * STEP); return [p.x * s - left, p.y * s - top] as const; };
  const has = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && all.has(y * g.w + x), level = (x: number, y: number, high: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && listed.has(y * g.w + x) && tileAt(g, x, y)!.h === high;
  const seen = (...p: (readonly [number, number])[]) => p.some(([x]) => x >= 0) && p.some(([x]) => x <= w) && p.some(([, y]) => y >= 0) && p.some(([, y]) => y <= h);
  const side = (a: readonly [number, number], b: readonly [number, number]) => { if (seen(a, b)) edges.moveTo(...a), edges.lineTo(...b); };
  for (const { x, y } of cells) {
    const { h: high } = tileAt(g, x, y)!;
    if (!level(x - 1, y, high)) {
      let n = x + 1;
      while (level(n, y, high)) n++;
      const face = [at(x, y, high), at(n, y, high), at(n, y + 1, high), at(x, y + 1, high)];
      if (seen(...face)) face.forEach((p, i) => (i ? tiles.lineTo(...p) : tiles.moveTo(...p))), tiles.closePath();
    }
    for (const by of [-1, 1]) {
      const over = by > 0 ? 1 : 0;
      if (!has(x, y + by) && !(level(x - 1, y, high) && !has(x - 1, y + by))) {
        let n = x + 1;
        while (level(n, y, high) && !has(n, y + by)) n++;
        side(at(x, y + over, high), at(n, y + over, high));
      }
      if (!has(x + by, y) && !(level(x, y - 1, high) && !has(x + by, y - 1))) {
        let n = y + 1;
        while (level(x, n, high) && !has(x + by, n)) n++;
        side(at(x + over, y, high), at(x + over, n, high));
      }
    }
  }
  (ctx.fillStyle = fill), ctx.fill(tiles);
  (ctx.strokeStyle = line), (ctx.lineWidth = width * dpr), ctx.stroke(edges);
}
