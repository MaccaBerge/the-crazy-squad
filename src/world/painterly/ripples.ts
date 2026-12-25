// What hits clear water in a Painterly Twilight level: rain, the foot of a waterfall, leaves, and what the squad shoots into it.
// The game and the level editor both ask it. waves.ts makes ripples of it. No Phaser.

import { TILE } from '../constants';
import { STEP, tileAt, type IsoGrid } from '../iso';
import type { Curtain } from './drops';
import type { View } from './stage';
import type { Hit } from './waves';

const TRIES = 900; // drops in one frame at most, on land or not
const SPARSE = 700; // px of water for each drop in a second of heavy rain
const NUDGE = 34, LAST = 0.9; // how far a hit moves what floats, in px, and for how many seconds

export class Ripples {
  private hits: Hit[] = [];
  private pushes: (Hit & { t: number })[] = [];
  private t = 0;
  /** `curtains`: the waterfalls. */
  constructor(readonly grid: IsoGrid, public curtains: readonly Curtain[] = [], private readonly random: () => number = Math.random) {}

  /** Something lands on water of height z, at a projected spot. `r`: px, `push`: about 1 for a stone. */
  land(x: number, y: number, z: number, r: number, push: number) {
    const hit = { u: y + z + x / 2, v: y + z - x / 2, r, push };
    this.hits.push(hit);
    if (push > 0.8) this.pushes.push({ ...hit, t: this.t });
  }

  /** Lets time go by for the part of the level in view. */
  step(dt: number, view: View, rain: number) {
    const { grid, random } = this, wet = (u: number, v: number) => { const t = tileAt(grid, Math.floor(u / TILE), Math.floor(v / TILE)); return t?.water ? t : undefined; };
    (this.t += dt), (this.pushes = this.pushes.filter((p) => this.t - p.t < LAST));
    const due = Math.min(TRIES, (view.w * view.h * rain * Math.min(dt, 0.1)) / SPARSE);
    for (let i = Math.floor(due + random()); i > 0; i--) {
      const x = view.x + random() * view.w, y = view.y + random() * view.h, u = y + x / 2, v = y - x / 2;
      if (wet(u, v)) this.hits.push({ u, v, r: 1.6 + random(), push: 0.35 + 0.45 * random() });
    }
    for (const { a, b, z } of this.curtains) {
      if (Math.max(a.x, b.x) < view.x || Math.min(a.x, b.x) > view.x + view.w || Math.max(a.y, b.y) < view.y - 20 || Math.min(a.y, b.y) > view.y + view.h) continue;
      for (let i = Math.floor(Math.min(30, Math.abs(b.x - a.x) * 0.6 * Math.min(dt, 0.1)) + random()); i > 0; i--) { const k = random(); this.land(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 2 + random() * 5, z, 2.5 + random() * 2, 0.3 + 0.4 * random()); }
    }
  }

  /** How what lands near a spot of the water pushes something that floats there, in px a second on the screen. */
  drift(x: number, y: number, z: number): { x: number; y: number } {
    let du = 0, dv = 0;
    for (const p of this.pushes) {
      const u = y + z + x / 2 - p.u, v = y + z - x / 2 - p.v, far = Math.hypot(u, v);
      if (far > 0.5 && far < NUDGE) { const k = (14 * p.push * (1 - far / NUDGE) * (1 - (this.t - p.t) / LAST)) / far; (du += u * k), (dv += v * k); }
    }
    return { x: du - dv, y: (du + dv) / 2 };
  }

  /** What has landed since it was asked last. */
  take(): Hit[] { const { hits } = this; this.hits = []; return hits; }
}

/** Whether what floats at this projected spot, on water of height z, has water round it. */
export function afloat(g: IsoGrid, x: number, y: number, z: number): boolean {
  for (const [dx, dy] of [[-6, 0], [6, 0], [0, -3], [0, 3]]) { const u = y + dy + z + (x + dx) / 2, v = y + dy + z - (x + dx) / 2, t = tileAt(g, Math.floor(u / TILE), Math.floor(v / TILE)); if (!t?.water || t.h * STEP !== z) return false; }
  return true;
}
