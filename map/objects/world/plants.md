---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: Sizes and colours of plants, wild plants, and the editor's planting brush
entity: src/world/plants.ts
---

# Plants

`src/world/plants.ts`: how one plant differs from the usual (size, colour), and how much grows by itself (`Wild`). `src/editor/grow.ts` decides what the Plants brush grows where.

## Why this shape

What the brush grows is saved as ordinary things, so the game knows nothing of brushes or mixes. Wild plants are not saved: `valleyNature.ts` works them out from the land, for the game and the editor alike.

## Shape

- `readPlant`, `writePlant`, `readWild`, `writeWild`: from and to the level file. As usual is left out
- `recolour`: paints a plant's pixels in another colour. The game keeps the result as a texture named `<picture>~<colour>`
- `grow`, `Planting`, `clearPlants`, `keepWild` (`src/editor/grow.ts`): the brush, the area that follows the settings, and wild plants made into things
- `onlyInView` (`src/world/inView.ts`): takes plants out of view off the display list, so a big forest stays quick

- `plantArt`, `plantKey`, `wildArt` (`valleyNature.ts`): which picture a plant has. In the twilight look the texture is `<usual key>~twilight`, and wild heather and rocks have smaller pictures

## Connected to

- **joins:** [level-file](level-file.md) (`plant` on things, `wild`), [iso](iso.md) (`trunksNear`), [level-editor](level-editor.md), [nature](../look/nature.md)

## If you change this

- **Hits:** every saved level, if the wild plants' rules or seed change: ferns and rocks move.
- **Hits:** code that looks up a plant by its texture name. Match the part before the first `~`, as `summerPalette.ts` and `valleyWeather.ts` do.
- **Hits:** `terrainShadows.ts`. With more than `WOOD` trees near the view, still shadows are refreshed in turns.
- **Does not hit:** where the squad can walk. A trunk blocks the same however big or small its tree is drawn.

## See

- Source: [src/world/plants.ts](../../../src/world/plants.ts), [src/editor/grow.ts](../../../src/editor/grow.ts), [src/editor/plantPanel.ts](../../../src/editor/plantPanel.ts), [src/world/inView.ts](../../../src/world/inView.ts)
