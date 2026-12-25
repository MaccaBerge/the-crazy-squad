---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Entity objects in a map to game objects
entity: src/world/spawner.ts
---

# Spawner

`spawnEntities` in `src/world/spawner.ts`: calls a factory for each object on the Entities layer, by its Tiled class.

## Why this shape

The level passes one factory per class, so adding a kind of thing to maps is one entry. An object with no factory logs a warning instead of crashing.

## Shape

- `props` (Tiled's property list to an object): `src/world/spawner.ts#props`
- `spawnEntities`: `src/world/spawner.ts#spawnEntities`
- the level's factories (PlayerSpawn, CameraPoint, Dog): `src/scenes/LevelScene.ts#createTopDown`

## Connected to

- **joins:** [map-constants](map-constants.md) (`ENTITY_TYPES`), [level-scene](../flow/level-scene.md), [dog-kinds](../dogs/dog-kinds.md), [cutscenes](../look/cutscenes.md) (CameraPoints)

## If you change this

- **Hits:** every map's entities.
- **Does not hit:** zones, which are read separately by [zones](zones.md).

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | places entities |

## See

- Source: [src/world/spawner.ts](../../../src/world/spawner.ts)
