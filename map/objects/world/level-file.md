---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: The isometric level format, and how a level file becomes what the game plays
entity: src/world/levelFile.ts
---

# Level file

`src/world/levelFile.ts`: reads, checks and writes `public/assets/levels/<name>.json`, and turns one into the `IsoLevel` that [iso](iso.md) levels are built from. `src/world/tileLook.ts` decides which picture each tile gets, for the game and the editor.

## Why this shape

Terrain is rows of characters, so a change reads as a map in a diff. Looks picked by hand are kept apart from the terrain, so they never change where the squad can walk. Only a level above 128 × 128 is packed (`src/world/compact.ts`), or its file would be very long. That is not how levels are made small for saving and sharing: `server/pack.ts` does that to the whole text ([how](../../../docs/level-packing.md)). It guesses from the keys and rows here, so when they change it still works, but may pack worse.

## Shape

- `readLevel`, `writeLevel`: file to `Level` and back. `readLevel` throws a message a level builder can read
- `toIsoLevel`: a `Level` as the game plays it
- `surveyWay` and `problems` ([way.ts](../../../src/world/way.ts)): where the squad can walk, and what would stop it from finishing
- `checkSteps` (`src/editor/checkView.ts`) and `surveySteps`: the same in small pieces (`src/slices.ts`), for big levels in the editor
- `light` (`src/world/lighting.ts`): the hour, whether time passes, the mist and the mood; `lamp` on a light is its own settings
- `weather` (`src/world/levelWeather.ts`): the rain and the wind. Each later feature reads and writes its own key in its own file; `levelFile.ts` only calls it
- `trails` (`src/world/trails.ts`): trails the Trail tab made, with what they changed. Only the editor reads them (`trail.ts`); things grown for one have its number in `made`, from the same numbers as `groves`
- `limits` (`src/world/limits.ts`): no-go areas, areas to stay inside (`stay`), and what is said at them. `Limits` stops the squad in `fitsFeet`, `steer` has them halt before it, `LevelScene.warn` shows the line, `way.ts` closes the tiles for Checks
- `snow` (`src/world/snow.ts`): how deep snow lies per tile, kept on the tiles as `IsoTile.snow`
- `tall` (`src/world/tallGrass.ts`): where tall grass grows, kept on the tiles as `IsoTile.tall`
- `id`, `opens`, `scene` on things ([story](story.md)): `problems` walks through gates the squad can open
- `dog`, `group` on things ([enemies](enemies.md)): patrols, sight and groups that arrive
- `secret` on things ([secrets](secrets.md)): what a hidden path looks like, and what a chest holds
- `plant` on things, and `wild` ([plants](plants.md)): sizes, colours, and how much grows by itself
- `dx`, `dy` on things (`src/world/offGrid.ts`): how far something stands from the middle of its tile. `offOf`, `cornerOf` and `spotOf` read it, for plants too; `isLoose` says what can stand off the grid
- `inside` on a cabin ([rooms](rooms.md)): its room, a small level of its own. `toIsoLevel` and `problems` work on the level and its rooms together
- `chosenLevel` (`src/world/chosenLevel.ts`): the level in the URL, `&level=<name>` or `&level=draft`
- `floor` (`src/world/twilight.ts`): the twilight look's kinds of ground, kept on the tiles as `IsoTile.floor`. Earth is a path too
- `soil`, `groves`, `keep` ([painterly](painterly.md)): ground on tile corners, planted areas and protected ground of a Painterly Twilight level
- `src/world/look.ts`: which art set is drawn, set by `useLook` when a level opens

## Connected to

- **joins:** [iso](iso.md), [zones](zones.md), [dog-kinds](../dogs/dog-kinds.md) (names in `things`), [level-editor](level-editor.md), [story](story.md)

## If you change this

- **Hits:** every file in `public/assets/levels/` and every level saved in a builder's browser. Add keys with a default. A level is written with the lowest `format` that has everything it uses, so an editor from before refuses it instead of dropping it. For a new key, add the next format in `writeLevel` and let `readLevel` accept it.
- **Hits:** saved treats are remembered by tile. Moving one makes it a new treat, and so does land added on the west or north side (`src/editor/enlarge.ts`).
- **Hits:** `MAX_SIZE` is part of `placeId`. Raising it renumbers the places past the 64th tile, so found treats there are forgotten.
- **Hits:** `tileLook.ts` changes the look of the test level too.
- **Does not hit:** Tiled maps.

## Surfaces

| Surface | Role |
|---|---|
| level select | lists every level file ([levels](../flow/levels.md)) |
| `?map=iso&level=<name>` | plays a level file |
| `npm test` | checks every level file can be finished |

## See

- Source: [src/world/levelFile.ts](../../../src/world/levelFile.ts), [src/world/tileLook.ts](../../../src/world/tileLook.ts), [src/world/chosenLevel.ts](../../../src/world/chosenLevel.ts)
