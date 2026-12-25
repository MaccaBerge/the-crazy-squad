---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Pause menu and the controls list
entity: src/scenes/PauseScene.ts
---

# Pause scene

Scene key `'pause'`: over the paused level and HUD. Resume, back to checkpoint (or restart), Settings, Quit to title, and the controls.

## Why this shape

It runs on top, so the level keeps its state underneath. The controls list is here so a friend who picks up the game can learn them.

## Shape

- resume stops this scene and resumes `'level'` and `'hud'`; Esc, B or P also resume: `src/scenes/PauseScene.ts#resume`
- the menu: `src/scenes/PauseScene.ts#create`
- the controls text, written by hand: `src/scenes/PauseScene.ts#create`

## Connected to

- **owned-by:** [level-scene](level-scene.md) (launches it)
- **joins:** [settings-scene](settings-scene.md), [title-scene](title-scene.md), [ui](../look/ui.md)

## If you change this

- **Hits:** the controls text is not read from the bindings: change a key in [input](../play/input.md) and update this text by hand.
- **Does not hit:** the save.

## Surfaces

| Surface | Role |
|---|---|
| the player | Esc, P or Start in a level |

## See

- Source: [src/scenes/PauseScene.ts](../../../src/scenes/PauseScene.ts)
