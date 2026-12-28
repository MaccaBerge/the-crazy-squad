// The fish of a Painterly Twilight level: shoals of small ones, and trout that swim alone, hold their place against the current of
// a river, shoot off from whoever comes to the bank and now and then leap. Their bodies are worked out px by px, so they bend and
// turn any way. painterlyView.ts draws them and drops.ts makes their rings. Design: "Fish" in docs/painterly-twilight.md. No Phaser.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project, sortKey, STEP, tileAt, type IsoGrid } from '../iso';
import { rectAt, tilesIn } from '../near';
import type { LeafDot } from './leaves';
import { nearest } from './moment';
import { LYING } from './parts';
import type { Dot, View } from './stage';

export interface FishAround {
  view: View;
  squad: Vec; // in world px, as the dogs
  running: boolean;
  dogs: readonly Vec[];
  /** Which way the water runs there and how fast, 0 to 1. Nothing where it stands still. */
  current?: (x: number, y: number) => Vec | undefined;
}
/** Something of a fish meets the surface, at a spot of the world. `big`: it leaps out or falls back. */
export interface Rise extends Vec { z: number; big: boolean }
interface One extends Vec { z: number; kind: 'fry' | 'trout'; long: number; dir: number; want: number; speed: number; pace: number; turn: number; beat: number; next: number; own: number; show: number; fear: number; gone: boolean; lead?: One; off: Vec; air: number }

const MOST = 16, TROUT = 6, EACH = 8; // fish at a time, trout among them, and tiles of water for each fish
const TRIES = 8; // spots it looks at for one that has room
const RING = 60, GONE = 110; // px round the view where fish swim too, and where nobody misses them
const ROOM = { fry: 6, trout: 10 } as const; // px of the world to the bank
const SHY = 1.9, RUNS = 1.7, CLEAR = 3.5; // tiles: this near they flee, from further off when someone runs; none comes up nearer than CLEAR
const LEAP = { s: 0.8, far: 26, high: 17 }, LEAPS = [18, 45] as const, RISES = [5, 10] as const;
const DARK = nearest(0x03102e), BACK = nearest(0x13638d), SILVER = nearest(0x5c639e), BELLY = nearest(0x9dacd2);

/** Whether there is water of that height, `r` px every way. */
export function roomy(g: IsoGrid, x: number, y: number, z: number, r: number): boolean {
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const t = tileAt(g, Math.floor((x + i * r) / TILE), Math.floor((y + j * r) / TILE)); if (!t?.water || t.h * STEP !== z) return false; }
  return true;
}
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const tiles = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y) / TILE;

export class Fish {
  private readonly live: One[] = [];
  private t = 0;
  private look = 0; // s until it looks again where there is water in view
  private water: number[] = [];
  private began = false; // it fills the water at once until the camera has found its place
  private more = 0;
  private leap: number;
  private rise: number;
  private rises: Rise[] = [];

  constructor(private readonly grid: IsoGrid, private readonly random: () => number = Math.random) { (this.leap = this.between(LEAPS)), (this.rise = this.between(RISES)); }
  get all(): readonly Readonly<One>[] { return this.live; }
  private between([a, b]: readonly [number, number]) { return a + (b - a) * this.random(); }

  /** Lets time go by, and tells where the surface is broken. */
  step(dt: number, a: FishAround): Rise[] {
    this.rises = [];
    if (!(dt > 0)) return this.rises;
    const { grid, live } = this;
    this.t += dt;
    if ((this.look -= dt) <= 0) {
      (this.look = 1), (this.water = []);
      tilesIn(grid, rectAt(a.view, RING), (x, y) => { const k = y * grid.w + x; if (grid.tiles[k].water) this.water.push(k); });
    }
    const most = Math.min(MOST, Math.ceil(this.water.length / EACH));
    if (!this.began) { this.began = this.t > 0.5; for (let i = 0; i < 40 && live.length < most; i++) this.come(a, most, true); }
    else if (live.length < most && (this.more -= dt) < 0) (this.more = (live.length * 2 < most ? 0.2 : 0.8) + 0.5 * this.random()), this.come(a, most);
    for (let i = live.length - 1; i >= 0; i--) if (!this.swim(live[i], dt, a)) live.splice(i, 1);
    const calm = live.filter((f) => f.show === 1 && !f.gone && f.fear <= 0 && f.air < 0 && this.seen(f, a.view, 0));
    if ((this.rise -= dt) < 0 && calm.length) { const f = calm[Math.floor(this.random() * calm.length)]; (this.rise = this.between(RISES)), this.rises.push({ x: f.x, y: f.y, z: f.z, big: false }); }
    if ((this.leap -= dt) < 0) {
      const f = calm.find((o) => o.kind === 'trout' && [0.5, 1].every((k) => roomy(grid, o.x + Math.cos(o.dir) * LEAP.far * k, o.y + Math.sin(o.dir) * LEAP.far * k, o.z, ROOM.trout)));
      if (f) (this.leap = this.between(LEAPS)), (f.air = 0), this.rises.push({ x: f.x, y: f.y, z: f.z, big: true });
    }
    return this.rises;
  }

