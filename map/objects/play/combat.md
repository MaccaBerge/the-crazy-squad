---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Melee swings and aim help
entity: src/combat/swing.ts
---

# Combat

Melee attacks: `Swing` in `src/combat/swing.ts` (timings, arc, damage, combo) and aim help in `src/combat/aim.ts` (snapping a swing to a dog roughly in front).

## Why this shape

A swing is data with windup, active and recovery parts; the arc only hits during the active part. Pressing again within `COMBO_WINDOW` (0.3 s) of a step continues a combo. Aim help exists because 8-direction facing misses dogs at odd angles. Both files are pure; the level scene applies hits, knockback and hit freeze.

## Shape

- `Swing`: `src/combat/swing.ts#Swing`
- `swingPhase`: `src/combat/swing.ts#swingPhase`
- `inArc` (reach counts to the body's edge): `src/combat/swing.ts#inArc`
- `comboStep`: `src/combat/swing.ts#comboStep`
- `pickTarget`, `BODY_PAD`: `src/combat/aim.ts#pickTarget`, `src/combat/aim.ts#BODY_PAD`
- in the scene: `attack` (`src/scenes/LevelScene.ts#attack`), `aim` (`src/scenes/LevelScene.ts#aim`)
- Marcus' blade timing: `BLADE`, `Guard` (a deflect window only after the guard rested `BLADE.rearm` s, so mashing L only blocks), `Cooldown` (spin, dash thrust): `src/combat/blade.ts`
- tests: `src/combat/swing.test.ts`, `src/combat/aim.test.ts`, `src/combat/blade.test.ts`, `src/combat/shots.test.ts` (trunk bounces)

## Connected to

- **joins:** [characters](characters.md) (`attack` lists), [dog-ai](../dogs/dog-ai.md) (targets, stagger from `breeds`), [collision](../world/collision.md) (damage and invincibility), [tuning](tuning.md) (`hitstop`, `aimCone`, `aimRange`, `aimPull`, `lunge`)
- **owned-by:** [level-scene](../flow/level-scene.md)
- **looks-like-but-is-not:** dog bites, which are the dogs' attacks in [dog-ai](../dogs/dog-ai.md).

## If you change this

- **Hits:** `BODY_PAD` assumes a 12 px dog feet box; change dog bodies and it's wrong. The swing's `anim` must exist in the sprite sheet ([sprites](../look/sprites.md)).
- **Does not hit:** abilities.

## Surfaces

| Surface | Role |
|---|---|
| T panel | hit freeze and aim help; "Marcus: blade" and "Marcus: guard" sections |

## See

- Source: [src/combat/swing.ts](../../../src/combat/swing.ts)
- Design: [docs/combat-blueprint.md](../../../docs/combat-blueprint.md)

## Isometric combat

The isometric level shares the combat step and ability timers. `src/combat/isoShots.ts` handles absolute shot
height, swept contact, ricochets and sight from the emitter. `LevelScene` resolves impacts and projects effects
with `IsoView`. See `src/combat/isoShots.test.ts` and the [playtest controls](../../../docs/isometric-blueprint.md).
