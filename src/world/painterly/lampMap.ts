// Which lamps reach which part of the picture, so that a spot is lit by all the lamps round it, however many are in view, and
// looks at no others. The level is divided in small cells that never move with the view: a lamp lights the same
// ground wherever the screen is, and none goes on or off as the squad walks. The shader reads it in `lampsBy` (glsl.ts). No WebGL.

import type { PoolOfLight } from './stage';

/** `w`, `h`: a cell, in px of the ground as if it all lay at height 0. `most`: lamps in one cell; beyond that the weakest there are left out. `row`: texels in a row of the texture. */
export const CELLS = { w: 32, h: 16, most: 48, row: 512 } as const;
/** How far outside the view something can stand and still show, in px: a picture is at most 256 px. */
const AROUND = 256;
/** px round a lamp's foot where water can show its smear (`glint` in glsl.ts), to either side and past its ends. */
const SMEAR = { x: 20, y: 70 };
/** Texels of one lamp: x, y, reach, power, and then its colour and height. */
const WIDE = 2;

export interface Region { x: number; y: number; cols: number; rows: number }

export class LampMap {
  /** First a texel for each cell (where its lamps begin, how many), then the lamps of one cell after the other. */
  data = new Float32Array(0);
  /** Rows of the texture that are in use. */
  height = 0;
  at: Region = { x: 0, y: 0, cols: 0, rows: 0 };
  private counts = new Int32Array(0);
  private pairs = new Int32Array(1024); // a cell and a lamp, by turns

  /** `tallest`: px of height of the highest land in view. */
  fill(lamps: readonly PoolOfLight[], view: { x: number; y: number; w: number; h: number }, tallest: number) {
    const { w, h, most, row } = CELLS, left = Math.floor((view.x - AROUND) / w), top = Math.floor((view.y - AROUND) / h);
    const cols = Math.ceil((view.x + view.w + AROUND) / w) - left, rows = Math.ceil((view.y + view.h + tallest + AROUND) / h) - top, cells = cols * rows;
    this.at = { x: left * w, y: top * h, cols, rows };
    if (this.counts.length < cells) this.counts = new Int32Array(cells); else this.counts.fill(0);
    const { counts } = this;
    let n = 0;
    lamps.forEach((l, i) => {
      if (l.power <= 0.004) return;
      const x = l.x - this.at.x, y = l.y + l.z - this.at.y, reach = l.reach + 1, high = y + l.z + l.height; // one px more, for what stands right between two cells
      const wide = Math.max(reach, SMEAR.x), from = Math.min(y - reach / 2, high - tallest - SMEAR.y), to = Math.max(y + reach / 2, high + SMEAR.y);
      for (let r = Math.max(0, Math.floor(from / h)); r <= Math.min(rows - 1, Math.floor(to / h)); r++) {
        const dy = 2 * Math.max(0, r * h - y, y - (r + 1) * h), smeared = (r + 1) * h >= high - tallest - SMEAR.y && r * h <= high + SMEAR.y;
        for (let c = Math.max(0, Math.floor((x - wide) / w)); c <= Math.min(cols - 1, Math.floor((x + wide) / w)); c++) {
          const dx = Math.max(0, c * w - x, x - (c + 1) * w);
          if (dx * dx + dy * dy >= reach * reach && !(smeared && dx <= SMEAR.x)) continue;
          if (n + 2 > this.pairs.length) { const more = new Int32Array(this.pairs.length * 2); more.set(this.pairs), (this.pairs = more); }
          (this.pairs[n++] = r * cols + c), (this.pairs[n++] = i), counts[r * cols + c]++;
        }
      }
    });
    const first = cells + (cells % WIDE), out = this.room(first + (n / 2) * WIDE, row);
    let next = first;
    for (let c = 0; c < cells; c++) (out[c * 4] = next), (out[c * 4 + 1] = 0), (next += counts[c] * WIDE);
    for (let k = 0; k < n; k += 2) {
      const cell = this.pairs[k] * 4, l = lamps[this.pairs[k + 1]], o = (out[cell] + out[cell + 1]++ * WIDE) * 4;
      (out[o] = l.x), (out[o + 1] = l.y + l.z), (out[o + 2] = l.reach), (out[o + 3] = l.power);
      (out[o + 4] = (l.colour >> 16) / 255), (out[o + 5] = ((l.colour >> 8) & 255) / 255), (out[o + 6] = (l.colour & 255) / 255), (out[o + 7] = l.z + l.height);
    }
    for (let c = 0; c < cells; c++) if (counts[c] > most) this.thin(c);
  }

  private room(texels: number, row: number) {
    this.height = Math.ceil(texels / row);
    if (this.data.length < this.height * row * 4) this.data = new Float32Array(Math.ceil(this.height * 1.5) * row * 4);
    return this.data;
  }

  /** Keeps the strongest lamps of a crowded cell, in the order they had. */
  private thin(cell: number) {
    const { data } = this, { w, h, most } = CELLS, first = data[cell * 4], count = data[cell * 4 + 1], x = this.at.x + ((cell % this.at.cols) + 0.5) * w, y = this.at.y + (Math.floor(cell / this.at.cols) + 0.5) * h;
    const all = Array.from({ length: count }, (_, i) => { const o = (first + i * WIDE) * 4; return { i, o, much: data[o + 3] * (1 - Math.hypot(data[o] - x, 2 * (data[o + 1] - y)) / data[o + 2]) }; });
    all.sort((a, b) => b.much - a.much || a.i - b.i).slice(0, most).sort((a, b) => a.i - b.i).forEach(({ o }, i) => data.copyWithin((first + i * WIDE) * 4, o, o + WIDE * 4));
    data[cell * 4 + 1] = most;
  }

  /** How many lamps the shader looks at for this spot of the ground. */
  count(x: number, y: number): number {
    const { at } = this, c = Math.floor((x - at.x) / CELLS.w), r = Math.floor((y - at.y) / CELLS.h);
    return c < 0 || r < 0 || c >= at.cols || r >= at.rows ? 0 : this.data[(r * at.cols + c) * 4 + 1];
  }
  /** Whether a lamp can reach any of the ground from `left` to `right` on this row. */
  any(left: number, right: number, y: number): boolean {
    for (let x = left; x < right + CELLS.w; x += CELLS.w) if (this.count(Math.min(x, right), y)) return true;
    return false;
  }
}
