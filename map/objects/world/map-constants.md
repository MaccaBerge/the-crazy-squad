---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Tile size, layer and object names Tiled must use
entity: src/world/constants.ts
---

# Map constants

`src/world/constants.ts`: the 16 px tile, the layer names, the object classes a map may use, the tilesets, and the draw depths.

## Why this shape

Names here must match Tiled exactly, and `src/world/maps.test.ts` fails on any map that uses another. Depth puts actors at 1000 + feet y, so whoever is lower on screen draws in front.

## Shape

- `TILE = 16`: `src/world/constants.ts#TILE`
- `TILE_LAYERS`, `COLLISION_LAYERS`, `MAP_LAYERS`: `src/world/constants.ts#TILE_LAYERS`
- `ENTITY_TYPES` (PlayerSpawn, Dog, CameraPoint): `src/world/constants.ts#ENTITY_TYPES`
- `ZONE_TYPES` (Checkpoint, LevelExit, Trigger): `src/world/constants.ts#ZONE_TYPES`
- `TILESETS`: `src/world/constants.ts#TILESETS`
- `DEPTH`: `src/world/constants.ts#DEPTH`

## Connected to

- **joins:** [map-loading](map-loading.md), [spawner](spawner.md), [zones](zones.md), [grid](grid.md), and nearly every drawn thing (`DEPTH`)

## If you change this

- **Hits:** a new entity class needs a factory in the level's `spawnEntities` call (`src/scenes/LevelScene.ts#createTopDown`); a new zone kind needs handling in `checkZones`. Renaming a name breaks every map that uses it.
- **Does not hit:** saved progress.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | must use these names |

## See

- Source: [src/world/constants.ts](../../../src/world/constants.ts)
- Design: [docs/world-blueprint.md](../../../docs/world-blueprint.md)
