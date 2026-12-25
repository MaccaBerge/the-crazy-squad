---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Squad down: all four out
entity: src/scenes/DownScene.ts
---

# Down scene

Scene key `'down'`, the "squad down" screen: shown when all four members are out. Back to checkpoint (or Try again), Level select, Quit to title.

## Why this shape

It runs over the paused level so the moment stays on screen. Level select is hidden on a bare `?map=` dev map, which has no level to return to.

## Shape

- menu with the restart label from `hasCheckpoint`: `src/scenes/DownScene.ts#create`
- Level select only when `inLevel`: `src/scenes/DownScene.ts#create`

## Connected to

- **owned-by:** [level-scene](level-scene.md) (launches it 800 ms after the last member goes down)
- **joins:** [level-select-scene](level-select-scene.md), [title-scene](title-scene.md), [ui](../look/ui.md)

## If you change this

- **Hits:** what a restart keeps is `restartRun`'s default in [level-scene](level-scene.md).
- **Does not hit:** the save; a failed run writes nothing.

## Surfaces

| Surface | Role |
|---|---|
| the player | after the whole squad is down |

## See

- Source: [src/scenes/DownScene.ts](../../../src/scenes/DownScene.ts)
