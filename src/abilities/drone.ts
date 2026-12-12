import type { Vec } from '../movement';

/** Marcus' drone buddy (characters & abilities blueprint §3): look and numbers in one place. */
export const DRONE = {
  count: 3, // drones per launch
  range: 36, // px from the drone to a dog's feet it can zap
  hunt: 110, // px from Marcus it goes looking for dogs
  leash: 150, // px from Marcus it gives up on a dog and comes back
  every: 0.6, // s between zaps
  damage: 6,
  first: 0.25, // s before the first zap, so it lifts off before it fights
  speed: 120, // px/s top speed
  steer: 3, // how quickly it turns towards where it wants to be (1/s): low is loose and drifty
  hover: 16, // px it keeps from the dog it's zapping, circling round it
  apart: 16, // px drones keep from each other: closer, they push off
  idle: 22, // px from Marcus it loiters when there's nothing to hunt
  height: 18, // px it hovers above the ground
  leaveSpeed: 260, // px/s it flies off at when the ability ends
  core: 0xe6fbff, // pale middle of a zap
  glow: 0x4fd8f0, // cyan: Marcus' screens on the concept art
  body: 0x2a3140,
};

/**
 * The drone itself, pure so it's tested without Phaser. `pos` is the point on the ground under it; it's drawn
 * DRONE.height px up. It picks the dog closest to its owner within DRONE.hunt and flies round it with some drift,
 * keeping to it until it's out of reach or the leash; with nothing to hunt it loiters round its owner. Each drone has
 * its own feel and spot on the circle, and pushes off the others. Every DRONE.every
 * s it zaps the closest dog within DRONE.range of itself.
 */
export class Drone {
  pos: Vec;
  vel: Vec = { x: 0, y: 0 };
  t = 0;
  target?: Vec;
  /** Set once the ability ends: the way it flies off, out from its owner and up the screen. */
  away?: Vec;
  private wait = DRONE.first;

  /** Its own way of flying, so several don't move in step: speed, how loosely it turns, which way and how fast it circles, its wobble. */
  private readonly feel: { speed: number; steer: number; spin: number; wobble: number; reach: number };

  /** `phase` (0–1) gives each drone its own spot round what it circles and its own feel (0, 1/3, 2/3 for three). */
  constructor(owner: Vec, private phase = 0) {
    this.pos = { x: owner.x, y: owner.y };
    const k = Math.round(phase * 3) % 3;
    this.feel = [
      { speed: 1, steer: 1, spin: 1.3, wobble: 5, reach: 1 },
      { speed: 1.2, steer: 0.7, spin: -1.8, wobble: 7, reach: 1.25 }, // fast and swoopy, circles the other way
      { speed: 0.85, steer: 1.4, spin: 0.8, wobble: 3.5, reach: 0.8 }, // slower, tighter, steadier
    ][k];
  }

  /**
   * Advances it. `targets` are the dogs' feet (the same objects each tick); `canHit(i)` says whether that one can be hit
   * (in sight). `taken` are the dogs other drones are on: it prefers a dog of its own, and shares only when there's none.
   * Returns the index zapped, or -1.
   */
  tick(dt: number, owner: Vec, targets: Vec[], canHit: (i: number) => boolean = () => true, taken: Vec[] = [], others: Vec[] = []) {
    this.t += dt;
    if (this.away) return this.flyOff(dt);
    const far = (p: Vec, q: Vec) => Math.hypot(p.x - q.x, p.y - q.y);
    const kept = this.target ? targets.indexOf(this.target) : -1;
    const free = closest(owner, targets, DRONE.hunt, (i) => canHit(i) && !taken.includes(targets[i]));
    const lost = kept < 0 || far(owner, targets[kept]) > DRONE.leash || !canHit(kept);
    if (lost || (taken.includes(targets[kept]) && free >= 0)) {
      const i = free >= 0 ? free : closest(owner, targets, DRONE.hunt, canHit);
      this.target = i >= 0 ? targets[i] : undefined;
    }
    // Where it wants to be: on its own spot of a circle round its dog, or a wider one round its owner, going round at its own pace.
    const f = this.feel, ang = this.phase * Math.PI * 2 + this.t * f.spin, d = this.target;
    const [round, r] = d ? [d, DRONE.hover * f.reach] : [owner, DRONE.idle * f.reach];
    const goal = { x: round.x + Math.cos(ang) * r, y: round.y + Math.sin(ang) * r * 0.6 };
    const gap = far(this.pos, goal), want = Math.min(DRONE.speed * f.speed, gap * 3); // slows as it arrives
    const desired = gap > 0.01 ? { x: ((goal.x - this.pos.x) / gap) * want, y: ((goal.y - this.pos.y) / gap) * want } : { x: 0, y: 0 };
    // A wobble of its own, and a push off any drone too close.
    desired.x += Math.sin(this.t * f.wobble + this.phase * 9) * 12;
    desired.y += Math.cos(this.t * f.wobble * 0.8 + this.phase * 5) * 8;
    for (const o of others) {
      const dx = this.pos.x - o.x, dy = this.pos.y - o.y, dist = Math.hypot(dx, dy);
      if (dist >= DRONE.apart) continue;
      const push = (1 - dist / DRONE.apart) * DRONE.speed * 1.5, n = dist > 0.01 ? dist : 1;
      desired.x += dist > 0.01 ? (dx / n) * push : Math.cos(this.phase * 7) * push;
      desired.y += dist > 0.01 ? (dy / n) * push : Math.sin(this.phase * 7) * push;
    }
    const k = Math.min(1, dt * DRONE.steer * f.steer);
    this.vel = { x: this.vel.x + (desired.x - this.vel.x) * k, y: this.vel.y + (desired.y - this.vel.y) * k };
    this.pos = { x: this.pos.x + this.vel.x * dt, y: this.pos.y + this.vel.y * dt };
    this.wait -= dt;
    if (this.wait > 0) return -1;
    const i = closest(this.pos, targets, DRONE.range, canHit);
    if (i >= 0) this.wait = DRONE.every; // no dog in range: it keeps looking and zaps the moment one comes close
    return i;
  }

  /** The ability ended: it stops fighting and heads off, out from `owner` and up, each its own way. */
  leave(owner: Vec) {
    if (this.away) return;
    const dx = this.pos.x - owner.x, dy = this.pos.y - owner.y, n = Math.hypot(dx, dy) || 1;
    const side = n > 1 ? dx / n : Math.cos(this.phase * Math.PI * 2);
    const x = side * 0.8, y = (n > 1 ? dy / n : 0) * 0.3 - 1, m = Math.hypot(x, y);
    this.away = { x: x / m, y: y / m };
    this.target = undefined;
  }

  private flyOff(dt: number) {
    const k = Math.min(1, dt * 3), a = this.away!;
    this.vel = { x: this.vel.x + (a.x * DRONE.leaveSpeed - this.vel.x) * k, y: this.vel.y + (a.y * DRONE.leaveSpeed - this.vel.y) * k };
    this.pos = { x: this.pos.x + this.vel.x * dt, y: this.pos.y + this.vel.y * dt };
    return -1;
  }
}

/** Index of the closest point within `range` of `from` that passes `ok`, or -1. */
export function closest(from: Vec, points: Vec[], range: number, ok: (i: number) => boolean = () => true) {
  let best = -1, bestD = range;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d <= bestD && ok(i)) (best = i), (bestD = d);
  });
  return best;
}