  /** Something hits the water there: they shoot off. */
  scare(at: Vec, far = 3 * TILE) { for (const f of this.live) if (Math.hypot(f.x - at.x, f.y - at.y) < far) this.flee(f, at); }
  private flee(f: One, from: Vec) {
    if (f.air >= 0) return;
    f.want = Math.atan2(f.y - from.y, f.x - from.x);
    if (f.fear <= 0) (f.want += this.random() - 0.5), (f.gone ||= f.kind === 'trout' && this.random() < 0.6); // most trout go down into the deep
    f.fear = 0.9;
  }

  private seen(f: One, v: View, more: number) { const p = project(f.x, f.y, f.z); return p.x > v.x - more && p.x < v.x + v.w + more && p.y > v.y - more && p.y < v.y + v.h + more; }

  /** Somewhere with room, away from everyone. Much of a narrow river is too near its banks, so it looks a few times. */
  private place(a: FishAround, room: number): (Vec & { z: number }) | undefined {
    const { grid, random, water } = this;
    for (let i = 0; i < TRIES && water.length; i++) {
      const k = water[Math.floor(random() * water.length)], x = ((k % grid.w) + random()) * TILE, y = (Math.floor(k / grid.w) + random()) * TILE, z = grid.tiles[k].h * STEP;
      if (roomy(grid, x, y, z, room) && ![a.squad, ...a.dogs].some((d) => tiles(d, { x, y }) < CLEAR)) return { x, y, z };
    }
  }
  /** One more trout, or a shoal. It comes up from the deep where someone would see it. */
  private come(a: FishAround, most: number, start = false) {
    const { grid, live, random } = this, kind = random() < 0.6 && live.filter((f) => f.kind === 'trout').length < TROUT ? 'trout' : 'fry', at = this.place(a, ROOM[kind]);
    if (!at) return;
    const { x, y, z } = at, big = kind === 'trout', dir = random() * Math.PI * 2;
    let lead: One | undefined;
    for (let i = big ? 1 : Math.min(most - live.length, 3 + Math.floor(random() * 4)); i > 0; i--) {
      const off = lead ? { x: (random() - 0.5) * 26, y: (random() - 0.5) * 26 } : { x: 0, y: 0 }, at = roomy(grid, x + off.x, y + off.y, z, ROOM[kind]) ? { x: x + off.x, y: y + off.y } : { x, y };
      const f: One = { ...at, z, kind, long: big ? 16 + 6 * random() : 6 + 2 * random(), dir, want: dir, speed: 0, pace: 8, turn: 0, beat: random() * 9, next: random() * 3, own: random(), show: 0, fear: 0, gone: false, lead, off, air: -1 };
      if (start || !this.seen(f, a.view, 12)) f.show = 1;
      live.push(f), (lead ??= f);
    }
  }

