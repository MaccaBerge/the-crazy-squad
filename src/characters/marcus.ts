import type { CharacterDef } from './types';

// shortcut: placeholder stats and colours until the characters table in docs/characters-abilities-blueprint.md is filled in
export const marcus: CharacterDef = {
  id: 'marcus',
  name: 'Marcus',
  placeholder: { initial: 'M', color: 0xffcc00 },
  sprite: 'marcus',
  body: { w: 10, h: 6 },
  stats: { maxHp: 100, speed: 1, accel: 1 },
  // Phone zap: a long, narrow spark that does little damage but stuns (characters blueprint §3). Aim help points it.
  attack: [{ damage: 6, windup: 0.08, active: 0.08, recovery: 0.3, radius: 40, arc: 30, knockback: 0, hitstop: 40, stun: true, zap: true }],
  // Drone buddy: follows him and zaps the closest dog in range (src/abilities/drone.ts holds its numbers).
  ability1: { id: 'drone', cooldown: 14, duration: 8 },
};
