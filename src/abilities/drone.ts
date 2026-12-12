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
  hover: 14, // px it keeps from the dog it's zapping
  idle: 22, // px from Marcus it loiters when there's nothing to hunt
  height: 18, // px it hovers above the ground
  core: 0xe6fbff, // pale middle of a zap
  glow: 0x4fd8f0, // cyan: Marcus' screens on the concept art
  body: 0x2a3140,
};

/**
 * The drone itself, pure so it's tested without Phaser. `pos` is the point on the ground under it; it's drawn
 * DRONE.height px up. It picks the dog closest to its owner within DRONE.hunt and flies over to it with some drift,
 * keeping to it until it's out of reach or the leash; with nothing to hunt it loiters round its owner. Every DRONE.every
 * s it zaps the closest dog within DRONE.range of itself.
 */
export class Drone {
  pos: Vec;
  vel: Vec = { x: 0, y: 0 };
  t = 0;
  target?: Vec;
  private wait = DRONE.first;

  /** `phase` (0–1) spreads several drones round their owner while they loiter. */
  constructor(owner: Vec, private phase = 0) {
    this.pos = { x: owner.x, y: owner.y };
    this.t = phase * ((Math.PI * 2) / 1.3);
  }

  /**
   * Advances it. `targets` are the dogs' feet (the same objects each tick); `canHit(i)` says whether that one can be hit
   * (in sight). `taken` are the dogs other drones are on: it prefers a dog of its own, and shares only when there's none.
   * Returns the index zapped, or -1.
   */
  tick(dt: number, owner: Vec, targets: Vec[], canHit: (i: number) => boolean = () => true, taken: Vec[] = []) {
    this.t += dt;
    const far = (p: Vec, q: Vec) => Math.hypot(p.x - q.x, p.y - q.y);
    const kept = this.target ? targets.indexOf(this.target) : -1;
    const free = closest(owner, targets, DRONE.hunt, (i) => canHit(i) && !taken.includes(targets[i]));
    const lost = kept < 0 || far(owner, targets[kept]) > DRONE.leash || !canHit(kept);
    if (lost || (taken.includes(targets[kept]) && free >= 0)) {
      const i = free >= 0 ? free : closest(owner, targets, DRONE.hunt, canHit);
      this.target = i >= 0 ? targets[i] : undefined;
    }
    // Where it wants to be: beside its dog, on its own side; or loitering round its owner, slowly circling.
    const a = this.t * 1.3, d = this.target, from = d && (far(this.pos, d) > 0.5 ? this.pos : owner);
    const goal = d && from
      ? { x: d.x + ((from.x - d.x) / (far(from, d) || 1)) * DRONE.hover, y: d.y + ((from.y - d.y) / (far(from, d) || 1)) * DRONE.hover }
      : { x: owner.x + Math.cos(a) * DRONE.idle, y: owner.y + Math.sin(a) * DRONE.idle * 0.5 };
    const gap = far(this.pos, goal), want = Math.min(DRONE.speed, gap * 3); // slows as it arrives
    const desired = gap > 0.01 ? { x: ((goal.x - this.pos.x) / gap) * want, y: ((goal.y - this.pos.y) / gap) * want } : { x: 0, y: 0 };
    const k = Math.min(1, dt * DRONE.steer);
    this.vel = { x: this.vel.x + (desired.x - this.vel.x) * k, y: this.vel.y + (desired.y - this.vel.y) * k };
    this.pos = { x: this.pos.x + this.vel.x * dt, y: this.pos.y + this.vel.y * dt };
    this.wait -= dt;
    if (this.wait > 0) return -1;
    const i = closest(this.pos, targets, DRONE.range, canHit);
    if (i >= 0) this.wait = DRONE.every; // no dog in range: it keeps looking and zaps the moment one comes close
    return i;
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
