// What falls, sprays and floats through a Painterly Twilight level: rain, the spray and the mist of waterfalls, and what
// drops on the water and makes rings there. As small rectangles in Squad 64 colours. No Phaser.

import type { Vec } from '../../movement';
import type { WindVec } from '../../nature/wind';
import { TILE } from '../constants';
import { project, STEP, type IsoGrid } from '../iso';
import { streaks } from '../rain';
import { snowfall } from '../snowfall';
import { findFalls, type Fall } from '../tileLook';
import { exposedWater, Rings, waterPools } from '../waterSurface';
import type { AirSpot } from './air';
import type { Rise } from './fish';
import { usualAir } from './air';
import { nearest } from './moment';
import { Ripples } from './ripples';
import { rippling } from './river';
import type { Dot, PoolOfLight, Ring, View } from './stage';

/** A row of falls side by side, down one cliff. From `a` to `b` along its foot, in projected px. */
export interface Curtain { a: Vec; b: Vec; z: number; tall: number }
export function curtainsOf(g: IsoGrid, falls: readonly Fall[] = findFalls(g)): Curtain[] {
  const out: Curtain[] = [], lowest = new Map<string, Fall & { top: number }>();
  for (const f of falls) { const key = `${f.x},${f.y},${!!f.east}`, had = lowest.get(key), k = f.k ?? 0; if (!had) lowest.set(key, { ...f, k, top: k + 1 }); else (had.k = Math.min(had.k!, k)), (had.top = Math.max(had.top, k + 1)); }
  const seen = new Set<string>();
  for (const [key, f] of lowest) {
    if (seen.has(key)) continue;
    let end = f, n = 1;
    for (;; n++) {
      const next = `${f.x + (f.east ? 0 : n)},${f.y + (f.east ? n : 0)},${!!f.east}`, o = lowest.get(next);
      if (!o || o.k !== f.k || o.top !== f.top) break;
      seen.add(next), (end = o);
    }
    const z = f.k! * STEP, at = (x: number, y: number) => project(x * TILE, y * TILE, z);
    out.push({ a: f.east ? at(f.x + 1, end.y + 1) : at(f.x, f.y + 1), b: f.east ? at(f.x + 1, f.y) : at(end.x + 1, end.y + 1), z, tall: (f.top - f.k!) * STEP });
  }
  return out;
}
/** The mist that hangs at the foot of a fall. It is there at any hour. */
export const fallMist = (c: Curtain, i: number): AirSpot => ({ ...usualAir('air-mist'), kind: 'air-mist', x: Math.round((c.a.x + c.b.x) / 2), y: Math.round((c.a.y + c.b.y) / 2) + 6, z: c.z, radius: Math.round(12 + Math.abs(c.b.x - c.a.x) * 0.7), power: 100, seed: 40 + i * 13 });

const FOAM = nearest(0xd2f6ff), PALE = nearest(0x9fdcf0), RAIN = nearest(0xc2e3f4), LAMPLIT = nearest(0xfcd1a2);
const STRIDE = 7, SAME = 16; // px between two splashes of the same feet, and how far feet get in one frame at most
const wrap = (n: number) => n - Math.floor(n);

/** The spray of a waterfall: drops that leap at its foot, and vapour that rises and drifts with the wind. */
export function sprayOf(c: Curtain, t: number, wind: number): Dot[] {
  const wide = Math.abs(c.b.x - c.a.x), out: Dot[] = [];
  for (let i = 0; i < Math.min(40, wide * 0.36); i++) {
    const age = wrap(t * (0.9 + (i % 5) * 0.13) + i * 0.618), along = wrap(i * 0.7131 + Math.floor(t * (0.9 + (i % 5) * 0.13) + i * 0.618) * 0.377), up = 4 * age * (1 - age) * (4 + (i % 4) * 2);
    out.push({ x: c.a.x + (c.b.x - c.a.x) * along + age * (wind * 7 + ((i * 7) % 5) - 2), y: c.a.y + (c.b.y - c.a.y) * along + 1 - up + age * 3, w: 1, h: 1, c: i % 3 ? PALE : FOAM, a: 0.9 * (1 - age * 0.6) });
  }
  for (let i = 0; i < Math.min(16, wide * 0.14); i++) {
    const age = wrap(t / (2.4 + (i % 4) * 0.5) + i * 0.41), along = wrap(i * 0.713), size = 2 + Math.floor(age * 3);
    out.push({ x: c.a.x + (c.b.x - c.a.x) * along + age * (wind * 26 - 5), y: c.a.y + (c.b.y - c.a.y) * along - age * (12 + c.tall * 0.4), w: size + 1, h: size, c: PALE, a: Math.sin(age * Math.PI) * 0.24 });
  }
  return out;
}

