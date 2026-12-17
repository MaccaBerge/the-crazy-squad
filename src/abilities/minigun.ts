import type { Vec } from '../movement';
import type { Shot } from '../combat/shots';

/** Kristian's scrap mini-gun (characters & abilities blueprint §3): look and numbers in one place. */
export const MINIGUN = {
  spinUp: 0.3, // s the barrels spin before the first shot: the tell, and it feels heavy
  rate: 10, // shots a second
  damage: 3,
  spread: 7, // degrees either side of where he aims
  speed: 300, // px/s
  range: 150, // px a shot flies before it's spent
  push: 25, // px/s knockback per shot: dogs get held back, not thrown
  walk: 0.5, // share of his walk speed while it runs
  turn: 4, // rad/s he swings it round toward where he walks
  aim: 140, // px: shots bend toward a dog this close roughly in front (aim cone)
  glow: 0xe0533d, // Kristian's red
  core: 0xffe9a0, // the hot tracer
  steel: 0x8a93a3,
};

/** The gun while it runs: spins up, then counts out shots at MINIGUN.rate. Pure, so it's tested without Phaser. */
export class Minigun {
  t = 0;
  private owed = 0;

  get spinning() {
    return this.t < MINIGUN.spinUp;
  }

  /** How many shots leave this step. */
  tick(dt: number) {
    this.t += dt;
    if (this.spinning) return 0;
    this.owed += Math.min(dt, this.t - MINIGUN.spinUp) * MINIGUN.rate;
    const n = Math.floor(this.owed);
    this.owed -= n;
    return n;
  }
}

/** One scrap shot from `from` along the unit vector `dir`, turned by up to MINIGUN.spread° (`rand` is 0–1). */
export function scrapShot(from: Vec, dir: Vec, rand: number): Shot {
  const a = Math.atan2(dir.y, dir.x) + ((rand * 2 - 1) * MINIGUN.spread * Math.PI) / 180, v = MINIGUN.speed;
  return { pos: { ...from }, vel: { x: Math.cos(a) * v, y: Math.sin(a) * v }, t: 0, back: true, scrap: true, damage: MINIGUN.damage, life: MINIGUN.range / v };
}
