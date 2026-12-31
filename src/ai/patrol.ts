import type { Vec } from '../movement';

const ARRIVED = 8; // px from a stop that counts as there: dogs that share a route push each other off the exact spot
const REST = 1.4; // s it looks about at a stop
const STUCK = 2; // s without getting anywhere before it gives a stop up
/** A dog on patrol strolls: this share of its hunting speed. */
export const STROLL = 0.45;

/**
 * Where a dog that isn't after anyone walks: from stop to stop, or back to its one spot after a chase. `stops` starts
 * with where it stands. `round`: from the last on to the first; otherwise it turns and walks back the same way.
 */
export class Patrol {
  private to = 0;
  private way = 1;
  private rest = 0;
  private still = 0;
  private last?: Vec;
  private walking: boolean;

  constructor(private readonly stops: readonly Vec[], private readonly round = false) { this.walking = stops.length > 1; }

  /** It has more than one spot to be at. */
  get roams() { return this.stops.length > 1; }

  /** The chase is over: on to the nearest stop. */
  resume(at: Vec) {
    const far = (p: Vec) => Math.hypot(p.x - at.x, p.y - at.y);
    this.to = this.stops.reduce((best, p, i) => (far(p) < far(this.stops[best]) ? i : best), 0);
    (this.walking = true), (this.rest = this.still = 0), (this.last = undefined);
  }

  /** Where to walk now, or undefined to stand. */
  step(at: Vec, dt: number): Vec | undefined {
    if (!this.walking) return;
    const goal = this.stops[this.to];
    if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest <= 0) this.next();
      return;
    }
    this.still = this.last && Math.hypot(at.x - this.last.x, at.y - this.last.y) < 2 ? this.still + dt : 0;
    if (!this.still) this.last = { ...at };
    if (Math.hypot(goal.x - at.x, goal.y - at.y) > ARRIVED && this.still < STUCK) return goal;
    (this.still = 0), (this.last = undefined);
    if (this.stops.length > 1) this.rest = REST;
    else this.walking = false;
  }

  private next() {
    const n = this.stops.length;
    if (this.round) return void (this.to = (this.to + 1) % n);
    if (!this.stops[this.to + this.way]) this.way = -this.way;
    this.to += this.way;
  }
}
