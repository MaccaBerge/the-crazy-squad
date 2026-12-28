// Heights, one of the views that View draws over a level: a colour and a number for how high every tile lies, and a line where
// stairs are needed. Drawn once, in squares that are kept (kept.ts).

import { TILE } from '../world/constants';
import { STEP, type IsoGrid } from '../world/iso';
import { tilesIn, type Rect } from '../world/near';
import { mix, type Corner, type Overlay } from './kept';

const DARK = '#241520', FONT = "'Figtree Variable'";
/** A colour for every height up to MAX_HEIGHT. */
export const COLOURS = ['#2b4a8f', '#2f7fb0', '#36a894', '#7fc25a', '#d8c84a', '#eb9a3c', '#e0603f', '#c23a6b',
  '#9a3fa0', '#7a55c8', '#8580e0', '#a5a8ec', '#c3cbf3', '#dfe6f9', '#ffffff'];

/** A number that changes when the land in this part does. */
export function markOf(g: IsoGrid, part: Rect): number {
  let n = 5381;
  // The tiles past the edge count too: whether there is a line goes by the next one.
  tilesIn(g, { ...part, right: part.right + TILE, bottom: part.bottom + TILE }, (x, y) => { const t = g.tiles[y * g.w + x]; n = mix(n, t.h + (t.ramp ? 16 : 0) + 32); });
  return n;
}

export class Heights implements Overlay {
  readonly name = 'height';
  private digits = new Map<string, HTMLCanvasElement>();
  private dpr = 0;

  constructor(readonly grid: IsoGrid) {}
  more(scale: number) { return scale < 2 ? 2 : 12; } // numbers show from 2 on
  mark(part: Rect) { return markOf(this.grid, part); }

  paint(ctx: CanvasRenderingContext2D, part: Rect, { left, top, scale: s, dpr }: Corner) {
    const g = this.grid;
    // As `project` has it, for a corner of a tile. `a`: how far a tile goes to the side.
    const a = TILE * s, X = (x: number, y: number) => (x - y) * a - left, Y = (x: number, y: number, h: number) => ((x + y) * a) / 2 - h * STEP * s - top;
    const tops = COLOURS.map(() => new Path2D()), edges = new Path2D();
    // Tiles side by side at one height are one long face, and so are the lines along them: much quicker from far away.
    let from = 0, to = -1, row = -1, high = 0, below = 0, start = 0; // `below`: how high the line under this row lies, plus one, from `start`
    const beside = new Map<number, [number, number, number]>(); // the lines down between two columns: how high, from and to which row
    const face = () => {
      if (to < from) return;
      const p = tops[high], x = X(from, row), y = Y(from, row, high), n = (to + 1 - from) * a;
      p.moveTo(x, y), p.lineTo(x + n, y + n / 2), p.lineTo(x + n - a, y + (n + a) / 2), p.lineTo(x - a, y + a / 2), p.closePath();
    };
    const under = (x: number, z: number) => { if (below) edges.moveTo(X(start, row + 1), Y(start, row + 1, below - 1)), edges.lineTo(X(x, row + 1), Y(x, row + 1, below - 1)); (below = z), (start = x); };
    const down = (x: number, [z, y0, y1]: [number, number, number]) => { edges.moveTo(X(x + 1, y0), Y(x + 1, y0, z)), edges.lineTo(X(x + 1, y1), Y(x + 1, y1, z)); };
    tilesIn(g, part, (x, y) => {
      const k = y * g.w + x, t = g.tiles[k], east = x + 1 < g.w ? g.tiles[k + 1] : undefined, south = g.tiles[k + g.w];
      if (y !== row || x !== to + 1) face(), under(to + 1, 0), (from = to = x), (row = y), (high = t.h);
      else if (t.h === high) to = x;
      else face(), (from = to = x), (high = t.h);
      const z = !t.ramp && south && !south.ramp && south.h !== t.h ? Math.max(south.h, t.h) + 1 : 0;
      if (z !== below) under(x, z);
      if (t.ramp || !east || east.ramp || east.h === t.h) return;
      const up = Math.max(east.h, t.h), had = beside.get(x);
      if (had && had[0] === up && had[2] === y) return void had[2]++;
      if (had) down(x, had);
      beside.set(x, [up, y, y + 1]);
    });
    face(), under(to + 1, 0), beside.forEach((line, x) => down(x, line));
    tops.forEach((p, h) => ((ctx.fillStyle = `${COLOURS[h]}80`), ctx.fill(p)));
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 2 * dpr), ctx.stroke(edges);
    if (s >= 2) tilesIn(g, part, (x, y) => {
      const t = g.tiles[y * g.w + x], sign = this.digit(dpr, t.ramp ? '↕' : String(t.h));
      ctx.drawImage(sign, Math.round(X(x, y) - sign.width / 2), Math.round(Y(x + 0.5, y + 0.5, t.h + (t.ramp ? 0.5 : 0)) - sign.height / 2));
    });
  }

  /** A number with its dark rim, written once: writing thousands of them is slow. */
  private digit(dpr: number, text: string): HTMLCanvasElement {
    if (dpr !== this.dpr) this.digits.clear(), (this.dpr = dpr);
    let pic = this.digits.get(text);
    if (!pic) {
      const side = 2 * Math.ceil(10 * dpr), ctx = ((pic = document.createElement('canvas')), (pic.width = pic.height = side), pic.getContext('2d')!);
      (ctx.font = `600 ${11 * dpr}px ${FONT}, system-ui`), (ctx.textAlign = 'center'), (ctx.lineWidth = 3 * dpr), (ctx.strokeStyle = DARK), (ctx.fillStyle = '#fff');
      ctx.strokeText(text, side / 2, side / 2 + 4 * dpr), ctx.fillText(text, side / 2, side / 2 + 4 * dpr);
      this.digits.set(text, pic);
    }
    return pic;
  }
}
