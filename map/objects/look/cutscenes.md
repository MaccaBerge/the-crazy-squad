---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-22 (new)
description: Cutscene steps, the runner, speech and titles, letterbox
entity: src/story/runner.ts
---

# Cutscenes

`src/story/`: cutscenes as lists of steps (`cutscenes.ts`), the `Runner` that plays them (`runner.ts`), the text on screen (`words.ts`) and the letterbox bars (`letterbox.ts`). Isometric levels bring their own steps, compiled from the scenes in the level file ([story](../world/story.md)).

## Why this shape

On a Tiled map a Trigger zone names a cutscene by id. Steps play on the level's clock; skipping finishes every remaining step at once, so the world ends up as if it played. A line of speech lasts until it is read (`next`). Characters acting and comic panels come later. The bars are drawn in the HUD scene, which never zooms, so slow-mo zoom can't push them off screen.

## Shape

- `CutsceneStep`, where a `pan` step's `to` names a property on the Trigger and a `look` step holds a place: `src/story/runner.ts`
- `Runner` (`tick`, `next`, `skip`, `done`): `src/story/runner.ts`
- `SpeechBox`, `showTitle`, `wrap`: `src/story/words.ts`
- `CUTSCENES` (only `reveal` so far): `src/story/cutscenes.ts#CUTSCENES`
- `letterbox` (slides the HUD down, hides the dev key list): `src/story/letterbox.ts#letterbox`
- in the level: `playCutscene` (from a Trigger), `startScenes` (from the level file; more than one waits in `queue`), `playSteps` (stops the camera follow, opens bars), `tickCutscene` (reads on, or two calm presses skip), all in `src/scenes/LevelScene.ts`
- tests: `src/story/runner.test.ts`, and `src/world/maps.test.ts` (every Trigger names a cutscene that exists, and the objects it looks at)

## Connected to

- **joins:** [zones](../world/zones.md) (Triggers), [camera](../world/camera.md), [hud-scene](../flow/hud-scene.md) (bars drawn there), [spawner](../world/spawner.md) (CameraPoints), [level-scene](../flow/level-scene.md)

## If you change this

- **Hits:** a new step type needs `play` and `finish` handling in `playSteps`. Renaming a cutscene id breaks the maps whose Triggers name it (`maps.test.ts` catches it). While one plays, the level ignores input, freezes the dogs and stops the run timer.
- **Does not hit:** the save. Cutscenes already played are remembered for the run only, not stored.

## Surfaces

| Surface | Role |
|---|---|
| Christian | writes the story; places Triggers in Tiled |

## See

- Source: [src/story/runner.ts](../../../src/story/runner.ts)
- Design: [docs/cutscene-blueprint.md](../../../docs/cutscene-blueprint.md)
