// The fish of a Painterly Twilight level: minnows, perch, trout, char and pike. They hold their place against the current of a river,
// shoot off from whoever comes to the bank and now and then leap. Each kind is drawn once from above and once from the side; what is
// drawn from above is laid along a spine in strips, so it bends and turns any way. painterlyView.ts draws them and drops.ts makes
// their rings. Design: "Fish" in docs/painterly-twilight.md. No Phaser.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project, sortKey, STEP, tileAt, type IsoGrid, type IsoTile } from '../iso';
import { rectAt, tilesIn } from '../near';
import type { LibId } from '../../library/card';
import { flora } from './pack';
import { LYING, SMALL } from './parts';
import type { Quad, View } from './stage';
import { turned } from './turn';

/** `room`: px of the world from its middle to the bank. `shoal`: how many come together. `still`, `runs`: how common it is in a lake and in a river. `pace`: how fast it wanders. `rests`: how often it lies still instead. */
interface Way { room: number; shoal: readonly [number, number]; still: number; runs: number; pace: readonly [number, number]; rests: number; flees: number; leaps?: boolean }
export const FISH = {
  minnow: { room: 9, shoal: [3, 7], still: 4, runs: 3, pace: [8, 20], rests: 0.2, flees: 70 },
  perch: { room: 11, shoal: [2, 3], still: 3, runs: 0, pace: [6, 13], rests: 0.4, flees: 80 },
  trout: { room: 12, shoal: [1, 1], still: 1.5, runs: 4, pace: [9, 18], rests: 0.2, flees: 95, leaps: true },
  char: { room: 13, shoal: [1, 2], still: 2, runs: 1, pace: [9, 16], rests: 0.2, flees: 95, leaps: true },
  pike: { room: 18, shoal: [1, 1], still: 1.2, runs: 0, pace: [4, 8], rests: 0.75, flees: 110 }, // it lurks, and shoots at minnows
} as const satisfies Record<string, Way>;
export type FishKind = keyof typeof FISH;
export const FISH_KINDS = Object.keys(FISH) as FishKind[];
/** Its two pictures in the art library: from above and from the side, side by side, looking to the right. */
export const fishArt = (k: FishKind): LibId => `lib:fish-${k}`;
export const FISH_CELL = { w: 48, h: 24, foot: [24, 12] } as const, FISH_SHEET = { w: 96, h: FISH_CELL.h * FISH_KINDS.length } as const;
/** All of them on one sheet, a row for each kind. */
export function paintFish(ctx: CanvasRenderingContext2D, library: (k: FishKind) => CanvasImageSource | undefined) {
  const { w, h, foot } = FISH_CELL;
  FISH_KINDS.forEach((k, row) => { const a = flora(fishArt(k)), img = library(k); if (img) for (let n = 0; n < 2; n++) ctx.drawImage(img, n * a.w, 0, a.w, a.h, n * w + foot[0] - a.anchor[0], row * h + foot[1] - a.anchor[1], a.w, a.h); });
  // Water lies over those that swim, so it colours them.
  (ctx.globalCompositeOperation = 'source-atop'), (ctx.globalAlpha = 0.3), (ctx.fillStyle = '#13638d'), ctx.fillRect(0, 0, w, FISH_SHEET.h);
}
/** One to draw, without the sheet it is on. */
export type FishQuad = Omit<Quad, 'tex'>;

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
interface One extends Vec { z: number; kind: FishKind; long: number; dir: number; want: number; speed: number; pace: number; turn: number; beat: number; next: number; own: number; show: number; fear: number; gone: boolean; lead?: One; off: Vec; air: number }

const MOST = 16, LARGE = 7, EACH = 8; // fish at a time, others than minnows among them, and tiles of water for each fish
const TRIES = 8; // spots it looks at for one that has room
const RUNNING = 0.2; // from here on water is a river to them
const RING = 60, GONE = 110; // px round the view where fish swim too, and where nobody misses them
const SHY = 1.9, RUNS = 1.7, CLEAR = 3.5; // tiles: this near they flee, from further off when someone runs; none comes up nearer than CLEAR
const LEAP = { s: 0.8, far: 26, high: 17 }, LEAPS = [18, 45] as const, RISES = [5, 10] as const;
const SUNK = 0.86; // how much of it the water lets through
const HUNTS = 45, MEAL = [12, 30] as const; // px: how near a minnow has to be for a pike, and s between two hunts