  private swim(f: One, dt: number, a: FishAround): boolean {
    const { grid, random } = this, room = ROOM[f.kind];
    f.show = Math.max(0, Math.min(1, f.show + dt * (f.gone ? -1.1 : 0.7)));
    if ((f.gone && !f.show) || !this.seen(f, a.view, GONE)) return false;
    if (f.air >= 0) {
      const d = Math.min(dt, LEAP.s - f.air);
      (f.x += (Math.cos(f.dir) * LEAP.far * d) / LEAP.s), (f.y += (Math.sin(f.dir) * LEAP.far * d) / LEAP.s);
      if ((f.air += dt) >= LEAP.s) (f.air = -1), (f.speed = 30), this.rises.push({ x: f.x, y: f.y, z: f.z, big: true });
      return true;
    }
    const near = SHY * (a.running ? RUNS : 1);
    if (tiles(f, a.squad) < near) this.flee(f, a.squad);
    for (const d of a.dogs) if (tiles(f, d) < SHY * RUNS) this.flee(f, d);
    f.fear -= dt;
    const afraid = f.fear > 0, flow = a.current?.(f.x, f.y), fast = flow ? Math.hypot(flow.x, flow.y) : 0, lead = f.lead && !f.lead.gone && this.live.includes(f.lead) ? f.lead : undefined;
    if (!lead) f.lead = undefined;
    let pace: number;
    if (afraid) pace = f.kind === 'trout' ? 95 : 70;
    else if (fast > 0.2) (f.want = Math.atan2(-flow!.y, -flow!.x) + 0.3 * Math.sin(this.t * 0.6 + f.own * 40)), (pace = 6 * Math.sin(this.t * (0.3 + 0.2 * f.own) + f.own * 60)); // it holds its place, a little on and a little back
    else if (lead) { const x = lead.x + f.off.x - f.x, y = lead.y + f.off.y - f.y, far = Math.hypot(x, y); (f.want = far > 7 ? Math.atan2(y, x) : lead.dir), (pace = Math.min(40, Math.abs(lead.speed) + far * 0.7)); }
    else {
      if ((f.next -= dt) < 0) (f.next = 1.5 + 4 * random()), (f.want = f.dir + (random() - 0.5) * 2.4), (f.pace = random() < 0.3 ? 2 : f.kind === 'trout' ? 9 + 9 * random() : 8 + 12 * random());
      pace = f.pace;
    }
    // Round the bank, by the side that is nearest to where it wants to go.
    if (pace > 0) {
      const ahead = room + 4 + Math.abs(f.speed) * 0.25, free = (way: number) => roomy(grid, f.x + Math.cos(way) * ahead, f.y + Math.sin(way) * ahead, f.z, room);
      if (!free(f.want)) { const side = turnTo(f.dir, f.want) < 0 ? -1 : 1, way = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI].find((d) => free(f.want + d * side)); if (way !== undefined) f.want += way * side; else pace = 2; }
    }
    const off = turnTo(f.dir, f.want), most = dt * (afraid ? 11 : 2.4), d = Math.max(-most, Math.min(most, off));
    (f.dir += d), (f.turn += (d / dt - f.turn) * Math.min(1, dt * 6)), (f.speed += (pace - f.speed) * Math.min(1, dt * (afraid ? 12 : 1.8)));
    f.beat += dt * (3.5 + Math.abs(f.speed) * 0.22 + 8 * fast);
    const x = f.x + Math.cos(f.dir) * f.speed * dt, y = f.y + Math.sin(f.dir) * f.speed * dt;
    if (roomy(grid, x, y, f.z, room - 1)) (f.x = x), (f.y = y);
    else f.speed *= 0.5;
    return true;
  }

  /** What there is to draw. */
  drawn(view: View): LeafDot[] {
    const out: LeafDot[] = [];
    for (const f of this.live) {
      if (!this.seen(f, view, 40) || !f.show) continue;
      if (f.air >= 0) { for (const dot of this.leaping(f)) out.push({ dot, key: sortKey(f.x, f.y, f.z + 0.6) }); continue; }
      const key = keyAt(this.grid, f), p = project(f.x, f.y, f.z), a = 0.92 * f.show, way = project(Math.cos(f.dir), Math.sin(f.dir));
      const body = shape(way, f.long, Math.sin(f.beat), Math.cos(f.beat), Math.max(-1, Math.min(1, f.turn * 0.35)), f.kind === 'trout' ? 1.7 : 0.9);
      for (const r of body) out.push({ dot: { x: Math.round(p.x) + r.x, y: Math.round(p.y) + r.y, w: r.w, h: 1, c: r.lit ? BACK : DARK, a }, key }); // nearly solid: seen through, the lines of light on the water turn purple in the Squad 64 colours
    }
    return out;
  }
  private leaping(f: One): Dot[] {
    const k = f.air / LEAP.s, p = project(f.x, f.y, f.z), way = project(Math.cos(f.dir), Math.sin(f.dir)), up = 4 * k * (1 - k) * LEAP.high, steep = (4 * (1 - 2 * k) * LEAP.high) / LEAP.far;
    return shape({ x: way.x, y: way.y - steep }, f.long / Math.hypot(1, steep * 0.7), Math.sin(f.air * 22), Math.cos(f.air * 22), 0, 1.9).map((r) => ({ x: Math.round(p.x) + r.x, y: Math.round(p.y - up) + r.y, w: r.w, h: 1, c: r.lit ? BELLY : SILVER, a: 1 }));
  }
  /** Those in the air, for what the water mirrors. */
  over(view: View): { dot: Dot; foot: number; z: number }[] {
    return this.live.flatMap((f) => { if (f.air < 0 || !this.seen(f, view, 0)) return []; const foot = Math.round(project(f.x, f.y, f.z).y); return this.leaping(f).filter((dot) => dot.y < foot).map((dot) => ({ dot, foot, z: f.z })); });
  }
}

