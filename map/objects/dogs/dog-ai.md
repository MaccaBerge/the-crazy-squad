---
type: object
cluster: dogs
universe: live
status: verified
verified: 2026-12-05 99f8182
description: One dog that fights: senses, movement, its bite, getting hit
entity: src/dogs/dogAI.ts
---

# Dog AI

`DogAI` in `src/dogs/dogAI.ts`: one fighting dog. It senses you, asks its [dog-brain](dog-brain.md) what to do, and turns that into movement, animation, the lunge bite and reactions to hits.

## Why this shape

The brain is pure and tested; this class is the Phaser body around it. It walks straight at you when the way is clear and follows a path when not. `timeScale` slows only the dog in slow-mo, while hit immunity and flashes stay in real time so Christian's fast combos still connect.

## Shape

- Isometric attack turns come from `meleeTurn` in `src/ai/separation.ts`. `LevelScene.stepDogs` tracks the gap between starts. Recovery and interruptions release a turn.

- On `?map=iso`, the physics sprite stays hidden. `feet` reads its body, `IsoPursuit` steers it, and `IsoView.projectFeet` positions the visible dog and its tells. B shows HP, state and detours.

- `patrol` (`src/ai/patrol.ts`): where it walks while idle, and where it goes back to after a chase. `arrive`: a dog of a [group](../world/enemies.md) that came for you
- `nav` and `sight` grids, set by the level: `src/dogs/dogAI.ts:46`
- `timeScale`: `src/dogs/dogAI.ts:61`
- `takeHit` (damage, stagger, knockback): `src/dogs/dogAI.ts:89`
- `step`: senses, `think`, aim locks at windup, lunge hit: `src/dogs/dogAI.ts:112`
- barks on entering alert: `src/dogs/dogAI.ts:133`
- `steer` (straight or along a path): `src/dogs/dogAI.ts:161`
- knocked out: dizzy stars, then a poof: `src/dogs/dogAI.ts:218`
- the level gives it pack spacing, a ring spot and warnings from packmates: `src/scenes/LevelScene.ts:382`
- `N` spawns a dog for testing: `src/scenes/LevelScene.ts:330`

The class comment says "sight through walls is allowed". That's out of date: the level sets a `sight` grid (`src/scenes/LevelScene.ts:285`), so walls block sight.

## Connected to

- **owns:** a [dog-brain](dog-brain.md), a `Health` from [collision](../world/collision.md)
- **owned-by:** [level-scene](../flow/level-scene.md) (`brains`)
- **joins:** [breeds](breeds.md), [pathfinding](pathfinding.md), [movement](../play/movement.md) (`stepVelocity`), [combat](../play/combat.md), [abilities](../play/abilities.md) (slow-mo), [sound](../look/sound.md)

## If you change this

- **Hits:** the level's `hit()` receives every bite through `onHit`. Aim help and swings target `sprite` positions. `BODY_PAD` in combat assumes this 12 px feet box.
- **Does not hit:** standing dogs.

## Surfaces

| Surface | Role |
|---|---|
| the player | fights them |

## See

- Source: [src/dogs/dogAI.ts](../../../src/dogs/dogAI.ts)
- Design: [docs/dog-ai-blueprint.md](../../../docs/dog-ai-blueprint.md)
