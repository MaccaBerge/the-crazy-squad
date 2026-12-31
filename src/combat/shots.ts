import type { Vec } from '../movement';
import type { Stamina } from '../party/stamina';
import { BLADE } from './blade';

/** Dog shots and the blade's answers to them (docs/marcus-blade-plan.md, blocks). */
export const SHOT = {
  speed: 110, // px/s: slow enough to see coming and time a deflect
  back: 200, // px/s once deflected
  damage: 8,
  backDamage: 14, // a deflected shot hurts the dog it hits this much
  life: 3, // s before it fizzles out
  radius: 7, // px from the target's middle that counts as a hit
  every: 2.2, // s between a shooting dog's shots
  minRange: 40, // px: closer than this a dog bites instead, so every shot can be seen coming
  front: Math.cos((60 * Math.PI) / 180), // a guard covers 120° in front
  guardSlow: 0.45, // walk speed while guarding
  blockShot: 0.12, // share of the stamina bar a shot stopped on the guard costs (a deflect is free)
  blockBite: 0.2, // share a bite stopped on the guard costs
};

/**
 * `back`: it hurts dogs, not the squad (deflected, or one of the squad's own). `ice`: one of Jonas' balls, which
 * chills the dog it hits ('ball') or bursts into a freeze ('big'); `scrap`: a round from Kristian's mini-gun.
 * `life` overrides SHOT.life, `damage` SHOT.backDamage.
 */
export type Shot = { flight?: { z: number; vz: number }; pos: Vec; vel: Vec; t: number; back: boolean; from?: unknown; ice?: 'ball' | 'big'; scrap?: boolean; damage?: number; life?: number; bounces?: number };

/** Jonas' ice (characters blueprint §3, combat blueprint §3). */
export const ICE = {
  speed: 220, damage: 15, // the basic ball
  life: 0.9, // s a basic ball flies, bouncing, before it melts (about to the screen edge)
  bounces: 3, // walls and trunks it bounces off; the next one shatters it
  keep: 0.85, // share of its speed kept per bounce
  out: 3, // basic balls in the air at once
  aim: 160, // px: aim help turns him toward a dog this close
  chill: 1.5, // s a hit dog is slowed
  slow: 0.6, // a chilled dog moves at this share of its speed (40% slower)
  bigSpeed: 170, bigRange: 150,
  burst: 24, // px round the big ball's burst that freeze
  snowBurst: 1.5, deepBurst: 2, // times as wide when it bursts over snow, and over deep snow
  deepChill: 2, // and times as long a hit dog is slowed in deep snow
  freeze: 3, // s frozen solid
  glow: 0x7fe3ff, core: 0xf0fdff,
};

/** One of Jonas' balls from `from` along the unit vector `dir`: hurts dogs, lives as long as its range. */
export function iceBall(from: Vec, dir: Vec, big = false): Shot {
  const speed = big ? ICE.bigSpeed : ICE.speed;
  return { pos: { ...from }, vel: { x: dir.x * speed, y: dir.y * speed }, t: 0, back: true, ice: big ? 'big' : 'ball', life: big ? ICE.bigRange / speed : ICE.life, bounces: 0 };
}

/**
 * Moves a shot `dt` s, axis by axis, bouncing off whatever `solid(x, y)` says is solid: the axis that would enter it
 * flips, so a ball glances off corners. Returns whether it bounced.
 */
export function bounceMove(shot: Shot, dt: number, solid: (x: number, y: number) => boolean) {
  let hit = false;
  const nx = shot.pos.x + shot.vel.x * dt;
  if (solid(nx, shot.pos.y)) (shot.vel.x = -shot.vel.x), (hit = true);
  else shot.pos.x = nx;
  const ny = shot.pos.y + shot.vel.y * dt;
  if (solid(shot.pos.x, ny)) (shot.vel.y = -shot.vel.y), (hit = true);
  else shot.pos.y = ny;
  return hit;
}

/** A shot from `from` at `to`'s current spot. */
export function fire(from: Vec, to: Vec, owner?: unknown): Shot {
  const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy) || 1;
  return { pos: { ...from }, vel: { x: (dx / l) * SHOT.speed, y: (dy / l) * SHOT.speed }, t: 0, back: false, from: owner };
}

/**
 * What happens to a shot reaching someone facing `facing`, who pressed guard `guardT` s ago (undefined: not guarding).
 * Only shots from the front are stopped; the first `BLADE.deflect` s of a guard send them back.
 */
export function meet(shot: Pick<Shot, 'vel'>, facing: Vec, guardT?: number): 'hit' | 'block' | 'deflect' {
  if (guardT === undefined) return 'hit';
  const l = Math.hypot(shot.vel.x, shot.vel.y) || 1;
  const front = -(shot.vel.x * facing.x + shot.vel.y * facing.y) / l; // 1 when it flies straight at his face
  if (front < SHOT.front) return 'hit';
  return guardT <= BLADE.deflect ? 'deflect' : 'block';
}

/** `meet`, and what it costs: a block takes `cost` of the stamina bar. A deflect is free, and so is what gets through. */
export function onGuard(shot: Pick<Shot, 'vel'>, facing: Vec, guardT: number | undefined, stamina: Pick<Stamina, 'spend'>, cost: number) {
  const what = meet(shot, facing, guardT);
  if (what === 'block') stamina.spend(cost);
  return what;
}

/** Turn a shot round at `to` (the dog that fired it, or the nearest one), faster, now hurting dogs. */
export function sendBack(shot: Shot, to?: Vec) {
  const dir = to ? { x: to.x - shot.pos.x, y: to.y - shot.pos.y } : { x: -shot.vel.x, y: -shot.vel.y };
  const l = Math.hypot(dir.x, dir.y) || 1;
  Object.assign(shot, { vel: { x: (dir.x / l) * SHOT.back, y: (dir.y / l) * SHOT.back }, back: true, t: 0 });
}
