---
type: process
status: verified
verified: 2026-12-05 99f8182
description: From picking a level to the saved best time
consumes: [../objects/flow/levels.md, ../objects/flow/save.md]
produces: [../objects/flow/save.md]
---

# Play a level

One run of one level, from the menu that starts it to the progress written at the exit.

## Input → Movement → Output

A level id from the title, level select or the complete screen. `LevelScene` builds the whole level from its Tiled map, then runs the squad and dogs every physics step and checks zones every frame. Reaching a LevelExit saves the best time and unlocks the next level, then shows the complete screen.

## Why this shape

The level scene is reused, not recreated, on every restart, so all per-run state is reset in `create()`. Gameplay runs on fixed physics steps, not rendered frames, so it plays the same at any frame rate. The run timer skips cutscenes, so watching one doesn't cost a best time.

## Steps

1. A menu starts `'level'` with `{ level: id }`: New game `src/scenes/TitleScene.ts#newGame`, level select `src/scenes/LevelSelectScene.ts#create`, Next level `src/scenes/CompleteScene.ts#create`.
2. `init` picks the `LevelDef` and its map: `src/scenes/LevelScene.ts#init`.
3. `create` resets the run, loads the map and its weather, spawns entities and the squad, reads zones, applies a checkpoint if there is one, builds the dogs' path and sight grids, then launches the HUD and the level's music: `src/scenes/LevelScene.ts#create`, with `src/scenes/LevelScene.ts#createIso` or, for the older maps, `src/scenes/LevelScene.ts#createTopDown`.
4. Every physics step: input, party tick, swaps, ability, dogs, attack, movement: `step`, `src/scenes/LevelScene.ts#step`.
5. Every frame: cutscene or pause, run time, `checkZones`: `src/scenes/LevelScene.ts#update`.
6. A LevelExit calls `complete()`: load or start a save, `completeLevel`, `writeSave`, pause, launch `'complete'` with the result: `src/scenes/LevelScene.ts#complete`.

## If you change this

- **Hits:** anything added to a run must be reset in `create()`, or it carries into the next restart. A `?map=` dev map has no `LevelDef`, so step 6 saves nothing.
- **Does not hit:** settings.

## Surfaces

| Surface | Role |
|---|---|
| the player | plays it |
| players' browsers | keep the saved result |

## See

- Objects: [level-scene](../objects/flow/level-scene.md), [levels](../objects/flow/levels.md), [save](../objects/flow/save.md), [complete-scene](../objects/flow/complete-scene.md), [map-loading](../objects/world/map-loading.md), [spawner](../objects/world/spawner.md), [zones](../objects/world/zones.md)
- Source: [src/scenes/LevelScene.ts](../../src/scenes/LevelScene.ts)
