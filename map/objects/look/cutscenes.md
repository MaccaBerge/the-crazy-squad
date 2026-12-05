---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Cutscene steps, the runner, letterbox
entity: src/story/runner.ts
---

# Cutscenes

`src/story/`: cutscenes as lists of steps (`cutscenes.ts`), the `Runner` that plays them (`runner.ts`), and the letterbox bars (`letterbox.ts`).

## Why this shape

A Trigger zone names a cutscene by id. Steps play on the level's clock; skipping finishes every remaining step at once, so the world ends up as if it played. Only camera steps exist so far (pan, wait, back); characters acting, text and comic panels come later. The bars are drawn in the HUD scene, which never zooms, so slow-mo zoom can't push them off screen.

## Shape

- `CutsceneStep`, where a `pan` step's `to` names a property on the Trigger: `src/story/runner.ts:5`
- `Runner` (`tick`, `skip`, `done`): `src/story/runner.ts:11`
- `CUTSCENES` (only `reveal` so far): `src/story/cutscenes.ts:4`
- `letterbox` (slides the HUD down, hides the dev key list): `src/story/letterbox.ts:10`
- in the level: `playCutscene` (stops the camera follow, opens bars), `tickCutscene` (two calm presses skip): `src/scenes/LevelScene.ts:675`, `src/scenes/LevelScene.ts:704`
- tests: `src/story/runner.test.ts`, and `src/world/maps.test.ts` (every Trigger names a cutscene that exists, and the objects it looks at)

## Connected to

- **joins:** [zones](../world/zones.md) (Triggers), [camera](../world/camera.md), [hud-scene](../flow/hud-scene.md) (bars drawn there), [spawner](../world/spawner.md) (CameraPoints), [level-scene](../flow/level-scene.md)

## If you change this

- **Hits:** a new step type needs `play` and `finish` handling in `playCutscene`. Renaming a cutscene id breaks the maps whose Triggers name it (`maps.test.ts` catches it). While one plays, the level ignores input, freezes the dogs and stops the run timer.
- **Does not hit:** the save. Cutscenes already played are remembered for the run only, not stored.

## Surfaces

| Surface | Role |
|---|---|
| Christian | writes the story; places Triggers in Tiled |

## See

- Source: [src/story/runner.ts](../../../src/story/runner.ts)
- Design: [docs/cutscene-blueprint.md](../../../docs/cutscene-blueprint.md)
