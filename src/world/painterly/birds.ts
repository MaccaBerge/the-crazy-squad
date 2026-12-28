// The birds of a Painterly Twilight level: they sit in the trees and on the ground near the view, sing from where they are,
// fall silent as danger comes near, and fly off from it. It only says where each is and what it sings; painterlyView.ts draws
// and plays it. Design: "Birds" in docs/painterly-twilight.md. No Phaser.

import type { Vec } from '../../movement';
import { TILE } from '../constants';
import { project } from '../iso';
import type { Rect } from '../near';
import type { LibId } from '../../library/card';

/** `by`: how willing it is to be about when it is so dark, 0 to 1. `ground`: how often it goes down to the ground. `rest`: s between two songs. `long`: s with its beak open. */
interface Way { by: (night: number) => number; ground: number; rest: readonly [number, number]; long: number; speed: number; flap: number }
const day = (night: number) => Math.max(0, 1 - night * 1.6);
export const BIRDS = {
  robin: { by: day, ground: 0.35, rest: [7, 18], long: 1.5, speed: 120, flap: 16 },
  blackbird: { by: (night) => Math.max(0, 1 - night * 1.2), ground: 0.5, rest: [8, 20], long: 1.6, speed: 130, flap: 13 }, // the last to stop in the evening
  crow: { by: (night) => 0.5 * day(night), ground: 0.25, rest: [14, 35], long: 0.9, speed: 140, flap: 8 },
  owl: { by: (night) => Math.max(0, night - 0.25) * 0.8, ground: 0, rest: [16, 38], long: 1.7, speed: 105, flap: 6 },
} as const satisfies Record<string, Way>;
export type BirdKind = keyof typeof BIRDS;
export const BIRD_KINDS = Object.keys(BIRDS) as BirdKind[];
/** Its pictures, once they are in the art library: eight side by side, in the order of `POSE`. */
export const birdArt = (k: BirdKind): LibId => `lib:bird-${k}`;
export const POSE = { sits: 0, looks: 1, sings: 2, pecks: 3, flies: 4 } as const, POSES = 8;

/** A place to sit. `x`, `y`: the foot of what it is on, in projected px; `up`: px above that. `of`: what it sits on. */
export interface Perch extends Vec { up: number; key: number; root: Vec; of?: object; /** Px that the wind moves it to the right now. */ sway?: () => number; /** How much of it shows. */ alpha?: () => number }
export interface Around {
  view: Rect;
  night: number;
  rough: number; // rain and storm, 0 to 1: birds stay away
  hush: number; // how quiet the animals have gone (audio/mood.ts)
  squad: Vec; // in world px, as the dogs
  running: boolean;
  dogs: readonly Vec[];
  /** Somewhere to sit in that part of the picture, on the ground or not, or nothing if the one it came upon won't do. */
  perch: (r: Rect, ground: boolean) => Perch | undefined;
}
export type Call = { what: BirdKind | 'alarm' | 'wings'; at: Vec };
interface Flight { from: Vec; to: Vec; t: number; s: number; wait: number; on?: Perch }
interface Bird { kind: BirdKind; at: Perch; flight?: Flight; flip: boolean; pose: number; hop: number; next: number; song: number; open: number; move: number; nerve: number }
/** One to draw. `y`: where its feet are. */
export interface Seen extends Vec { kind: BirdKind; pose: number; flip: boolean; alpha: number; key: number }

const MOST = 9, FIRST = 0.6; // birds at a time, and how many of them sit there when a level opens
const RING = 90, GONE = 150; // px round the view where birds sit too, and where nobody misses them any more
const TRIES = 10; // looks round for a place to sit. There may be few
const QUIET = 0.15, TRUST = 0.25; // of `hush`: above the first nobody sings, above the second nobody comes
const DOG = 6, SHY = { ground: 2.6, tree: 1.1 }, RUNS = 1.8; // tiles: a dog this near drives it off, and so does the squad. Running, it does so from further off
const CLEAR = 9; // tiles from a dog where none comes to sit
const BACK = [3, 8] as const; // s between two that come back
export const OVER = 9.9e5; // depth: in the air they are over all that stands
const tiles = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y) / TILE;

export class Birds {
  private readonly live: Bird[] = [];
  private began = false;
  private more = 0; // s until the next one comes
  private warned = 0; // s until the next cry of alarm
  private still = 0; // s until another may sing
  private t = 0;
  private calls: Call[] = [];

  constructor(private readonly random: () => number = Math.random) {}
  get count() { return this.live.length; }
  /** How many are about to sing near the view, 0 to 1: the birdsong from far off makes room for them. */
  get singing() { return Math.min(1, this.live.filter((b) => !b.flight && b.kind !== 'owl').length / 4); }

  private between([a, b]: readonly [number, number]) { return a + (b - a) * this.random(); }