/** Everything that moves by itself in the air and on the water of a level that is being played. */
export class Drops {
  readonly curtains: Curtain[];
  /** What hits clear water. */
  readonly water: Ripples;
  private readonly rings = new Rings();
  private readonly pools: Uint32Array;
  private readonly fall = streaks();
  private readonly walkers: Vec[] = []; // where each pair of feet last splashed or was first seen
  private readonly spray: { x: number; y: number; vx: number; vy: number; end: number }[] = [];
  private readonly falling: { x: number; y: number; z: number; pool: number; start: number; end: number; lift: number }[] = [];
  private readonly snow = snowfall();
  private snowing = false; // the last flakes still fade
  private corner: Vec = { x: 0, y: 0 }; // of the view, a frame ago
  private t = 0;

  constructor(private readonly grid: IsoGrid) {
    this.curtains = curtainsOf(grid);
    this.pools = waterPools(grid);
    this.water = new Ripples(grid, this.curtains);
  }

  /** Something that hits the water at a spot of the level, at height z. */
  ice = (pos: Vec, z: number) => {
    const h = exposedWater(this.grid, pos.x, pos.y);
    if (h === undefined || z < h) return;
    const pool = this.pools[Math.floor(pos.y / TILE) * this.grid.w + Math.floor(pos.x / TILE)], p = project(pos.x, pos.y, h);
    if (z === h) this.rings.add(p.x, p.y, pool, 'ice', this.t), this.water.land(p.x, p.y, h, 5, 1.6);
    else this.drop(p, pool, z - h, h);
  };
  private drop(p: Vec, pool: number, lift: number, z: number) {
    if (this.falling.length < 14) this.falling.push({ x: p.x, y: p.y, z, pool, lift, start: this.t, end: this.t + Math.sqrt(lift / 150) });
  }

  /** A leaf that blew off a tree and came down on the water. In projected px. */
  leafOn = (p: Vec, tile: number) => {
    this.rings.add(p.x, p.y, this.pools[tile], 'leaf', this.t), this.water.land(p.x, p.y, this.grid.tiles[tile].h * STEP, 3, 0.7);
    return rippling() ? this.water : undefined;
  };

  /** Feet that may be in a puddle: every stride there makes a ring and throws up a few drops. */
  wade(pos: Vec, z: number, ground: { wet(pos: Vec, pool: number): boolean }, pool: number) {
    let mine = this.walkers.find((w) => Math.hypot(w.x - pos.x, w.y - pos.y) < SAME);
    if (!mine) { this.walkers.push({ ...pos }); if (this.walkers.length > 16) this.walkers.shift(); return; }
    if (Math.hypot(mine.x - pos.x, mine.y - pos.y) < STRIDE) return;
    (mine.x = pos.x), (mine.y = pos.y);
    if (!ground.wet(pos, pool)) return;
    const p = project(pos.x, pos.y, z);
    this.rings.add(p.x, p.y, 1, 'step', this.t), this.splash(p);
  }
  private splash(p: Vec) { for (let i = 0; i < 5; i++) this.spray.push({ x: p.x + i * 2 - 4, y: p.y, vx: (i - 2) * 9 + Math.random() * 6 - 3, vy: -26 - Math.random() * 22, end: this.t + 0.3 + Math.random() * 0.12 }); }

