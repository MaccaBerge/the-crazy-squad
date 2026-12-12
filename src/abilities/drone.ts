import type { Vec } from '../movement';

/** Marcus' drone buddy (characters & abilities blueprint §3): look and numbers in one place. */
export const DRONE = {
  range: 60, // px from the drone to a dog's feet it can zap
  every: 0.6, // s between zaps
  damage: 6,
  first: 0.25, // s before the first zap, so it lifts off before it fights
  orbit: 12, // px it circles round Marcus
  height: 18, // px it hovers above his feet
  follow: 8, // how fast it catches up (1/s): higher sticks closer
  core: 0xe6fbff, // pale middle of a zap
  glow: 0x4fd8f0, // cyan: Marcus' screens on the concept art
  body: 0x2a3140,
};

/**
 * The drone itself, pure so it's tested without Phaser. `pos` is the point on the ground under it; it's drawn
 * DRONE.height px up. Each tick it drifts towards its spot on a circle round its owner and, every DRONE.every s,
 * picks the closest target in range.
 */
export class Drone {
  pos: Vec;
  t = 0;
  private wait = DRONE.first;

  constructor(owner: Vec) {
    this.pos = { x: owner.x, y: owner.y };
  }

  /** Advances it. `targets` are the dogs' feet; `canHit(i)` says whether that one can be hit (in sight). Returns the index zapped, or -1. */
  tick(dt: number, owner: Vec, targets: Vec[], canHit: (i: number) => boolean = () => true) {
    this.t += dt;
    const a = this.t * Math.PI; // once round every 2 s
    const spot = { x: owner.x + Math.cos(a) * DRONE.orbit, y: owner.y + Math.sin(a) * DRONE.orbit * 0.5 };
    const k = Math.min(1, dt * DRONE.follow);
    this.pos = { x: this.pos.x + (spot.x - this.pos.x) * k, y: this.pos.y + (spot.y - this.pos.y) * k };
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
