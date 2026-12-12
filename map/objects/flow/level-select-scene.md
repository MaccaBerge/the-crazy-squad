---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Level list with best times and locks
entity: src/scenes/LevelSelectScene.ts
---

# Level select scene

Scene key `'levels'`: every level in route order, with its best time, or locked until the one before is finished.

## Why this shape

Level 1 is always open, even if storage is blocked. The cursor starts on the furthest unlocked level. A list for now; the route-map art comes later.

## Shape

- reads the save once on create: `src/scenes/LevelSelectScene.ts:18`
- cursor start: `src/scenes/LevelSelectScene.ts:26`
- open check and label with `clock(best)`: `src/scenes/LevelSelectScene.ts:30`
- picking an open level starts `'level'` with `{ level: id }`: `src/scenes/LevelSelectScene.ts:32`

## Connected to

- **joins:** [levels](levels.md), [save](save.md) (`unlocked`, `completed[id].bestTime`), [complete-scene](complete-scene.md) (borrows `clock`), [level-scene](level-scene.md), [ui](../look/ui.md)

## If you change this

- **Hits:** what counts as unlocked lives in [save](save.md) `validate` and `completeLevel`, not here. Moving `clock` breaks this import.
- **Does not hit:** level order, which is `LEVELS` order in [levels](levels.md).

## Surfaces

| Surface | Role |
|---|---|
| the player | reached from Continue, Complete and Squad down |

## See

- Source: [src/scenes/LevelSelectScene.ts](../../../src/scenes/LevelSelectScene.ts)
