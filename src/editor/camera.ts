// The editor's view of the level: panning, zoom steps that keep pixels even, and finding the tile under the pointer.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { slopes, STEP, tileAt, unproject, type IsoGrid } from '../world/iso';
import { groundAt } from '../world/soft';
import { MAX_HEIGHT } from '../world/levelFile';
import type { Cell } from './edit';
import type { By } from './enlarge';

/** Device px per world px. The art has two px per world px, so from 2 up these stay whole. Half is for seeing a big level at once. */
export const ZOOMS = [0.5, 1, 2, 4, 6, 8, 12];

/** How far the view goes for each px that two fingers or the wheel go. Close up a swipe would only cover a few tiles, so it goes further there. `zoom`: 1 is the size of the art. */
export const swipe = (zoom: number) => Math.max(1, Math.sqrt(zoom / 2));
/** Px a ms that the view glides while an arrow key is held: slow at first, to get somewhere exactly, and after a second and a half two windows a second. */
export const glide = (held: number, width: number) => 0.6 + (Math.max(0.6, width / 500) - 0.6) * Math.min(1, held / 1500) ** 1.5;

export class Camera {
  x = 0; // the world-screen point in the middle of the window
  y = 0;
  scale = 2;
  w = 1; // window in device px
  h = 1;
  dpr = 1;

  get origin(): Vec { return { x: Math.round(this.w / 2 - this.x * this.scale), y: Math.round(this.h / 2 - this.y * this.scale) }; }

  /** A point in the window (CSS px) → projected world px. */
  toLevel(p: Vec): Vec { const o = this.origin; return { x: (p.x * this.dpr - o.x) / this.scale, y: (p.y * this.dpr - o.y) / this.scale }; }

  pan(dx: number, dy: number) { this.x -= dx * this.dpr / this.scale; this.y -= dy * this.dpr / this.scale; }

  /** Steps the zoom, keeping the point under the pointer where it is. */
  zoom(step: number, at: Vec) {
    let next = this.scale;
    for (let n = Math.abs(step); n > 0; n--) next = (step > 0 ? ZOOMS.find((z) => z > next) : ZOOMS.filter((z) => z < next).at(-1)) ?? next;
    const before = this.toLevel(at);
    this.scale = next;
    const after = this.toLevel(at);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  /** `beyond`: rows that may come on each side, while the level's size is planned. */
  keepIn(g: IsoGrid, { W = 0, N = 0, S = 0, E = 0 } = this.beyond) {
    const more = (n: number) => Math.max(0, n);
    this.x = Math.max(-(g.h + more(S) + more(W)) * TILE, Math.min((g.w + more(E) + more(N)) * TILE, this.x));
    this.y = Math.max(-MAX_HEIGHT * STEP - (more(W) + more(N)) * TILE / 2, Math.min((g.w + g.h + more(E) + more(S)) * TILE / 2, this.y));
  }
  beyond: By = {};

  /** Shows the whole level inside the free part of the window (`inset`: CSS px covered on each side), or the frame `by` round it, never too small to take hold of. */
  fit(g: IsoGrid, inset: { l: number; r: number; t: number; b: number }, by?: By) {
    const { W = 0, N = 0, S = 0, E = 0 } = by ?? {}, w = g.w + W + E, h = g.h + N + S;
    const top = g.tiles.reduce((n, t) => Math.max(n, t.h), 0) * STEP + 40, width = (w + h) * TILE, height = width / 2 + top;
    const room = Math.min((this.w - (inset.l + inset.r) * this.dpr) / width, (this.h - (inset.t + inset.b) * this.dpr) / height);
    this.scale = ZOOMS.filter((z) => z <= room).at(-1) ?? room; // a very big level fits at no step
    if (by && this.scale < room * 0.62) this.scale = room;
    this.x = (w - h + 2 * (N - W)) * TILE / 2 + (inset.r - inset.l) / 2 * this.dpr / this.scale;
    this.y = (width / 2 - top) / 2 - (W + N) * TILE / 2 + (inset.b - inset.t) / 2 * this.dpr / this.scale;
  }

  /** The tile under a point in the window, the front-most first and cliff faces included, with its nearest corner. */
  pick(g: IsoGrid, at: Vec): (Cell & { corner: Cell; off: Vec }) | undefined {
    const p = this.toLevel(at);
    for (let z = (MAX_HEIGHT + 1) * STEP; z >= 0; z--) {
      const w = unproject(p.x, p.y, z), x = Math.floor(w.x / TILE), y = Math.floor(w.y / TILE), t = tileAt(g, x, y);
      if (t && (slopes(t) || t.soft ? groundAt(g, x, y, w.x / TILE - x, w.y / TILE - y) : t.h + (t.ramp ? 0.5 : 0)) * STEP >= z) {
        const near = (n: number, max: number) => Math.min(max - 1, Math.round(n / TILE));
        return { x, y, off: { x: w.x - (x + 0.5) * TILE, y: w.y - (y + 0.5) * TILE }, corner: { x: near(w.x, g.w + (g.soil ? 1 : 0)), y: near(w.y, g.h + (g.soil ? 1 : 0)) } }; // materials lie on the last corners too
      }
    }
  }
}
