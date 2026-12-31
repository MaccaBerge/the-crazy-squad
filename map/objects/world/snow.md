---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: Snow painted on isometric levels, the tracks in it, and what it does to Jonas' ice
entity: src/world/snowSurface.ts
---

# Snow

Painted per tile in the [level editor](level-editor.md), drawn as one surface with soft edges by the game and the editor alike.

## Why this shape

`snow.ts` (the data), `snowSurface.ts` (the ground's pixels) and `snowDress.ts` (snow on pictures of things) know nothing of Phaser, so both the game (`isoSnow.ts`) and the editor (`src/editor/snowArt.ts`) use them.

## Shape

- `IsoTile.snow`: 1 a dusting, 2 snow, 3 deep. Never on water
- `SnowSurface`: `paint` a tile, `tread` a footprint, `lay` fresh snow, `at` how high it is
- `dress`: snow on a picture, by what it is of
- `isoSnow`: textures of 8 × 8 tiles, repainted at most 20 times a second and only where something changed

## Connected to

- **joins:** [level-file](level-file.md) (the `snow` key), [iso](iso.md) (`IsoView` draws it), [combat](../play/combat.md) (`ICE.snowBurst`: deep freeze reaches further over snow)

## In Painterly Twilight

The same `IsoTile.snow`, where 0 is a spot that stays bare, on top of `snow` and `line` in the level's weather. The shader (`snowed` and `coated` in `glsl.ts`) draws it, nothing above does.

- `painterly/cover.ts`: how deep it lies anywhere. The shader has the same rule, so change both
- `painterly/cover.ts` also has `partOf`, how much lies there while it builds up, and `drift`
- `Stage.crowns` draws the shade of crowns, the drifts and where it melts as one picture; `Stage.veil` is the blizzard
- `painterly/coat.ts`: how early each px of a plant or prop turns white
- `painterly/tracks.ts`: footprints, as a square map of the world that `stage.ts` keeps on the graphics card
- `tracks.ts` also has `heavy`, how hard it is to walk there, and `scent`, where footprints lead a dog
- `../ice.ts`: frozen water. On water `IsoTile.snow` says how it is frozen, and `IsoTile.ice` is set only while the level is played: what asks whether water stops someone has to ask for both
- `PainterlyView.snow` has what `LevelScene` uses of `isoSnow`: `walk`, `update`, `freeze`, `lies`

## If you change this

- **Hits:** the time of day tints snow only because its pictures exist before `IsoView` collects the scenery. `valleyLight.ts` softens its dapples where snow lies.
- **Hits:** snowy copies are named `<texture>~snow1` or `~snow2`. Reflections look at how the name starts.
- **Hits:** `dress` finds roofs, leaves and treads by colour and place in the picture. New art for the cabin, cliffs or stairs needs a look.
- **Hits:** `tuftAt` (`valleyNature.ts`) leaves tufts out under snow deeper than a dusting.
- **Hits:** movement in Painterly Twilight only: `LevelScene.movePlayer`, `DogAI.step` (`wade`, `nose`), and `edgeHeight` and `fitsFeet` in `iso.ts` for ice.
- **Does not hit:** movement in the older looks, or Tiled maps.

## See

- Source: [src/world/snowSurface.ts](../../../src/world/snowSurface.ts), [src/world/isoSnow.ts](../../../src/world/isoSnow.ts), [src/world/snowDress.ts](../../../src/world/snowDress.ts), [src/world/snow.ts](../../../src/world/snow.ts)
