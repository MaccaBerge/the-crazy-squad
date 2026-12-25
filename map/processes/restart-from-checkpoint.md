---
type: process
status: verified
verified: 2026-12-05 99f8182
description: Back to the last checkpoint, or the start
consumes: [../objects/world/zones.md]
produces: []
---

# Restart from checkpoint

Starting a run over, from the last checkpoint reached or from the start of the level.

## Input → Movement → Output

Walking into a Checkpoint zone records where you stood, who was out, everyone's health, the run time and which checkpoints you've reached. Back to checkpoint (pause or squad down) restarts the level scene with that record. `create()` puts the squad back there, with anyone down back up at half health.

## Why this shape

A restart rebuilds the whole level, dogs included, rather than undoing changes, so nothing from the failed attempt can linger. Cutscenes already played are carried through, so they don't replay.

## Steps

1. Entering a Checkpoint records a `Checkpoint`: `src/scenes/LevelScene.ts#checkZones`; its shape: `src/world/zones.ts#Checkpoint`.
2. Pause, squad down or complete calls `restartRun(data)`. By default it keeps the checkpoint and the played cutscenes: `src/scenes/LevelScene.ts#restartRun`.
3. `init` takes the checkpoint and played list: `src/scenes/LevelScene.ts#init`.
4. `create` spawns at the checkpoint with its active member, revives the downed at half health, and restores run time and reached flags: `src/scenes/LevelScene.ts#createIso`, on the older maps `src/scenes/LevelScene.ts#createTopDown`.

## If you change this

- **Hits:** a new thing a checkpoint should remember needs a field on `Checkpoint`, a value where it's recorded (step 1), and a reader in `create` (step 4). [pause-scene](../objects/flow/pause-scene.md), [down-scene](../objects/flow/down-scene.md) and [complete-scene](../objects/flow/complete-scene.md) all call `restartRun`.
- **Does not hit:** the save. Checkpoints last only for the run; quitting loses them.

## Surfaces

| Surface | Role |
|---|---|
| the player | Back to checkpoint, Try again |

## See

- Objects: [zones](../objects/world/zones.md), [level-scene](../objects/flow/level-scene.md), [party](../objects/play/party.md)
- Source: [src/world/zones.ts](../../src/world/zones.ts)
