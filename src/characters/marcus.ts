import type { CharacterDef } from './types';

// shortcut: placeholder stats and colours until the characters table in docs/characters-abilities-blueprint.md is filled in
export const marcus: CharacterDef = {
  id: 'marcus',
  name: 'Marcus',
  placeholder: { initial: 'M', color: 0xffcc00 },
  sprite: 'marcus',
  attackSprite: { key: 'marcus-blade', size: 64 }, // frameWidth in its anims.json
  block: true,
  dash: { damage: 14, windup: 0.06, active: 0.14, recovery: 0.35, radius: 30, arc: 50, knockback: 120, hitstop: 50, dash: 28, stamina: 0.2, saber: true, anim: 'thrust' },
  spin: { damage: 18, windup: 0.08, active: 0.25, recovery: 0.27, radius: 28, arc: 360, knockback: 160, hitstop: 60, shake: true, saber: true, anim: 'spin' },
  body: { w: 10, h: 6 },
  stats: { maxHp: 100, speed: 1, accel: 1, stamina: 1.25 },
  // Blue energy blade (Christian's call): slash, backslash, then a wide heavy slash that knocks back.
  attack: [
    { damage: 10, windup: 0.06, active: 0.1, recovery: 0.16, radius: 22, arc: 150, knockback: 40, hitstop: 35, lunge: 3, saber: true, anim: 'slash' },
    { damage: 10, windup: 0.06, active: 0.1, recovery: 0.16, radius: 22, arc: 150, knockback: 40, hitstop: 35, lunge: 3, saber: true, anim: 'backslash' },
    { damage: 16, windup: 0.1, active: 0.12, recovery: 0.3, radius: 24, arc: 200, knockback: 150, hitstop: 70, lunge: 5, shake: true, saber: true, anim: 'heavy-slash' },
  ],
  // Drone buddy: follows him and zaps the closest dog in range (src/abilities/drone.ts holds its numbers).
  ability1: { id: 'drone', cooldown: 14, duration: 8 },
  verb: 'hack',
};