/** Water that has frozen over (syncGate): the squad walks on it, and the fish swim under it. */
const iced = (t?: IsoTile) => !!t && !t.water && t.ground === 'water';
const openAt = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE)); return !!t?.water && !t.ice; };
/** Whether there is water of that height, under ice or not, `r` px every way. */
export function roomy(g: IsoGrid, x: number, y: number, z: number, r: number): boolean {
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const t = tileAt(g, Math.floor((x + i * r) / TILE), Math.floor((y + j * r) / TILE)); if (!t || t.ice || !(t.water || iced(t)) || t.h * STEP !== z) return false; }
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
  private meal = 6; // s until the pike hunts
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
      tilesIn(grid, rectAt(a.view, RING), (x, y) => { const k = y * grid.w + x; if (grid.tiles[k].water && !grid.tiles[k].ice) this.water.push(k); });
    }
    const most = Math.min(MOST, Math.ceil(this.water.length / EACH));
    if (!this.began) { this.began = this.t > 0.5; for (let i = 0; i < 40 && live.length < most; i++) this.come(a, most, true); }
    else if (live.length < most && (this.more -= dt) < 0) (this.more = (live.length * 2 < most ? 0.2 : 0.8) + 0.5 * this.random()), this.come(a, most);
    for (let i = live.length - 1; i >= 0; i--) if (!this.swim(live[i], dt, a)) live.splice(i, 1);
    const calm = live.filter((f) => f.show === 1 && !f.gone && f.fear <= 0 && f.air < 0 && this.seen(f, a.view, 0));
    if ((this.rise -= dt) < 0 && calm.length) { const f = calm[Math.floor(this.random() * calm.length)], x = f.x + (Math.cos(f.dir) * f.long) / 2, y = f.y + (Math.sin(f.dir) * f.long) / 2; if (openAt(grid, x, y)) (this.rise = this.between(RISES)), this.rises.push({ x, y, z: f.z, big: false }); } // at its mouth
    if ((this.leap -= dt) < 0) {
      const f = calm.find((o) => (FISH[o.kind] as Way).leaps && [0, 0.5, 1].every((k) => openAt(grid, o.x + Math.cos(o.dir) * LEAP.far * k, o.y + Math.sin(o.dir) * LEAP.far * k)) && [0.5, 1].every((k) => roomy(grid, o.x + Math.cos(o.dir) * LEAP.far * k, o.y + Math.sin(o.dir) * LEAP.far * k, o.z, FISH[o.kind].room)));
      if (f) (this.leap = this.between(LEAPS)), (f.air = 0), this.rises.push({ x: f.x, y: f.y, z: f.z, big: true });
    }
    return this.rises;
  }

  /** Something hits the water there: they shoot off. */
  scare(at: Vec, far = 3 * TILE, but?: Vec) { for (const f of this.live) if (f !== but && Math.hypot(f.x - at.x, f.y - at.y) < far) this.flee(f, at); }
  private flee(f: One, from: Vec) {
    if (f.air >= 0) return;
    f.want = Math.atan2(f.y - from.y, f.x - from.x);
    if (f.fear <= 0) (f.want += this.random() - 0.5), (f.gone ||= f.kind !== 'minnow' && this.random() < 0.6); // most of the larger ones go down into the deep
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
  private pick(runs: boolean): FishKind {
    const share = FISH_KINDS.map((k): number => this.live.filter((f) => (f.kind === 'minnow') === (k === 'minnow')).length >= (k === 'minnow' ? MOST - LARGE : LARGE) || (k === 'pike' && this.live.some((f) => f.kind === k)) ? 0 : FISH[k][runs ? 'runs' : 'still']);
    let n = this.random() * share.reduce((a, b) => a + b, 0);
    return FISH_KINDS.find((_, i) => (n -= share[i]) < 0) ?? 'minnow';
  }
  /** One more, or a shoal. It comes up from the deep where someone would see it. */
  private come(a: FishAround, most: number, start = false) {
    const { grid, live, random } = this, any = this.place(a, FISH.minnow.room), runs = (p: Vec) => { const flow = a.current?.(p.x, p.y); return !!flow && Math.hypot(flow.x, flow.y) > RUNNING; }, kind = any && this.pick(runs(any));
    if (!kind) return;
    const { room, shoal } = FISH[kind], at = kind === 'minnow' ? any : this.place(a, room); // looked for once more, as it needs more room
    if (!at || runs(at) !== runs(any)) return;
    const { x, y, z } = at, dir = random() * Math.PI * 2, [l, , r] = flora(fishArt(kind)).bounds, long = (r - l) / Math.SQRT2;
    let lead: One | undefined;
    for (let i = Math.min(most - live.length, Math.floor(this.between([shoal[0], shoal[1] + 1]))); i > 0; i--) {
      const off = lead ? { x: (random() - 0.5) * (18 + 2 * long), y: (random() - 0.5) * (18 + 2 * long) } : { x: 0, y: 0 }, at = roomy(grid, x + off.x, y + off.y, z, room) ? { x: x + off.x, y: y + off.y } : { x, y };
      const f: One = { ...at, z, kind, long, dir, want: dir, speed: 0, pace: 8, turn: 0, beat: random() * 9, next: random() * 3, own: random(), show: 0, fear: 0, gone: false, lead, off, air: -1 };
      if (start || !this.seen(f, a.view, 12)) f.show = 1;
      live.push(f), (lead ??= f);
    }
  }

  private swim(f: One, dt: number, a: FishAround): boolean {
    const { grid, random } = this, { room, flees, rests, pace: wanders } = FISH[f.kind];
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
    if (afraid) pace = flees;
    else if (fast > RUNNING) (f.want = Math.atan2(-flow!.y, -flow!.x) + 0.3 * Math.sin(this.t * 0.6 + f.own * 40)), (pace = 6 * Math.sin(this.t * (0.3 + 0.2 * f.own) + f.own * 60)); // it holds its place, a little on and a little back
    else if (lead) { const x = lead.x + f.off.x - f.x, y = lead.y + f.off.y - f.y, far = Math.hypot(x, y); (f.want = far > 7 ? Math.atan2(y, x) : lead.dir), (pace = Math.min(40, Math.abs(lead.speed) + far * 0.7)); }
    else {
      if ((f.next -= dt) < 0) (f.next = 1.5 + 4 * random()), (f.want = f.dir + (random() - 0.5) * 2.4), (f.pace = random() < rests ? 1 : this.between(wanders));
      pace = f.pace;
      if (f.kind === 'pike' && f.show === 1 && (this.meal -= dt) < 0) {
        const prey = this.live.find((o) => o.kind === 'minnow' && Math.hypot(o.x - f.x, o.y - f.y) < HUNTS);
        if (prey) (this.meal = this.between(MEAL)), (f.want = Math.atan2(prey.y - f.y, prey.x - f.x)), (f.next = 0.7), (f.pace = pace = 90), this.scare(f, HUNTS, f);
      }
    }
    // Round the bank, by the side that is nearest to where it wants to go.
    if (pace > 0) {
      const ahead = room + 4 + Math.abs(f.speed) * 0.25, free = (way: number) => roomy(grid, f.x + Math.cos(way) * ahead, f.y + Math.sin(way) * ahead, f.z, room);
      if (!free(f.want)) { const side = turnTo(f.dir, f.want) < 0 ? -1 : 1, way = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI].find((d) => free(f.want + d * side)); if (way !== undefined) f.want += way * side; else pace = 2; }
    }
    const off = turnTo(f.dir, f.want), most = (dt * (afraid ? 11 : 2.4) * 20) / (12 + f.long), d = Math.max(-most, Math.min(most, off));
    (f.dir += d), (f.turn += (d / dt - f.turn) * Math.min(1, dt * 6)), (f.speed += (pace - f.speed) * Math.min(1, dt * (afraid ? 12 : 1.8)));
    f.beat += dt * (3.5 + Math.abs(f.speed) * 0.22 + 8 * fast);
    const x = f.x + Math.cos(f.dir) * f.speed * dt, y = f.y + Math.sin(f.dir) * f.speed * dt;
    if (roomy(grid, x, y, f.z, room - 1)) (f.x = x), (f.y = y);
    else f.speed *= 0.5;
    return true;
  }

  /** What there is to draw, and how deep each is. */
  drawn(view: View): { quad: FishQuad; key: number }[] {
    const out: { quad: FishQuad; key: number }[] = [];
    for (const f of this.live) {
      if (!this.seen(f, view, 40) || !f.show) continue;
      if (f.air >= 0) { out.push({ quad: leaping(f), key: sortKey(f.x, f.y, f.z + 0.6) }); continue; }
      const key = keyAt(this.grid, f), strips = swimming(f);
      strips.forEach((quad, i) => { const on = (0.5 - (i + 0.5) / strips.length) * f.long; out.push({ quad, key: Math.min(key, underIce(this.grid, f.x + Math.cos(f.dir) * on, f.y + Math.sin(f.dir) * on, f.z)) }); });
    }
    return out;
  }
  /** Those in the air, for what the water mirrors. */
  over(view: View): FishQuad[] { return this.live.filter((f) => f.air >= 0 && this.seen(f, view, 0)).map(leaping); }
}