/** On the water, under all that floats there. A long one lies over two tiles. */
function keyAt(g: IsoGrid, { x, y, z, dir, long }: One): number {
  if (!z) return LYING - 1;
  let key = -Infinity;
  for (const s of [0, -long]) { const tx = Math.floor((x + Math.cos(dir) * s) / TILE), ty = Math.floor((y + Math.sin(dir) * s) / TILE), t = tileAt(g, tx, ty); if (t?.water && t.h * STEP === z) key = Math.max(key, sortKey((tx + 0.5) * TILE, (ty + 0.5) * TILE, z - STEP) + 0.4); }
  return key;
}

const N = 64, MID = N / 2, sheet = new Uint8Array(N * N);
/**
 * A fish seen from above, as rows of px from its head. `way`: where one px of the world ahead lies on the screen. `sin`, `cos`: where
 * its tail is in a beat. `bend`: how it turns, -1 to 1. `half`: px from its spine to its side. `lit`: along its back.
 */
export function shape(way: Vec, long: number, sin: number, cos: number, bend: number, half: number): { x: number; y: number; w: number; lit: boolean }[] {
  const size = Math.hypot(way.x, way.y) || 1, side = { x: -way.y / size, y: way.x / size }, steps = Math.ceil(long * 2.2), put = (x: number, y: number, v: number) => { const i = Math.floor(x + MID), j = Math.floor(y + MID); if (i > 0 && j > 0 && i < N - 1 && j < N && (v > 1 || !sheet[j * N + i])) (sheet[j * N + i] = v), (top = Math.min(top, j)), (low = Math.max(low, j)); };
  let top = N, low = -1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, s = t * long, wave = sin * Math.cos(t * 3.6) - cos * Math.sin(t * 3.6), across = long * (0.13 * (0.12 + t * t) * wave + 0.28 * bend * t * t);
    const x = 0.5 - way.x * s + side.x * across, y = 0.5 - way.y * s + side.y * across;
    const wide = t < 0.8 ? half * Math.sqrt(Math.max(0.04, Math.sin(Math.PI * Math.min(1, (t * 1.2 + 0.1) ** 0.8)))) : half * (t - 0.74) * 4.2;
    for (let k = -wide; k <= wide + 0.01; k += 0.5) put(x + side.x * k, y + side.y * k, 1);
    if (half > 1 && t > 0.14 && t < 0.6) put(x, y, 2);
  }
  const out: { x: number; y: number; w: number; lit: boolean }[] = [];
  for (let j = top; j <= low; j++) for (let i = 0; i < N; i++) {
    const v = sheet[j * N + i];
    if (!v) continue;
    let w = 1;
    while (sheet[j * N + i + w] === v) w++;
    out.push({ x: i - MID, y: j - MID, w, lit: v === 2 }), sheet.fill(0, j * N + i, j * N + i + w), (i += w - 1);
  }
  return out;
}
