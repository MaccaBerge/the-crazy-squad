// What a dog notices and where it looks. Angles are in the world (iso.ts), in radians. No Phaser, so it can be tested.

import type { Vec } from '../movement';

/** How one dog notices the squad. A dog without this sees all round it, hears nothing and is never in doubt. */
export type Senses = {
  look: number; // where it looks when it stands
  half: number; // how far to each side of that it sees: half its view
  sweeps: boolean; // looks from side to side
  ears: number; // px: hears running and fighting within this, through walls too
  sleeps: boolean; // sees nothing until something wakes it, then stays awake
  alone: boolean; // doesn't call the others
};

const TURN = 5; // rad/s it turns its head
const SWEEP = 0.85, ROUND = 5; // rad to each side when it looks about, and s from side to side and back
/** px: so close it feels you, whatever way it looks and also asleep. */
export const TOUCH = 14;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const angleTo = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x);
/** Whether something in this direction lies in a view that is `half` wide to each side. */
export const inView = (look: number, half: number, to: number) => half >= Math.PI || Math.abs(wrap(to - look)) <= half + 1e-9;

/** Where a dog looks right now. It turns there, and never jumps. */
export class Gaze {
  private t = 0;
  constructor(public at: number) {}
  /** `to`: what it looks at. `about`: it looks from side to side of that. */
  step(dt: number, to: number, about: boolean) {
    this.t = about ? this.t + dt : 0;
    const by = wrap(to + SWEEP * Math.sin((this.t * 2 * Math.PI) / ROUND) - this.at), most = TURN * dt;
    this.at = wrap(this.at + Math.max(-most, Math.min(most, by)));
  }
}
