import type { CharacterDef } from './types';

// shortcut: placeholder stats and colours until the characters table in docs/characters-abilities-blueprint.md is filled in
export const jonas: CharacterDef = {
  id: 'jonas',
  name: 'Jonas',
  placeholder: { initial: 'J', color: 0x5cc06a },
  sprite: 'jonas',
  attackSprite: { key: 'jonas-shot', size: 44 }, // frameWidth in its anims.json
  body: { w: 8, h: 5 },
  stats: { maxHp: 100, speed: 1.1, accel: 1, stamina: 1.25 },
  // Ice ball (combat blueprint §3): a flick of the bandy stick; damage and range are in ICE.
  // The windup ends as the stick snaps forward in the shot animation (about its 3rd of 7 frames), when the ball leaves.
  attack: [{ damage: 0, windup: 0.06, active: 0.02, recovery: 0.1, radius: 0, arc: 0, knockback: 0, slow: 0.8, ball: true, release: 3, anim: 'shoot' }],
  // Deep freeze: a big ball that freezes dogs round where it bursts. Instant, so its duration only has to start the cooldown.
  ability1: { id: 'freeze', cooldown: 12, duration: 0.1 },
  verb: 'freeze',
};
