// What feet leave in the snow of a Painterly Twilight level that is being played, and the fresh snow that fills it. One number for
// each world px, in squares that are made when someone walks there. The stage (stage.ts) keeps those near the view on the graphics
// card, and the shader presses the snow down by them. No Phaser.

import type { Vec } from '../../movement';
import type { IsoGrid } from '../iso';
import { NONE, snowAt, type Cover } from './cover';
import { noise } from './puddles';

export const TRACK = 512; // px along a side of a square
/** How much of their speed deep snow takes from everyone. */
export const WADE = 0.42;
export const EVEN = 128; // nobody was here. Less: that much more snow than there was. More: pressed down
const FIRM = 78, FURROW = 52, LAID = 120; // how far a foot and a body in deep snow press it, and how much Jonas lays
const STRIDE = 5, FAR = 30; // world px between two prints, and what nobody walks in one go
const FILLS = 70; // s of hard snowfall that a footprint lasts
const PATH = 45; // pressed down this far, it is as good as a path
const NOSE = 24, AHEAD = 5, LONG = 300; // px from which a dog smells a footprint, how many prints on it heads for, and how many are kept
const EVERY = 0.12; // s between two squares that snow falls into, so no frame has more than one

interface Box { x0: number; y0: number; x1: number; y1: number }
export interface TrackSquare { sx: number; sy: number; px: Uint8Array; /** Where anything was changed ever, and since the graphics card last had it. */ used: Box; fresh?: Box; /** How much snow fell since it last fell in here. */ fell: number }
const grown = (b: Box | undefined, x: number, y: number): Box => (b ? { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x + 1), y1: Math.max(b.y1, y + 1) } : { x0: x, y0: y, x1: x + 1, y1: y + 1 });

export class Tracks {
  readonly squares = new Map<number, TrackSquare>();
  /** How hard it snows where the squad is, 0 to 1. */
  snows = 0;
  private readonly last = new WeakMap<object, Vec & { left: boolean }>();
  private wait = 0;
  private turn = 0;
  private fallen = 0; // all that ever fell

  constructor(private readonly grid: IsoGrid, private readonly cover: () => Cover) {}

  square(sx: number, sy: number) { return this.squares.get(sy * 65536 + sx); }

  /** Changes the snow in a round spot. `to`: what a px has now, and how far from the middle it is, 0 to 1. */
  private spot(x: number, y: number, r: number, to: (now: number, far: number, px: number, py: number) => number) {
    const w = this.grid.w * 16, h = this.grid.h * 16;
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + r); i++) {
      const far = Math.hypot(i + 0.5 - x, j + 0.5 - y) / r;
      if (far > 1) continue;
      const sx = Math.floor(i / TRACK), sy = Math.floor(j / TRACK), key = sy * 65536 + sx, u = i - sx * TRACK, v = j - sy * TRACK;
      let s = this.squares.get(key);
      if (!s) this.squares.set(key, (s = { sx, sy, px: new Uint8Array(TRACK * TRACK).fill(EVEN), used: { x0: u, y0: v, x1: u, y1: v }, fell: this.fallen }));
      const k = v * TRACK + u, now = s.px[k], next = Math.max(1, Math.min(255, Math.round(to(now, far, i, j))));
      if (next !== now) (s.px[k] = next), (s.used = grown(s.used, u, v)), (s.fresh = grown(s.fresh, u, v));
    }
  }

  /** How hard it is to walk here, 0 to 1: deep snow that nobody has trodden. */
  heavy(p: Vec): number {
    const pressed = Math.max(0, this.px(p) - EVEN), deep = pressed < PATH ? this.deep(p) : 0;
    return Math.max(0, Math.min(1, (deep - 0.7) / 0.5)) * (1 - pressed / PATH);
  }
  /** The way a dog's nose leads from here along the squad's own footprints, to where they are freshest. Undefined: none that aren't filled with new snow. */
  scent(p: Vec): Vec | undefined {
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const q = this.trail[i];
      if (Math.abs(q.x - p.x) < NOSE && Math.abs(q.y - p.y) < NOSE && this.px(q) > EVEN + 12) return this.trail[Math.min(this.trail.length - 1, i + AHEAD)];
    }
  }
  private px(p: Vec): number { const x = Math.floor(p.x), y = Math.floor(p.y); return this.square(Math.floor(x / TRACK), Math.floor(y / TRACK))?.px[(y % TRACK) * TRACK + (x % TRACK)] ?? EVEN; }
  private readonly trail: Vec[] = []; // the squad's footprints, the last ones last

  /** How deep snow lies here, with what was laid and trodden. 0 or less: none. */
  deep(p: Vec): number {
    const n = this.px(p);
    return snowAt(this.grid, this.cover(), p) + (n < EVEN ? ((EVEN - n) / EVEN) * 1.4 : 0);
  }
  lies(p: Vec) { return this.deep(p) > 0; }

  /** Someone walks here: a footprint each step, and a furrow where the snow is deep. `size`: of the foot, 1 for a person. `ours`: of the squad, so dogs can follow it. */
  walk(who: object, p: Vec, size = 1, ours = false) {
    const was = this.last.get(who);
    if (!was) return void this.last.set(who, { ...p, left: false });
    const dx = p.x - was.x, dy = p.y - was.y, far = Math.hypot(dx, dy);
    if (far < STRIDE) return;
    this.last.set(who, { ...p, left: !was.left });
    if (far > FAR) return; // moved without walking
    const deep = this.deep(p);
    if (deep <= 0) return;
    const press = (r: number, by: number, x: number, y: number) => this.spot(x, y, r, (now, d) => Math.max(now, EVEN + by * Math.min(1, 1.6 * (1.1 - d))));
    if (deep > 0.9) press(5 * size, FURROW, p.x, p.y);
    const side = ((was.left ? 1 : -1) * 1.7 * size) / far;
    const foot = { x: p.x - dy * side, y: p.y + dx * side };
    press(1.9 * size, deep > 0.9 ? FIRM + 36 : FIRM, foot.x, foot.y);
    if (ours) { this.trail.push(foot); if (this.trail.length > 2 * LONG) this.trail.splice(0, LONG); }
  }

  /** Jonas' deep freeze bursts here: fresh snow lies round it, and fills what was trodden. */
  freeze(p: Vec, r: number) { this.spot(p.x, p.y, r, (now, far, x, y) => (far + 0.5 * noise(x / 7, y / 7) < 1 ? Math.min(now, EVEN - LAID * Math.min(1, 2 * (1.15 - far))) : now)); }

  /** New snow falls into the tracks, one square after the other. */
  update(dt: number) {
    this.fallen += (dt * this.snows * EVEN) / FILLS;
    if ((this.wait -= dt) > 0 || !this.snows || !this.squares.size) return;
    this.wait = EVERY;
    const all = [...this.squares.values()], s = all[this.turn++ % all.length], by = Math.floor(this.fallen - s.fell), { x0, y0, x1, y1 } = s.used;
    if (by < 3 || x1 === x0) return;
    s.fell += by;
    for (let y = y0; y < y1; y++) for (let k = y * TRACK + x0, end = y * TRACK + x1; k < end; k++) if (s.px[k] > EVEN) s.px[k] = Math.max(EVEN, s.px[k] - by);
    s.fresh = { ...s.used };
  }
}
/** Whether a level has any snow for feet to walk in. */
export const snowyLevel = (c: Cover, painted: boolean) => painted || c.much > NONE;
