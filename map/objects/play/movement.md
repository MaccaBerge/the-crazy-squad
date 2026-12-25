---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Acceleration and top speed per character
entity: src/movement.ts
---

# Movement

`stepVelocity` in `src/movement.ts`: moves a velocity toward input × top speed each step, without overshooting.

## Why this shape

Tight and precise: about 0.04 s to top speed and 0.05 s to stop. Keyboard diagonals are capped to length 1; a half-pushed stick moves at half speed.

## Shape

- `MoveParams`, `defaultMove`: `src/movement.ts#MoveParams`, `src/movement.ts#defaultMove`
- `stepVelocity`: `src/movement.ts#stepVelocity`
- per-character params (walk or sprint speed × `stats.speed`): `src/scenes/LevelScene.ts#moveParams`
- tests: `src/movement.test.ts`

## Connected to

- **joins:** [characters](characters.md) (`stats`), [stamina](stamina.md) (sprint), [tuning](tuning.md) (`walkSpeed`, `sprintSpeed`, `accel`, `decel`)
- **owned-by:** [level-scene](../flow/level-scene.md) (`step`, `src/scenes/LevelScene.ts#movePlayer`)
- **looks-like-but-is-not:** dog movement, which has its own speeds in [breeds](../dogs/breeds.md).

## If you change this

- **Hits:** every squad member; dogs' speeds are multiples of the squad's walk tuning, so changing `walkSpeed` changes them too.
- **Does not hit:** collision; Arcade physics resolves walls after.

## Surfaces

| Surface | Role |
|---|---|
| T panel | tunes speed and acceleration |

## See

- Source: [src/movement.ts](../../../src/movement.ts)
