---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Grass, trees, leaves, hanging things, wind and weather
entity: src/nature/grass.ts
---

# Nature

`src/nature/`: the living world. Moving grass, trees with swaying leaf clumps, falling leaves (the Painterly look has its own `leaves.ts`, with the same fall), signs, flags and washing lines, one shared wind, and each level's weather light.

## Why this shape

One deterministic wind field drives everything that sways, so grass, leaves and flags agree. All of it is drawn on the palette by code or from PixelLab tree images, so it stays pixel-perfect: grass switches between pre-drawn lean poses instead of rotating. Anything with a body pushes grass aside through a `Force`, so the grass doesn't need to know what made it.

## Shape

- wind field: `src/nature/wind.ts`
- weather presets (wind plus `light`), one per level, set by the map's `weather` property: `src/nature/weather.ts#WEATHER`, read at `src/scenes/LevelScene.ts#createTopDown`
- grass from the map's Grass layer: `src/nature/grass.ts`, built at `src/scenes/LevelScene.ts#createTopDown`
- trees from the Trees layer: `src/nature/trees.ts`, types in `src/nature/treeTypes.ts#TREE_TYPES`, built at `src/scenes/LevelScene.ts#createTopDown`
- falling leaves: `src/nature/leaves.ts#FallingLeaves`, motion in `src/nature/leafFall.ts`
- signs, flags, washing lines from the Hanging layer: `src/nature/hanging.ts#Hanging`, drawings in `src/nature/hangingShapes.ts`
- weather light over the level: `src/nature/weatherLook.ts#WeatherLook`
- `footForce`: `src/nature/forces.ts#footForce`
- tests: `grass`, `wind`, `weather`, `leafFall`, `treeTypes`, `hangingShapes` (`.test.ts`), and palette checks in `bladeShapes.palette.test.mjs`, `trees.palette.test.mjs`, `leafClumps.test.mjs`

## Connected to

- **owned-by:** [level-scene](../flow/level-scene.md)
- **joins:** [map-loading](../world/map-loading.md) (Grass, Trees, Hanging layers), [tuning](../play/tuning.md) (weather values), [pathfinding](../dogs/pathfinding.md) (tree trunks block paths and sight), [preload-scene](../flow/preload-scene.md) (tree images)

## If you change this

- **Hits:** a new weather preset needs a name `maps.test.ts` accepts. Tree trunks are physics bodies and path blockers. Art must stay on the palette; the palette tests fail otherwise.
- **Does not hit:** the HUD; weather light only tints the level scene.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | Grass areas, Trees points, Hanging objects, the map's `weather` |
| `npm run art` | builds autumn tree recolours (`art/trees/autumn.mjs`) |

## See

- Source: [src/nature/grass.ts](../../../src/nature/grass.ts)
- Design: [docs/nature-blueprint.md](../../../docs/nature-blueprint.md)
