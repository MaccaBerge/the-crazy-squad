---
type: process
status: verified
verified: 2026-12-05 99f8182
description: What a person does to add a level, and what checks it
consumes: [../objects/world/map-constants.md]
produces: [../objects/flow/levels.md]
---

# Add a level

The steps a person follows to put a new level in the game.

## Input → Movement → Output

A map made in Tiled, using only the layer and object names the game knows. It goes in `public/assets/maps/`, gets one entry in `LEVELS`, and the tests check both. The level then appears in level select, unlocked once the one before it is finished.

## Why this shape

Adding a level is data, not code, so Christian can do it. The tests catch the mistakes that would otherwise only show in play: an unknown layer or class, a missing PlayerSpawn, a Trigger naming a cutscene that doesn't exist, a level entry with no map.

## Steps

1. Make the map in Tiled with the project in `tiled/`: 16 px tiles, embedded tilesets, names from `src/world/constants.ts#TILE_LAYERS`.
2. Save it as `public/assets/maps/<map>.tmj`.
3. Add `{ id, map, name, music? }` to `LEVELS` in route order: `src/levels.ts#LEVELS`.
4. Run `npm test`: `src/world/maps.test.ts` checks the map, `src/levels.test.ts` checks every level has a map and ids are unique.
5. Try it with `?map=<map>`, or from level select.

## Isometric levels

1. Run `npm run dev` and open `/editor.html`.
2. Build the level. A new one opens on Land's Random tab, with landscapes to begin from. Checks, beside Play, lists anything that would stop the squad from finishing.
3. Choose "Save into the game" in Settings, This Mac. It writes `public/assets/levels/<name>.json`. A file from someone else goes in through "Open file", or straight into that folder.
4. Levels from the Mac app come through Share, "Put in the game" ([shared project](../../docs/shared-project.md)). For those in the old shared folder (Settings, This Mac), run `npm run levels`. It checks everything in the shared iCloud folder and copies it in. It leaves alone a level with uncommitted changes here.
5. Run `npm test`, and play it at `?map=iso&level=<name>`. It is in level select too, after the route.
6. To give it a place on the route, add `{ id, file: '<name>', name, music? }` to `LEVELS`.

## If you change this

- **Hits:** where the entry goes decides what unlocks it. Changing an existing id drops it from saves.
- **Does not hit:** any code, unless the map needs a new entity class, zone kind or tileset.

## Surfaces

| Surface | Role |
|---|---|
| Christian | makes maps |

## See

- Objects: [levels](../objects/flow/levels.md), [map-constants](../objects/world/map-constants.md), [map-loading](../objects/world/map-loading.md), [zones](../objects/world/zones.md)
- Source: [src/levels.ts](../../src/levels.ts)