const cut = (kind: FishKind, from: number, wide: number): Pick<Quad, 'u0' | 'v0' | 'u1' | 'v1' | 'w' | 'h'> => { const v = FISH_KINDS.indexOf(kind) * FISH_CELL.h; return { u0: from / FISH_SHEET.w, v0: v / FISH_SHEET.h, u1: (from + wide) / FISH_SHEET.w, v1: (v + FISH_CELL.h) / FISH_SHEET.h, w: wide, h: FISH_CELL.h }; };
const STRIP = 5; // px of the picture that stay straight
/** The picture from above, strip by strip from the nose to the tail, each turned as its part of the spine is. */
export function swimming({ x, y, z, dir, kind, beat, turn, show }: Pick<One, 'x' | 'y' | 'z' | 'dir' | 'kind' | 'beat' | 'turn' | 'show'>): FishQuad[] {
  const [l, , r] = flora(fishArt(kind)).bounds, long = r - l, p = project(x, y, z), way = project(Math.cos(dir), Math.sin(dir)), size = Math.hypot(way.x, way.y), short = 0.4 + (0.6 * size) / Math.SQRT2; // towards us or away it looks shorter
  const ahead = { x: way.x / size, y: way.y / size }, bend = Math.max(-1, Math.min(1, turn * 0.35)), n = Math.ceil(long / STRIP), out: FishQuad[] = [];
  const spine = (t: number) => { const on = (0.5 - t) * long * short, across = long * (0.11 * (0.12 + t * t) * Math.sin(beat - t * 3.6) + 0.22 * bend * (t * t - 0.25)); return { x: Math.round(p.x) + ahead.x * on - ahead.y * across, y: Math.round(p.y) + ahead.y * on + ahead.x * across }; };
  for (let i = 0, a = spine(0); i < n; i++) {
    const right = r - (long * i) / n, wide = long / n, over = i < n - 1 ? 1 : 0, b = spine((i + 1) / n), far = Math.hypot(a.x - b.x, a.y - b.y), k = far / wide;
    // It reaches a px under the next one, so no gap opens where the spine bends.
    out.push({ ...cut(kind, right - wide - over, wide + over), ox: wide + over, oy: FISH_CELL.foot[1] + 0.5, ...a, z, scale: k, sy: 1 / k, turn: (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI || 0.01, exact: true, alpha: SUNK * show, takes: 'stands' });
    a = b;
  }
  return out;
}
/** The picture from the side, along the bow it leaps in. It stands on the water under it, which mirrors it. */
function leaping({ x, y, z, dir, kind, air }: One): FishQuad {
  const k = air / LEAP.s, p = project(x, y, z), way = project(Math.cos(dir), Math.sin(dir)), up = 4 * k * (1 - k) * LEAP.high, flip = way.x < 0, across = Math.max(0.5, Math.abs(way.x));
  const turn = Math.max(-60, Math.min(60, (Math.atan2((-4 * (1 - 2 * k) * LEAP.high) / LEAP.far, across) * 180) / Math.PI)) * (flip ? -1 : 1), [a, b] = turned([0, -up], -turn);
  return { ...cut(kind, FISH_CELL.w, FISH_CELL.w), ox: FISH_CELL.foot[0] - a, oy: FISH_CELL.foot[1] - b, x: Math.round(p.x), y: Math.round(p.y), z, flip, turn: turn || 0.01, takes: 'stands' };
}

/** A part of a fish at or beside ice: over the water there, under the ice (`floorDepth` in painterlyView.ts). Infinity where there is none. */
function underIce(g: IsoGrid, x: number, y: number, z: number): number {
  let key = Infinity;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const tx = Math.floor((x + i * 5) / TILE), ty = Math.floor((y + j * 5) / TILE); if (iced(tileAt(g, tx, ty))) key = Math.min(key, z ? sortKey((tx + 0.5) * TILE, (ty + 0.5) * TILE, z - STEP) + 0.01 : 2 * SMALL - 1); }
  return key;
}
/** On the water, under all that floats there. A long one lies over two tiles. */
function keyAt(g: IsoGrid, { x, y, z, dir, long }: One): number {
  if (!z) return LYING - 1;
  let key = -Infinity;
  for (const s of [long / 2, -long / 2]) { const tx = Math.floor((x + Math.cos(dir) * s) / TILE), ty = Math.floor((y + Math.sin(dir) * s) / TILE), t = tileAt(g, tx, ty); if ((t?.water || iced(t)) && t!.h * STEP === z) key = Math.max(key, sortKey((tx + 0.5) * TILE, (ty + 0.5) * TILE, z - STEP) + 0.4); }
  return key;
}
