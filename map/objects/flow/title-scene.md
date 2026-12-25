---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Title (the Shadowpaw poster, alive, between black bars), Press any key, the main menu
entity: src/scenes/TitleScene.ts
---

# Title scene

Scene key `'title'`: the Shadowpaw poster, alive (`src/scenes/title/squadTitle.ts`): a ChatGPT painting shown whole, as big as the window allows, between black bars, in the sharp view, with Shadowpaw's eyes burning and the wind in his fur and in the cape, tail and fur outline of the Shadowpaw below (each cut out of the painting at runtime with its own wind map), lightning running along the spear's own lines the way Christian's does, in the spear's purple, its light bleeding into the water below its foot as a wavering column, the water shimmering and mirroring it all live, the embers and each one's sparks included (a [reflection](../look/fx.md) shader; without WebGL the painted one shows), the four breathing, swaying, blinking, with wind in their hair (each a cut-out over a patch of filled-in sky); hover or left / right puts the light on one of the four (they lean in and a soft glow in their colour spills round them; the lines of their own picture (traced once by `edgePaths`, `src/scenes/title/paths.ts`, tested) [glow](../look/fx.md) in their colour, each flickering in their own way, and their energy runs along them, bursting out as they're picked: for Marcus, code in his cyan raining down over his silhouette and data pulses streaming out of his laptop, whose flickering light falls on him (a texture made from his picture; his lines and whole-body tint stay dark), lightning for Christian, spot welds that leave cooling patches on Kristian, who also gets grubby with oil smears and dust kept on his own pixels (his lines don't glow, so it doesn't read like Christian's); Jonas gets falling snow instead, and ice creeping round the edge of his bandy stick (traced by `regionOutline`), the rest dims, their name and how to open their card show bottom right; the name shown is what the squad calls them, `nick` in `WHO`: Macca, Wrightern, Kren and Jonas, while `name` stays the key for their art and card text); a click on one, C or the pad's Y opens their character card (a hint under the caption says so; left / right flips it, any other press or click shuts it, and the menu steps aside while it's open); the logo on the water, "Press any key" then Continue / New game / Settings / Credits bottom left; on a tall screen (a phone) with room in the black bar below the painting, the name, hint and menu go there instead, centred, so none of the painting is covered (`menu` takes a depth for it, `src/ui/menu.ts`).

## Why this shape

"Press any key" gives the browser the user gesture it needs before sound can play. New game over real progress asks first, because it erases the save. The cursor returns to the item picked last (module-level `lastPick`).

## Shape

- `create({ menu })`: `menu: true` skips the intro and "Press any key" (coming back from other screens): `src/scenes/TitleScene.ts#create`
- starts title music: `src/scenes/TitleScene.ts#create`
- switches to the sharp view (`nativeView`, `src/view.ts`: one game px per CSS px), gives the normal view back on shutdown, restarts on resize just as it was (no intro again; the menu or the erase question with the cursor where it was, the one in focus, an open card), not while fading out to another screen, and with Settings open over it only once they shut: `src/scenes/TitleScene.ts`
- left / right (A / D, d-pad, stick) move the focus in both stages; they never count as "any key": `src/scenes/TitleScene.ts#create`
- the first press during the intro only skips it
- main menu; Continue only when a save exists, goes to `'levels'`: `src/scenes/TitleScene.ts#mainMenu`
- erase confirm: `src/scenes/TitleScene.ts`; a card opened over it (or over the menu) gives it back as it was when it shuts
- new game writes a fresh save and starts level 1: `src/scenes/TitleScene.ts#newGame`
- the poster: `SquadTitle` at `src/scenes/title/squadTitle.ts#SquadTitle`, its camera zoomed by `uiView` so text and effects stay chunky; where the painting goes on screen is `posterFit` (`src/scenes/title/fit.ts`, tested): all of it, as big as fits, in the middle, with black bars round it (top and bottom on a tall window, the sides on a wide one; the camera is scrolled so the painting's corner is 0, 0); art loaded by `preloadTitle` (`src/scenes/title/squadTitle.ts#preloadTitle`) from `public/assets/title/` (`poster.webp`, the ChatGPT painting; `logo.png`, a PixelLab cut-out; and, made by `npm run art:title` (`art/title.mjs`) from the painting and PixelLab's cut-outs in `art/pixellab/title/`, for each of the four `<name>.png` (them, cut out), `<name>-fill.png` (the sky behind), `<name>-lit.png` (what their hover glow is drawn from, fading out above where they melt into the clouds), `<name>-blink.png` (eye shut) and `<name>-wind.png` (the [wind](../look/fx.md) map), plus `spear.png` (Shadowpaw's spear and paw, laid in front of Christian so he moves behind it); rebuild them if the painting changes
- the character card: `Card` (`src/scenes/title/card.ts`), its words from [the characters blueprint](../../../docs/characters-abilities-blueprint.md) §3, its portrait `card-<name>.png`, the full-body ChatGPT art from `art/concepts/ref/` with the grey keyed out by `npm run art:title`
- Shadowpaw's eyes blaze and the world darkens after `IDLE_EYES` s with no input (mouse movement counts as input)

## Connected to

- **joins:** [save](save.md) (reads, and writes on New game), [levels](levels.md) (the first level), [settings-scene](settings-scene.md) (launched over it, title paused; it zooms itself with `uiView` to read in the sharp view), [level-select-scene](level-select-scene.md), [credits-scene](credits-scene.md), [ui](../look/ui.md) (menu, fade), [sound](../look/sound.md) (each member's focus sound), [preload-scene](preload-scene.md) (loads the title art), [boot](boot.md) (the view)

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
