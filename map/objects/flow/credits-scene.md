---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Credits
entity: src/scenes/CreditsScene.ts
---

# Credits scene

Scene key `'credits'`: who made the game. Any key, click or pad button goes back to the title menu.

## Why this shape

Input waits 300 ms, so the press that opened Credits doesn't close it.

## Shape

- names: `src/scenes/CreditsScene.ts#create`
- delayed input: `src/scenes/CreditsScene.ts#create`

## Connected to

- **joins:** [title-scene](title-scene.md), [gamepad](../play/gamepad.md), [ui](../look/ui.md)

## If you change this

- **Hits:** nothing else.
- **Does not hit:** the save.

## Surfaces

| Surface | Role |
|---|---|
| the player | from the title |

## See

- Source: [src/scenes/CreditsScene.ts](../../../src/scenes/CreditsScene.ts)
