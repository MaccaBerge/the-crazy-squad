---
type: process
status: verified
verified: 2026-12-05 99f8182
description: An attack press to a hit landing on a dog
consumes: [../objects/play/characters.md]
produces: [../objects/dogs/dog-ai.md]
---

# Attack a dog

From pressing attack to a dog taking the hit.

## Input → Movement → Output

An attack press while not swinging or knocked back. The game picks the combo step, aims at the best dog in front and steps you in during the windup. In the active part, every dog in the arc that isn't behind a wall takes the damage once, with hit freeze, sparks and maybe a stagger.

## Why this shape

Aim help exists because 8-direction facing misses dogs at odd angles. Facing is locked from windup to recovery, so a swing can't turn mid-arc. Each dog is hit at most once per swing. Faster swings in slow-mo get shorter hit freezes, so a flurry blurs instead of stuttering.

## Steps

1. Press, then `comboStep` picks the next step if within `COMBO_WINDOW`: `src/scenes/LevelScene.ts#attack`, `src/combat/swing.ts#comboStep`.
2. `aim`: keep the combo's dog if it's still in front, else `pickTarget`; turn to it and set the pull: `src/scenes/LevelScene.ts#aim`.
3. Windup: pull in toward the dog. Active part: the swing's own lunge: `src/scenes/LevelScene.ts#movePlayer`.
4. Active part: `inArc` and seen, then `DogAI.takeHit`: `src/scenes/LevelScene.ts#attack`, `src/dogs/dogAI.ts#takeHit`.
5. On a hit: sound, hit freeze, sparks, shake on a finisher: `src/scenes/LevelScene.ts#attack`.
6. The dog's poise decides a stagger: `src/ai/dogBrain.ts#staggers`.

## If you change this

- **Hits:** a swing's numbers live on the character ([characters](../objects/play/characters.md)), stagger thresholds on the breed ([breeds](../objects/dogs/breeds.md)), and the aim and freeze values in `tuning`.
- **Does not hit:** the squad's health.

## Surfaces

| Surface | Role |
|---|---|
| the player | |
| T panel | aim help and hit freeze |

## See

- Objects: [combat](../objects/play/combat.md), [characters](../objects/play/characters.md), [dog-ai](../objects/dogs/dog-ai.md), [dog-brain](../objects/dogs/dog-brain.md), [breeds](../objects/dogs/breeds.md)
- Source: [src/combat/swing.ts](../../src/combat/swing.ts)
