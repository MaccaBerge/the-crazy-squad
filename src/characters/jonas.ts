import type { CharacterDef } from './types';

// shortcut: placeholder stats and colours until the characters table in docs/characters-abilities-blueprint.md is filled in
export const jonas: CharacterDef = {
  id: 'jonas',
  name: 'Jonas',
  placeholder: { initial: 'J', color: 0x5cc06a },
  sprite: 'jonas',
  body: { w: 8, h: 5 },
  stats: { maxHp: 100, speed: 1.1, accel: 1 },
  // Ice ball (combat blueprint §3): a flick of the bandy stick; damage and range are in ICE.
  attack: [{ damage: 0, windup: 0.1, active: 0.02, recovery: 0.3, radius: 0, arc: 0, knockback: 0, ball: true }],
  // Deep freeze: a big ball that freezes dogs round where it bursts. Instant, so its duration only has to start the cooldown.
  ability1: { id: 'freeze', cooldown: 12, duration: 0.1 },
};
