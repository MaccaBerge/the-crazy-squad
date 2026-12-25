---
type: process
status: verified
verified: 2026-12-05 99f8182
description: Walking into a Trigger to the camera coming back
consumes: [../objects/world/zones.md, ../objects/look/cutscenes.md]
produces: []
---

# Play a cutscene

A cutscene from the Trigger that starts it to the squad getting control back.

## Input → Movement → Output

The active member's feet enter a Trigger zone that hasn't played this run. The level stops slow-mo, the swing and buffered presses, lets go of the camera and brings in the bars, then plays the named steps. When the steps end, or two calm presses skip them, the trigger is marked played and control returns.

## Why this shape

While a cutscene plays the squad stands still, can't be hurt, dogs hold still and the run timer stops, so nothing happens behind the player's back. A press counts toward skipping only after a calm moment, so mashing attack from a fight never skips by accident. A trigger counts as played only once it finishes, so restarting halfway shows it again.

## Steps

1. `checkZones` finds a Trigger not in `played` (a `once: false` one re-arms when you leave): `src/scenes/LevelScene.ts#checkZones`.
2. `playCutscene`: look up `CUTSCENES[cutscene]`, clear swing, hurt and presses, stop the follow, `letterbox`, new `Runner`: `src/scenes/LevelScene.ts#playCutscene`, which hands the steps to `src/scenes/LevelScene.ts#playSteps`.
3. During it: empty input, dogs held still, no run time: `src/scenes/LevelScene.ts#step`, `src/scenes/LevelScene.ts#stepDogs`.
4. `tickCutscene`: skip presses, `runner.tick`; when done, mark played, close the bars, clear presses: `src/scenes/LevelScene.ts#tickCutscene`.
5. A `back` step hands the camera back to the rig: `src/scenes/LevelScene.ts#playSteps`.

Isometric levels differ in where the steps come from: `startScenes` in `LevelScene.ts` starts them, see [story](../objects/world/story.md).

## If you change this

- **Hits:** a pan step looks where an object stood on the map, not where it is now; moving actors need the planned actor steps. The HUD's children are moved by the bars.
- **Does not hit:** the save; played cutscenes last for the run only.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | places Triggers with `cutscene`, `once` and object references |

## See

- Objects: [cutscenes](../objects/look/cutscenes.md), [zones](../objects/world/zones.md), [camera](../objects/world/camera.md), [hud-scene](../objects/flow/hud-scene.md)
- Source: [src/story/runner.ts](../../src/story/runner.ts)