  /** Lets time go by, and tells what is heard. */
  step(dt: number, a: Around): Call[] {
    this.calls = [];
    if (!(dt > 0)) return this.calls;
    this.t += dt, this.warned -= dt, this.still -= dt;
    const calm = a.hush < TRUST, most = calm ? Math.round(MOST * Math.max(0, 1 - a.rough)) : 0;
    if (!this.began) { this.began = this.t > 0.5; for (let i = 0; i < MOST && this.live.length < most * FIRST; i++) this.come(a, true); }
    if (this.live.length < most && (this.more -= dt) < 0) (this.more = this.between(BACK)), this.come(a);
    for (let i = this.live.length - 1; i >= 0; i--) if (!(this.live[i].flight ? this.fly(this.live[i], dt, a) : this.sit(this.live[i], dt, a))) this.live.splice(i, 1);
    return this.calls;
  }

  /** What these sat on is gone or was hit. */
  shake(of: ReadonlySet<object>) { for (const b of this.live) if (b.at.of && of.has(b.at.of) && !b.flight) b.nerve = -1; }

  private pick(night: number): BirdKind | undefined {
    const share = BIRD_KINDS.map((k) => BIRDS[k].by(night) * (k === 'owl' && this.live.some((b) => b.kind === k) ? 0 : 1)); // one owl is enough
    let r = this.random() * Math.max(1, share.reduce((s, n) => s + n, 0));
    return BIRD_KINDS.find((_, i) => (r -= share[i]) < 0);
  }
  private wider({ left, top, right, bottom }: Rect, by: number): Rect { return { left: left - by, top: top - by, right: right + by, bottom: bottom + by }; }
  private inside({ left, top, right, bottom }: Rect, x: number, y: number) { return x > left && x < right && y > top && y < bottom; }
  /** A free place that nothing makes unsafe. */
  private place(a: Around, r: Rect, kind: BirdKind, far = 0): Perch | undefined {
    for (let i = 0; i < TRIES; i++) {
      const ground = this.random() < BIRDS[kind].ground, p = a.perch(r, ground);
      if (!p || tiles(p.root, a.squad) < Math.max(far, 2 * (ground ? SHY.ground : SHY.tree)) || a.dogs.some((d) => tiles(p.root, d) < CLEAR)) continue;
      if (this.live.some((b) => Math.hypot(b.at.x - p.x, b.at.y - b.at.up - p.y + p.up) < 14)) continue;
      return p;
    }
  }
  /** One more: it sits there already where nobody sees it, or at the start, and flies in where somebody would. */
  private come(a: Around, start = false) {
    const kind = this.pick(a.night), p = kind && this.place(a, this.wider(a.view, start || this.random() < 0.5 ? 0 : RING), kind);
    if (!kind || !p) return;
    const w = BIRDS[kind], b: Bird = { kind, at: p, flip: this.random() < 0.5, pose: POSE.sits, hop: 0, next: this.random() * 2, song: this.random() * w.rest[0], open: 0, move: this.between([14, 45]), nerve: this.between([0.3, 0.85]) };
    this.live.push(b);
    if (start || !this.inside(this.wider(a.view, 14), p.x, p.y - p.up)) return;
    const mid = (a.view.left + a.view.right) / 2, from = { x: p.x < mid ? a.view.left - 30 : a.view.right + 30, y: p.y - p.up - 40 - 50 * this.random() };
    b.flight = this.way(b, from, p);
  }

  private way(b: Bird, from: Vec, to: Perch | Vec, wait = 0): Flight {
    const on = 'root' in to ? to : undefined, end = on ? { x: on.x, y: on.y - on.up } : to;
    b.flip = end.x < from.x;
    return { from, to: end, t: 0, s: Math.max(0.35, Math.hypot(end.x - from.x, end.y - from.y) / BIRDS[b.kind].speed), wait, on };
  }
  private where({ at, flight: f, hop }: Bird): Vec {
    if (!f || f.wait > 0) return { x: at.x + hop + (at.sway?.() ?? 0), y: at.y - at.up };
    const k = f.t / f.s, e = k * k * (1.6 - 0.6 * k), rise = 14 * Math.sin(Math.PI * k); // it starts slowly, and goes in a bow
    return { x: f.from.x + (f.to.x - f.from.x) * e, y: f.from.y + (f.to.y - f.from.y) * e - rise };
  }

  /** Off, away from `by`, and not to be seen again. */
  private flee(b: Bird, by: Vec | undefined, a: Around, wait: number) {
    const from = this.where(b), away = by ? project(b.at.root.x - by.x, b.at.root.y - by.y) : { x: this.random() - 0.5, y: 0 }, side = away.x < 0 ? -1 : 1;
    const steep = Math.max(-0.7, Math.min(0.35, away.y / (Math.abs(away.x) + 1))), far = (side < 0 ? from.x - a.view.left : a.view.right - from.x) + 60;
    b.flight = this.way(b, from, { x: from.x + side * Math.max(120, far), y: from.y - 60 - 50 * this.random() + steep * 90 }, wait);
  }

