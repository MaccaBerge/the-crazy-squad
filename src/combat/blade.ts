// Marcus' blade timing (docs/marcus-blade-plan.md §1, step 6: tune in play). Every number here is on the T panel.

/** The windows and cooldowns of his guard, spin and dash thrust. */
export const BLADE = {
  deflect: 0.18, // s after raising the guard that a front shot is sent back instead of just stopped
  rearm: 0.35, // s the guard must be down before raising it opens a new deflect window: mashing L only blocks
  spinHold: 0.4, // s J is held before letting go spins
  spinCooldown: 1.5, // s after a spin ends before the next one can charge
  dashCooldown: 0.6, // s after a thrust ends before sprint+J thrusts again (meanwhile it's the slash)
};

/**
 * His guard while L is held. `up`: s since it went up (undefined: down). A raise only opens a deflect window when the
 * guard was down at least BLADE.rearm s before it, so tapping L over and over can't keep one open. Pure, tested.
 */
export class Guard {
  up?: number;
  private down = Infinity; // s since it was lowered
  private fresh = true; // this raise came after a long enough rest

  tick(dt: number, held: boolean) {
    if (held) {
      if (this.up === undefined) (this.fresh = this.down >= BLADE.rearm), (this.up = 0);
      else this.up += dt;
    } else if (this.up !== undefined) (this.up = undefined), (this.down = 0);
    else this.down += dt;
  }

  /** Drop it at once (swapped out, winded): counts as lowered now. */
  drop() {
    if (this.up !== undefined) this.down = 0;
    this.up = undefined;
  }

  /** What `meet` should be told: the time since the raise, or Infinity when this raise can't deflect. */
  get meetT() {
    return this.up === undefined ? undefined : this.fresh ? this.up : Infinity;
  }

  /** Whether a shot reaching the guard now is sent back. */
  get deflecting() {
    return this.up !== undefined && this.fresh && this.up <= BLADE.deflect;
  }
}

/** A cooldown that counts down to 0. */
export class Cooldown {
  left = 0;

  get ready() {
    return this.left <= 0;
  }

  start(s: number) {
    this.left = s;
  }

  tick(dt: number) {
    this.left = Math.max(0, this.left - dt);
  }
}
