import type { AbilityDef } from '../abilities/ability';
import type { Swing } from '../combat/swing';
import type { PuzzleVerb } from '../world/puzzles';

export type CharacterId = 'marcus' | 'kristian' | 'christian' | 'jonas';

export type CharacterDef = {
  id: CharacterId;
  name: string;
  /** Placeholder look until the real sprite exists (art blueprint §6). */
  placeholder: { initial: 'M' | 'K' | 'C' | 'J'; color: number };
  /** Sprite sheet in public/assets/sprites, built from art/characters/<sprite>.mjs. Without it the placeholder is used. */
  sprite?: string;
  /**
   * A bigger sheet for attack animations (Marcus' blade sticks out of his 32 px frame): `size` px frames, built like
   * `sprite`. Where it has the swing's animation for a direction, that plays instead of `sprite`'s, on the same feet.
   */
  attackSprite?: { key: string; size: number };
  /** Feet hitbox in px (collision blueprint §3). */
  body: { w: number; h: number };
  /**
   * maxHp in points. speed and accel are multipliers on the shared movement tuning, so the T panel still tunes everyone at once.
   * stamina is a multiplier on the size of the sprint bar (drainTime, and what a move costs); refilling takes the same time.
   */
  stats: { maxHp: number; speed: number; accel: number; stamina: number };
  /**
   * Basic attack (combat blueprint §3): one swing, or several that chain as a combo when pressed again in time.
   * shortcut: only melee swings so far; the others get theirs in later build steps.
   */
  attack?: Swing[];
  /** J while sprinting: a move of its own instead of the combo (Marcus' dash thrust). */
  dash?: Swing;
  /** Hold J, then let go: a move of its own (Marcus' spin slash). An arc of 360 hits all round and pushes dogs away from him. */
  spin?: Swing;
  /** Guards with L (Y on a pad): stops shots from the front, and sends them back when pressed just in time. */
  block?: boolean;
  /** Signature ability on E (blueprint §2). */
  ability1?: AbilityDef;
  /** Puzzle action on F (blueprint §2–3): the puzzles only this member can work. */
  verb?: PuzzleVerb;
};