  /** A fish takes something from the surface, or leaps out and falls back. */
  fish({ x, y, z, big }: Rise) {
    const p = project(x, y, z);
    this.rings.add(p.x, p.y, this.pools[Math.floor(y / TILE) * this.grid.w + Math.floor(x / TILE)], 'fish', this.t), this.water.land(p.x, p.y, z, big ? 4.5 : 3.5, big ? 1.4 : 0.9);
    if (big) this.splash(p);
  }

  /** What there is to draw now, for the part of the level in view. */
  step(dt: number, view: View, rain: number, wind: WindVec, lamps: readonly PoolOfLight[] = [], flakes = 0): Dot[] {
    const t = (this.t += dt), out: Dot[] = [];
    if (rippling()) this.water.step(dt, view);
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const d = this.falling[i], k = (t - d.start) / (d.end - d.start);
      if (k >= 1) { this.rings.add(d.x, d.y, d.pool, 'ice', t), this.water.land(d.x, d.y, d.z, 4, 1.3), this.falling.splice(i, 1); continue; }
      out.push({ x: d.x, y: d.y - d.lift * (1 - k * k), w: 1, h: 1, c: RAIN, a: 0.9 });
    }
    for (const c of this.curtains) if (Math.max(c.a.x, c.b.x) > view.x - 30 && Math.min(c.a.x, c.b.x) < view.x + view.w + 30 && Math.max(c.a.y, c.b.y) > view.y - 10 && Math.min(c.a.y, c.b.y) < view.y + view.h + 60) out.push(...sprayOf(c, t, wind.x));
    for (let i = this.spray.length - 1; i >= 0; i--) {
      const s = this.spray[i];
      if (t >= s.end) { this.spray.splice(i, 1); continue; }
      (s.x += s.vx * dt), (s.y += s.vy * dt), (s.vy += 190 * dt), out.push({ x: s.x, y: s.y, w: 1, h: 1, c: i % 2 ? PALE : FOAM, a: 0.85 });
    }
    // Rain that falls past a lamp catches its light.
    const lit = lamps.filter((l) => l.power > 0.05 && l.x > view.x - l.reach && l.x < view.x + view.w + l.reach && l.y > view.y - l.reach && l.y < view.y + view.h + l.reach);
    const box = { x: view.x, y: view.y, width: view.w, height: view.h };
    const drop = (x: number, y: number, w: number, h: number, c: number, a: number) => {
      let shine = 0;
      for (const l of lit) shine = Math.max(shine, l.power * (1 - Math.hypot(x - l.x, y - l.y + l.height) / (l.reach * 0.6)));
      out.push({ x, y, w, h, c: shine > 0.12 ? LAMPLIT : c, a: Math.min(0.95, a * (1 + Math.max(0, shine))) });
    };
    for (const s of this.fall(box, rain, wind.x, dt)) drop(s.x, s.y, s.w, s.h, RAIN, s.a);
    // Snow, by the same rules as in the older looks.
    if (flakes > 0 || this.snowing) {
      let c = 0, a = 1;
      const before = out.length, pen = { fillStyle(colour: number, alpha: number) { (c = colour), (a = alpha); return pen; }, fillRect(x: number, y: number, w: number, h: number) { drop(x, y, w, h, c, a); return pen; } };
      this.snow(pen as never, box as never, flakes, wind.x, dt, view.x - this.corner.x, view.y - this.corner.y);
      this.snowing = out.length > before;
    }
    this.corner = { x: view.x, y: view.y };
    return out;
  }
  /** The rings on the water now. */
  ripples(): Ring[] {
    return this.rings.slots.flatMap((s) => { const k = (this.t - s.start) / (s.end - s.start); return s.end > this.t && k >= 0 ? [{ x: s.x, y: s.y, r: 1 + s.radius * k * (2 - k), strength: 0.75 * (1 - k) }] : []; });
  }
}
