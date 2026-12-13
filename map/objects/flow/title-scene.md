---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Title (the squad line-up, holograms that come alive), Press any key, the main menu
entity: src/scenes/TitleScene.ts
---

# Title scene

Scene key `'title'`: the squad line-up (`src/scenes/title/squadTitle.ts`): the four stand in formation (outer two nearer, a gap in the middle) as blue holograms before Shadowpaw's castle, which fills the screen; hover or left / right materialises one in full colour with their own effects; the logo above, then "Press any key" and Continue / New game / Settings / Credits under the formation.

## Why this shape

"Press any key" gives the browser the user gesture it needs before sound can play. New game over real progress asks first, because it erases the save. The cursor returns to the item picked last (module-level `lastPick`).

## Shape

- `create({ menu })`: `menu: true` skips the intro and "Press any key" (coming back from other screens): `src/scenes/TitleScene.ts:23`
- starts title music: `src/scenes/TitleScene.ts:25`
- asks for a view of at least `NEED` game px (`src/view.ts`), gives the normal view back on shutdown, restarts on resize: `src/scenes/TitleScene.ts:26`
- left / right (A / D, d-pad, stick) move the focus in both stages; they never count as "any key": `src/scenes/TitleScene.ts:38`
- the first press during the intro only skips it
- main menu; Continue only when a save exists, goes to `'levels'`: `src/scenes/TitleScene.ts:63`
- erase confirm: `src/scenes/TitleScene.ts:75`
- new game writes a fresh save and starts level 1: `src/scenes/TitleScene.ts:87`
- the line-up: `SquadTitle` at `src/scenes/title/squadTitle.ts:78`; art loaded by `preloadTitle` (`src/scenes/title/squadTitle.ts:31`), built by `npm run art:title` (`art/title.mjs`) from the ChatGPT paintings `art/concepts/ref/squad-*.webp` (grey keyed out, hologram copies baked), the PixelLab castle `art/concepts/ref/castle-pixellab.png` and the logo cut-out in `art/concepts/ref/cutouts/`
- Shadowpaw's eyes open after `IDLE_EYES` s with no input (mouse movement counts as input)

## Connected to

- **joins:** [save](save.md) (reads, and writes on New game), [levels](levels.md) (the first level), [settings-scene](settings-scene.md) (launched over it, title paused), [level-select-scene](level-select-scene.md), [credits-scene](credits-scene.md), [ui](../look/ui.md) (menu, fade), [sound](../look/sound.md) (each member's focus sound), [preload-scene](preload-scene.md) (loads the title art), [boot](boot.md) (the view)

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
