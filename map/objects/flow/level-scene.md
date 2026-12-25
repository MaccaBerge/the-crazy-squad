---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The game itself: one run of one level
entity: src/scenes/LevelScene.ts
---

# Level scene

Scene key `'level'`, `LevelScene` (975 lines): loads one map and runs the squad, dogs, combat, zones, cutscenes and the run timer. Every overlay screen sits on top of it.

## Why this shape

One scene owns a whole run, and the logic it calls (party, swing, dog brain, runner, storage) is pure and tested in its own module. A restart reuses this scene object, so `create()` resets everything per run, and `init()` carries only the level, the checkpoint and the cutscenes already played.

## Shape

- `init(data)`: `level` (from [levels](levels.md)) or a bare `map`, plus `checkpoint` and `played`: `src/scenes/LevelScene.ts#init`
- `inLevel` (false on a `?map=` dev map), `hasCheckpoint`: `src/scenes/LevelScene.ts#inLevel`
- `restartRun(data)`: stops the HUD and restarts; default is back to the checkpoint: `src/scenes/LevelScene.ts#restartRun`
- `create()`: party, map, spawns, zones, camera rig, launches `'hud'`: `src/scenes/LevelScene.ts#create`, `src/scenes/LevelScene.ts#create`
- pause launches `'pause'`: `src/scenes/LevelScene.ts#openPause`
- all four down: after 800 ms launches `'down'`: `src/scenes/LevelScene.ts#hit`
- `checkZones()`: exit completes, trigger plays a cutscene, checkpoint records position, hp and time: `src/scenes/LevelScene.ts#checkZones`
- `complete()`: saves best time and unlocks the next level, launches `'complete'`: `src/scenes/LevelScene.ts#complete`
- `tuning` (export) is the dev-panel values: `src/scenes/LevelScene.ts#tuning`

## Connected to

- **owns:** the run: active sprite, dog brains, zones, checkpoint, run time
- **joins:** [party](../play/party.md), [input](../play/input.md), [movement](../play/movement.md), [abilities](../play/abilities.md), [combat](../play/combat.md), [dog-ai](../dogs/dog-ai.md), [map-loading](../world/map-loading.md), [spawner](../world/spawner.md), [zones](../world/zones.md), [collision](../world/collision.md), [camera](../world/camera.md), [cutscenes](../look/cutscenes.md), [nature](../look/nature.md), [fx](../look/fx.md), [sound](../look/sound.md), [save](save.md)
- **owned-by:** [boot](boot.md)
- **looks-like-but-is-not:** [hud-scene](hud-scene.md): the HUD is its own scene, fed the `Party` object.

## If you change this

- **Hits:** the overlays call `restartRun`, `hasCheckpoint` and `inLevel`: [pause-scene](pause-scene.md), [down-scene](down-scene.md), [complete-scene](complete-scene.md). The `Checkpoint` shape is defined in [zones](../world/zones.md). Anything added per run must be reset in `create()`, or it leaks into the next restart.
- **Does not hit:** the title, level select and settings: they never touch this scene's fields.

## Surfaces

| Surface | Role |
|---|---|
| every overlay scene | reads its getters, calls `restartRun` |
| dev tuning panel | edits `tuning` live |

## See

- Source: [src/scenes/LevelScene.ts](../../../src/scenes/LevelScene.ts)