  private sit(b: Bird, dt: number, a: Around): boolean {
    const p = b.at, w: Way = BIRDS[b.kind], here = this.where(b);
    if (!this.inside(this.wider(a.view, GONE), here.x, here.y)) return false;
    // A dog, or the feeling that one is near: it leaves, and cries out.
    const dog = a.dogs.reduce<Vec | undefined>((n, d) => (!n || tiles(d, p.root) < tiles(n, p.root) ? d : n), undefined), close = !!dog && tiles(dog, p.root) < DOG;
    if (close || a.hush > b.nerve) {
      if (this.warned < 0 && b.kind !== 'owl') (this.warned = 7), this.calls.push({ what: b.kind === 'crow' ? 'crow' : 'alarm', at: here });
      return this.flee(b, dog, a, this.random() * (close ? 0.15 : 0.6)), true;
    }
    // The squad: it only moves out of the way.
    if (tiles(p.root, a.squad) < (p.up ? SHY.tree : SHY.ground) * (a.running ? RUNS : 1) || b.nerve < 0) {
      b.nerve = Math.abs(b.nerve);
      const to = this.place(a, a.view, b.kind, 6);
      if (to) (b.flight = this.way(b, here, to)), (b.hop = 0); else this.flee(b, a.squad, a, 0);
      return true;
    }
    if ((b.move -= dt) < 0) {
      b.move = this.between([14, 45]);
      const to = this.place(a, this.wider(a.view, RING), b.kind);
      if (to) return (b.flight = this.way(b, here, to)), (b.hop = 0), true;
    }
    if ((b.open -= dt) > 0) return true;
    if ((b.song -= dt) < 0 && a.hush < QUIET && this.still < 0) {
      (b.song = this.between(w.rest)), (b.open = w.long), (b.pose = POSE.sings), (b.next = 0);
      this.calls.push({ what: b.kind, at: here });
      // One sings at a time. Now and then another of its kind answers.
      const other = this.random() < 0.35 ? this.live.find((o) => o !== b && o.kind === b.kind && !o.flight) : undefined;
      this.still = w.long + (other ? 0.3 : this.between([2, 6]));
      if (other) other.song = this.still + this.random();
      return true;
    }
    if ((b.next -= dt) < 0) {
      const r = this.random();
      if (p.up) (b.pose = r < 0.6 ? POSE.sits : POSE.looks), (b.next = 0.7 + 2.5 * this.random());
      else if (r < 0.45) (b.pose = POSE.pecks), (b.next = 0.18);
      else if (r < 0.65) (b.pose = POSE.sits), (b.next = 0.25), (b.hop = Math.max(-9, Math.min(9, b.hop + (b.flip ? -3 : 3)))), Math.abs(b.hop) === 9 && (b.flip = b.hop > 0);
      else (b.pose = r < 0.85 ? POSE.sits : POSE.looks), (b.next = 0.3 + 1.2 * this.random());
      if (this.random() < 0.08) b.flip = !b.flip;
    }
    return true;
  }

  private fly(b: Bird, dt: number, a: Around): boolean {
    const f = b.flight!, waited = f.wait > 0;
    if (waited && (f.wait -= dt) > 0) return true;
    if (!f.t && this.inside(this.wider(a.view, 10), f.from.x, f.from.y) && b.kind !== 'owl') this.calls.push({ what: 'wings', at: f.from }); // an owl flies without a sound
    if ((f.t += dt) < f.s) {
      b.pose = POSE.flies + (Math.floor(f.t * BIRDS[b.kind].flap) % 4);
      if (f.on && (a.hush > b.nerve || a.dogs.some((d) => tiles(d, f.on!.root) < DOG))) this.flee(b, a.dogs[0], a, 0); // it thinks better of it
      return true;
    }
    if (!f.on) return false;
    (b.at = f.on), (b.flight = undefined), (b.pose = POSE.sits), (b.hop = 0), (b.next = 0.5 + this.random());
    return true;
  }

  /** What there is to draw. */
  drawn(view: Rect): Seen[] {
    return this.live.flatMap((b) => {
      const { x, y } = this.where(b), air = !!b.flight && !(b.flight.wait > 0);
      if (!this.inside(this.wider(view, 20), x, y)) return [];
      return [{ kind: b.kind, pose: b.pose, flip: b.flip, x: Math.round(x), y: Math.round(y), alpha: air ? 1 : b.at.alpha?.() ?? 1, key: air ? OVER : b.at.key }];
    });
  }
}

/** Where a bird can sit on a picture: the highest px of each column, from its foot, without the edges and what is low. `solid`: whether there is something at that px. */
export function topsOf(a: { w: number; h: number; anchor: number[]; bounds: number[] }, solid: (x: number, y: number) => boolean): Vec[] {
  const [l, t, r] = a.bounds, [fx, fy] = a.anchor, side = (r - l) * 0.12, out: Vec[] = [];
  for (let x = Math.ceil(l + side); x < r - side; x++) {
    let y = t;
    while (y < fy && !solid(x, y)) y++;
    if (fy - y >= 12) out.push({ x: x - fx, y: y - fy });
  }
  return out;
}
