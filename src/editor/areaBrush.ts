// The brush as a box or a shape: what is drawn round is painted, planted or picked at once, as one step of undo. How it is drawn is
// the eraser's too (outlineTool.ts).

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import type { IsoGrid } from '../world/iso';
import { Marked, type Area } from './areas';
import type { Brush } from './brushSize';
import type { Cell } from './edit';
import { OutlineTool, type OutlineHost, type Press } from './outlineTool';

export interface AreaBrushHost extends OutlineHost {
  way(): Brush['how'];
  /** These tiles were drawn round, and it began here. */
  fill(cells: Cell[], from: Vec): void;
}
/** The tiles in it, by their middles. */
export function tilesOf(grid: IsoGrid, at: readonly Vec[]): Cell[] {
  const { w, h } = grid, m = new Marked({ grid }, [{ how: 'shape', keep: false, at }]), xs = at.map((p) => p.x / TILE), ys = at.map((p) => p.y / TILE), out: Cell[] = [];
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(w, Math.max(...xs)); x++) if (m.tile(y * w + x)) out.push({ x, y });
  return out;
}
/** The corners round these tiles, for what is painted on corners. */
export function cornersOf(cells: readonly Cell[], w: number): Cell[] {
  const all = new Set<number>();
  for (const { x, y } of cells) { const k = y * (w + 1) + x; all.add(k).add(k + 1).add(k + w + 1).add(k + w + 2); }
  return Array.from(all, (k) => ({ x: k % (w + 1), y: Math.floor(k / (w + 1)) }));
}

export class AreaBrush extends OutlineTool<AreaBrushHost> {
  protected areas: readonly Area[] = [];
  private from: Vec = { x: 0, y: 0 };
  private grid?: IsoGrid;

  /** What is drawn next. */
  get way() { return this.how; }
  protected get how() { return this.h.way() === 'shape' ? 'shape' as const : 'box' as const; }
  protected fresh() { const { grid } = this.h.doc.level; if (grid !== this.grid) this.drop(), (this.grid = grid); }
  protected remember() {}
  protected undone() { this.areas = []; }
  protected gripped() { return false; }
  /** Nothing stays to be changed: it is in the level now. */
  protected settled() { const [a] = this.areas; this.areas = []; if (a) this.h.fill(tilesOf(this.h.doc.level.grid, a.at), this.from); }
  press(at: Vec, ev: Press) { const begins = !this.drawing; super.press(at, ev); if (begins && this.spot) this.from = this.spot; }
  drop() { (this.areas = []), (this.draft = this.held = undefined), (this.home = false); }
  /** Escape. False when there is nothing to let go of. */
  escape() { if (!this.held && !this.draft) return false; return this.drop(), this.h.refresh(), true; }

  chip() {
    if (this.home) return this.held ? 'Let go to close' : 'Click to close';
    const [a] = this.areas;
    const wide = (k: 'x' | 'y') => Math.abs(a.at[2][k] - a.at[0][k]) / TILE;
    return a ? `${wide('x')} × ${wide('y')}` : '';
  }
  cursor() { return this.home ? 'pointer' : 'crosshair'; }
  draw(origin: Vec) {
    this.fresh();
    const { ctx } = this.h;
    for (const { at } of this.areas) (ctx.fillStyle = '#ffffff24'), ctx.fill(this.trace(origin, at));
    super.draw(origin);
  }
}
