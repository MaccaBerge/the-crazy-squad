// What falls, sprays and floats through a Painterly Twilight level: rain, the spray and the mist of waterfalls, and what
// drops on the water and makes rings there. As small rectangles in Squad 64 colours. No Phaser.

import type { Vec } from '../../movement';
import type { WindVec } from '../../nature/wind';
import { TILE } from '../constants';
import { project, STEP, tileAt, type IsoGrid } from '../iso';
import { streaks } from '../rain';
import { findFalls, type Fall } from '../tileLook';
import { exposedWater, Rings, waterPools } from '../waterSurface';
import type { AirSpot } from './air';
import { usualAir } from './air';
import { nearest } from './moment';
import { inPuddle, type Basins } from './puddles';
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

const FOAM = nearest(0xd2f6ff), PALE = nearest(0x9fdcf0), RAIN = nearest(0xc2e3f4), LEAF = nearest(0xd5ae4e), LAMPLIT = nearest(0xfcd1a2);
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
  private readonly rings = new Rings();
  private readonly pools: Uint32Array;
  private readonly water: { x: number; y: number; pool: number; z: number; open: boolean }[] = [];
  private readonly fall = streaks();
  private readonly walkers: Vec[] = []; // where each pair of feet last splashed or was first seen
  private readonly spray: { x: number; y: number; vx: number; vy: number; end: number }[] = [];
  private readonly falling: { x: number; y: number; pool: number; start: number; end: number; lift: number; kind: 'leaf' | 'ice' }[] = [];
  private t = 0;
  /** Whether a leaf drops on the water now and then. */
  leaves = true;
  private next = { leaf: 0.4, fish: 1.2 };
  private last?: Vec;

  constructor(private readonly grid: IsoGrid) {
    this.curtains = curtainsOf(grid);
    this.pools = waterPools(grid);
    grid.tiles.forEach((t, i) => {
      const x = i % grid.w, y = Math.floor(i / grid.w), p = project((x + 0.5) * TILE, (y + 0.5) * TILE, t.h * STEP);
      if (t.water) this.water.push({ ...p, pool: this.pools[i], z: t.h * STEP, open: !tileAt(grid, x + 1, y + 1) || tileAt(grid, x + 1, y + 1)!.h <= t.h });
    });
  }

  /** Something that hits the water at a spot of the level, at height z. */
  ice = (pos: Vec, z: number) => {
    const h = exposedWater(this.grid, pos.x, pos.y);
    if (h === undefined || z < h) return;
    const pool = this.pools[Math.floor(pos.y / TILE) * this.grid.w + Math.floor(pos.x / TILE)], p = project(pos.x, pos.y, h);
    if (z === h) this.rings.add(p.x, p.y, pool, 'ice', this.t);
    else this.drop(p, pool, 'ice', z - h);
  };
  private drop(p: Vec, pool: number, kind: 'leaf' | 'ice', lift: number) {
    if (this.falling.length < 14) this.falling.push({ x: p.x, y: p.y, pool, kind, lift, start: this.t, end: this.t + (kind === 'leaf' ? 1.55 : Math.sqrt(lift / 150)) });
  }

  /** A leaf that blew off a tree and came down on the water. In projected px. */
  leafOn = (p: Vec, tile: number) => this.rings.add(p.x, p.y, this.pools[tile], 'leaf', this.t);

  /** Feet that may be in a puddle: every stride there makes a ring and throws up a few drops. */
  wade(pos: Vec, z: number, basins: Basins, pool: number) {
    let mine = this.walkers.find((w) => Math.hypot(w.x - pos.x, w.y - pos.y) < SAME);
    if (!mine) { this.walkers.push({ ...pos }); if (this.walkers.length > 16) this.walkers.shift(); return; }
    if (Math.hypot(mine.x - pos.x, mine.y - pos.y) < STRIDE) return;
    (mine.x = pos.x), (mine.y = pos.y);
    if (!inPuddle(basins, pos, pool)) return;
    const p = project(pos.x, pos.y, z);
    this.rings.add(p.x, p.y, 1, 'step', this.t);
    for (let i = 0; i < 5; i++) this.spray.push({ x: p.x + i * 2 - 4, y: p.y, vx: (i - 2) * 9 + Math.random() * 6 - 3, vy: -26 - Math.random() * 22, end: this.t + 0.3 + Math.random() * 0.12 });
  }

  /** What there is to draw now, for the part of the level in view. */
  step(dt: number, view: View, rain: number, wind: WindVec, lamps: readonly PoolOfLight[] = []): Dot[] {
    const t = (this.t += dt), out: Dot[] = [], near = this.water.filter((w) => w.x > view.x && w.x < view.x + view.w && w.y > view.y && w.y < view.y + view.h);
    const somewhere = () => { const w = near[Math.floor(Math.random() * near.length)]; return { ...w, x: w.x + Math.random() * 14 - 7, y: w.y + Math.random() * 6 - 3 }; };
    if (near.length) {
      if (t >= this.next.fish) { const w = somewhere(); this.rings.add(w.x, w.y, w.pool, 'fish', t), (this.next.fish = t + 5 + Math.random() * 5); }
      if (t >= this.next.leaf) { const w = somewhere(); if (w.open && this.leaves) this.drop(w, w.pool, 'leaf', 27); this.next.leaf = t + 3 + Math.random() * 4; }
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const d = this.falling[i], k = (t - d.start) / (d.end - d.start);
      if (k >= 1) { this.rings.add(d.x, d.y, d.pool, d.kind, t), this.falling.splice(i, 1); continue; }
      const sway = d.kind === 'leaf' ? Math.sin(t * 12) * 5 * (1 - k) : 0;
      out.push({ x: d.x + sway, y: d.y - d.lift * (1 - (d.kind === 'ice' ? k * k : k)), w: d.kind === 'leaf' ? 2 : 1, h: 1, c: d.kind === 'leaf' ? LEAF : RAIN, a: 0.9 });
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
    for (const s of this.fall(box, rain, wind.x, dt, view.x - (this.last?.x ?? view.x), view.y - (this.last?.y ?? view.y))) {
      let shine = 0;
      for (const l of lit) shine = Math.max(shine, l.power * (1 - Math.hypot(s.x - l.x, s.y - l.y + l.height) / (l.reach * 0.6)));
      out.push({ x: s.x, y: s.y, w: s.w, h: s.h, c: shine > 0.12 ? LAMPLIT : RAIN, a: Math.min(0.95, s.a * (1 + Math.max(0, shine))) });
    }
    this.last = { x: view.x, y: view.y };
    return out;
  }
  /** The rings on the water now. */
  ripples(): Ring[] {
    return this.rings.slots.flatMap((s) => { const k = (this.t - s.start) / (s.end - s.start); return s.end > this.t && k >= 0 ? [{ x: s.x, y: s.y, r: 1 + s.radius * k * (2 - k), strength: 0.75 * (1 - k) }] : []; });
  }
}
