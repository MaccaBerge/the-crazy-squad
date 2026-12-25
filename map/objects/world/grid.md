---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Tile and world coordinates
entity: src/world/grid.ts
---

# Grid

`src/world/grid.ts`: pixel to tile index, and tile index to the pixel at the tile's centre.

## Why this shape

Two one-liners on `TILE`, so nothing else divides by 16 by hand.

## Shape

- `toTile`: `src/world/grid.ts#toTile`
- `tileCenter`: `src/world/grid.ts#tileCenter`

## Connected to

- **joins:** [map-constants](map-constants.md), [dog-ai](../dogs/dog-ai.md), [level-scene](../flow/level-scene.md)

## If you change this

- **Hits:** where dogs turn tiles into positions, and the level.
- **Does not hit:** `rectFree` in [collision](collision.md), or [pathfinding](../dogs/pathfinding.md), which divide by `TILE` themselves.

## Surfaces

| Surface | Role |
|---|---|
| none | |

## See

- Source: [src/world/grid.ts](../../../src/world/grid.ts)
