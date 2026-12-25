---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Tiled maps to layers and colliders
entity: src/world/loadMap.ts
---

# Map loading

`src/world/loadMap.ts`: queues a Tiled map (`public/assets/maps/<key>.tmj`) and its tilesets, then builds its tile layers, collision and world bounds.

## Why this shape

Layers are made by name, in a fixed order, so a map may leave out layers it doesn't need. Tiles block movement through a `collides` property set in Tiled, only on the Ground and Walls layers.

## Shape

- `preloadMap`: `src/world/loadMap.ts#preloadMap`
- `loadMap` returns `{ map, layers, colliders }`: `src/world/loadMap.ts#loadMap`
- the level's `solid` test from the colliders: `src/scenes/LevelScene.ts#createTopDown`
- map rules are checked in `src/world/maps.test.ts` (layer names, zones, triggers, one PlayerSpawn, trees, weather, hanging things)

## Connected to

- **joins:** [map-constants](map-constants.md), [preload-scene](../flow/preload-scene.md), [level-scene](../flow/level-scene.md), [spawner](spawner.md), [zones](zones.md), [nature](../look/nature.md) (Grass, Trees, Hanging layers)

## If you change this

- **Hits:** a new tileset needs its name in `TILESETS` and a PNG in `public/assets/tilesets/`. Collision changes reach the squad, dog paths and sight.
- **Does not hit:** the object layers; those are read by [spawner](spawner.md), [zones](zones.md) and [nature](../look/nature.md).

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | makes the maps, see [tiled/](../../../tiled/) |

## See

- Source: [src/world/loadMap.ts](../../../src/world/loadMap.ts)
- Design: [docs/world-blueprint.md](../../../docs/world-blueprint.md)
