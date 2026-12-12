---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Title, Press any key, the main menu
entity: src/scenes/TitleScene.ts
---

# Title scene

Scene key `'title'`: the game's name, the squad, "Press any key", then Continue / New game / Settings / Credits.

## Why this shape

"Press any key" gives the browser the user gesture it needs before sound can play. New game over real progress asks first, because it erases the save. The cursor returns to the item picked last (module-level `lastPick`).

## Shape

- `create({ menu })`: `menu: true` skips "Press any key" (coming back from other screens): `src/scenes/TitleScene.ts:22`
- starts title music: `src/scenes/TitleScene.ts:25`
- main menu; Continue only when a save exists, goes to `'levels'`: `src/scenes/TitleScene.ts:44`
- erase confirm: `src/scenes/TitleScene.ts:55`
- new game writes a fresh save and starts level 1: `src/scenes/TitleScene.ts:67`

## Connected to

- **joins:** [save](save.md) (reads, and writes on New game), [levels](levels.md) (the first level), [settings-scene](settings-scene.md) (launched over it, title paused), [level-select-scene](level-select-scene.md), [credits-scene](credits-scene.md), [ui](../look/ui.md) (menu, fade), [sound](../look/sound.md)

## If you change this

- **Hits:** menu labels are also `lastPick` keys, so renaming one resets where the cursor lands. Every screen that "quits to title" passes `{ menu: true }`: [pause-scene](pause-scene.md), [down-scene](down-scene.md), [level-select-scene](level-select-scene.md), [credits-scene](credits-scene.md).
- **Does not hit:** level progress logic, which lives in [save](save.md).

## Surfaces

| Surface | Role |
|---|---|
| the player | first screen after loading |

## See

- Source: [src/scenes/TitleScene.ts](../../../src/scenes/TitleScene.ts)
- Design: [docs/game-flow-blueprint.md](../../../docs/game-flow-blueprint.md)
