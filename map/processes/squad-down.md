---
type: process
status: verified
verified: 2026-12-05 99f8182
description: A dog bite to a forced swap, or the squad down screen
consumes: [../objects/dogs/dog-ai.md]
produces: []
---

# Squad down

What a dog's bite does to the active squad member, up to the whole squad going down.

## Input → Movement → Output

A dog's lunge lands. The active member takes the damage and is knocked back, unless they are inside their invincibility frames. If that member is now down, the next one standing swaps in at once; if nobody is left, the squad down screen opens.

## Why this shape

A hit during invincibility frames does nothing at all, push included, so a crowd can't juggle you. A forced swap ignores the swap cooldown, because you can't wait to replace a downed member. The 800 ms pause before the screen gives you a moment to see what happened.

## Steps

1. A dog's attack hits within its lunge circle and calls `onHit`: `src/dogs/dogAI.ts#step`.
2. `hit()`: `Health.take` with `iframes`; nothing happens if it returns 0: `src/scenes/LevelScene.ts#hit`, `src/collision/hits.ts#take`.
3. Hit freeze, the swing and combo are cancelled, knockback and a red flash: `src/scenes/LevelScene.ts#hit`.
4. If down: `party.forceSwap()` brings in the next one standing: `src/party/party.ts#forceSwap`.
5. If nobody is standing: after 800 ms, pause the level and HUD and launch `'down'`: `src/scenes/LevelScene.ts#hit`.

## If you change this

- **Hits:** the order of the next one standing is `SQUAD` order ([characters](../objects/play/characters.md)). The play branch respawns the downed member on the spot for testing; `main` does not.
- **Does not hit:** the save; a failed run writes nothing.

## Surfaces

| Surface | Role |
|---|---|
| the player | |

## See

- Objects: [dog-ai](../objects/dogs/dog-ai.md), [collision](../objects/world/collision.md), [party](../objects/play/party.md), [down-scene](../objects/flow/down-scene.md)
- Source: [src/scenes/LevelScene.ts](../../src/scenes/LevelScene.ts)
