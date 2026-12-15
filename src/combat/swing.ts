// A melee swing (combat blueprint §3): an arc in front of the attacker that opens only during its active part.
// shortcut: plain timings until the shared ability runner exists (characters blueprint §4); fold this into it then.
import type { Vec } from '../movement';

export type Swing = {
  damage: number;
  windup: number; // s before the arc opens
  active: number; // s the arc can hit
  recovery: number; // s committed afterwards
  radius: number; // px, feet to feet
  arc: number; // degrees, centred on facing
  knockback: number; // px/s push given to whoever is hit
  heavy?: boolean; // longer hit freeze
  hitstop?: number; // ms the world freezes when it lands; default: the tuning's hitstop or heavyHitstop
  lunge?: number; // px the attacker steps forward during the active part, so the hit has weight behind it
  dash?: number; // px stepped forward during the active part whatever the lunge tuning says, passing through dogs (Marcus' thrust)
  slow?: number; // share of walking speed while it runs, instead of the melee creep (Jonas kites at 0.8)
  ball?: boolean;
  release?: number; // frame of its attack animation that lands as the windup ends (Jonas' stick snap) // ranged: no arc, an ice ball leaves as the windup ends (Jonas)
  stamina?: number; // share of the sprint bar (0–1) it uses up when it starts
  shake?: boolean; // a small camera shake when it lands
  streak?: boolean; // drawn as a straight jab streak instead of an arc
  anim?: string; // sprite animation (e.g. 'jab'), played once over the whole swing
  saber?: boolean; // drawn as a glowing blade sweeping across the arc, every other step the other way (Marcus)
};

export type SwingPhase = 'windup' | 'active' | 'recovery' | 'done';

export function swingPhase(s: Swing, t: number): SwingPhase {
  if (t < s.windup) return 'windup';
  if (t < s.windup + s.active) return 'active';
  return t < s.windup + s.active + s.recovery ? 'recovery' : 'done';
}

/**
 * Whether a body centred on `to`, `pad` px round (half its width), is touched by the arc swung from `from` towards the
 * unit vector `facing`: the reach counts to the body's edge, and the arc widens by the angle the body takes up.
 */
export function inArc(s: Swing, from: Vec, facing: Vec, to: Vec, pad = 0) {
  const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy);
  if (d > s.radius + pad) return false;
  if (d <= Math.max(pad, 1e-6)) return true; // touching
  const half = ((s.arc / 2) * Math.PI) / 180 + Math.asin(Math.min(1, pad / d));
  return (dx * facing.x + dy * facing.y) / d >= Math.cos(Math.min(Math.PI, half));
}

/** s after a combo step ends that another press continues to the next step (combat blueprint §3). */
export const COMBO_WINDOW = 0.3;

/** Which step of a `steps`-long combo a press starts, given the last step and the s since it ended. */
export function comboStep(steps: number, last: number, since: number) {
  return last + 1 < steps && since <= COMBO_WINDOW ? last + 1 : 0;
}
