---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Portraits, health, ability cooldowns over the level
entity: src/scenes/HudScene.ts
---

# HUD scene

Scene key `'hud'`: the squad panel (portraits, health, ability cooldown) and the slow-mo lightning round the screen edge, drawn over the level.

## Why this shape

A separate scene never zooms or shakes with the level camera, so the panel stays crisp and still. It reads the same `Party` object the level runs, passed in on launch, and draws from it every frame.

## Shape

- `init({ party })`: `src/scenes/HudScene.ts#init`
- one container pinned bottom-left: `src/scenes/HudScene.ts#create`
- ability cooldown: `src/scenes/HudScene.ts#update`; health and down state per member: `src/scenes/HudScene.ts#update`
- slow-mo screen-edge lightning: `src/scenes/HudScene.ts#update`

## Connected to

- **owned-by:** [level-scene](level-scene.md) (launches, pauses and stops it)
- **joins:** [party](../play/party.md), [abilities](../play/abilities.md), [cutscenes](../look/cutscenes.md) (the letterbox draws into this scene)

## If you change this

- **Hits:** the cutscene letterbox moves this scene's children and draws the skip note here (`src/scenes/LevelScene.ts#playSteps`). Every overlay that leaves the level also stops `'hud'`.
- **Does not hit:** the level camera.

## Surfaces

| Surface | Role |
|---|---|
| the player | reads it while playing |

## See

- Source: [src/scenes/HudScene.ts](../../../src/scenes/HudScene.ts)
