---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: Patrols, sight and groups that arrive in isometric levels, from the level file to the running game
entity: src/world/enemies.ts
---

# Enemies

`src/world/enemies.ts`: what a level built in the [level editor](level-editor.md) says about its dogs. What it does for the player is in the [blueprint](../../../docs/level-editor-blueprint.md), under "Enemies".

## Why this shape

A dog's settings and a group are fields on ordinary things, so moving, copying, erasing and undo needed nothing new. `Arrivals` decides who comes when, without Phaser; `LevelScene.stepGroups` makes the dogs.

## Shape

- `enemyFields`: checks a thing's `dog` and `group`, for reading and writing
- `groupRuns`: the groups as the game plays them. An unfinished group is left out
- `Arrivals`: which groups have come and which are beaten. `reach` (the squad stands here), `after` (a puzzle, scene or group is done), `step`
- `DOG_TYPES`, `typeOf`, `asType`: the ready-made dogs. `sensesOf`: a dog's view, ears and sleep as the game takes them ([senses.ts](../../../src/ai/senses.ts))
- `room`: free tiles to come in on
- tests: `src/world/enemies.test.ts`, `src/ai/patrol.test.ts`, `src/editor/enemyTool.test.ts`

## Connected to

- **joins:** [level-file](level-file.md), [story](story.md), [dog-ai](../dogs/dog-ai.md) (`patrol`, `arrive`), [breeds](../dogs/breeds.md) (`withSight`), [zones](zones.md) (`Checkpoint.beaten`), [level-editor](level-editor.md)

## If you change this

- **Hits:** `GroupRun.last` marks groups that wait for the last enemy, or never come. Without it, a scene that starts when every enemy is beaten would wait for them for ever.
- **Hits:** after a restart, `createIso` calls in groups whose puzzle, scene or group was already done. Leave it out and a gate that waits for them stays shut.
- **Hits:** a dog without `cone` is one from before format 28, and has to stay as it was. What is new about dogs is only read when there is a `cone`.
- **Does not hit:** Tiled maps, or the save.

## See

- Source: [src/world/enemies.ts](../../../src/world/enemies.ts), [src/ai/patrol.ts](../../../src/ai/patrol.ts)
