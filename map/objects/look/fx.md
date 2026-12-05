---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Shader filters: shimmer, shockwave
entity: src/fx/filters.ts
---

# Effects

`src/fx/`: two hand-written WebGL screen filters. A shockwave ring when slow-mo starts and ends, and a heat shimmer behind Christian while he runs in slow-mo.

## Why this shape

Filters are registered once per game. Without WebGL (the Canvas fallback) `registerFilters` returns false and the effects just skip, so nothing breaks.

## Shape

- `registerFilters`: `src/fx/filters.ts:11`
- `Shockwave`, and `shockwaveAt` (ring size and push over its life): `src/fx/shockwave.ts:10`, `src/fx/shockwave.ts:4`
- `Shimmer`: `src/fx/shimmer.ts:4`
- added to the level camera: `src/scenes/LevelScene.ts:319`
- tests: `src/fx/shockwave.test.ts`

## Connected to

- **owned-by:** [level-scene](../flow/level-scene.md)
- **joins:** [abilities](../play/abilities.md) (slow-mo starts and ends them), [tuning](../play/tuning.md) (`fxShockwave`, `waveRadius`, `waveStrength`, `waveMs`, `fxShimmer`, `shimmerStrength`)
- **looks-like-but-is-not:** slow-mo's lightning and afterimages, which are drawn with graphics in `src/abilities/` ([abilities](../play/abilities.md)).

## If you change this

- **Hits:** only the level camera; anything using `cam.filters` must allow for there being none.
- **Does not hit:** the HUD.

## Surfaces

| Surface | Role |
|---|---|
| T panel | turns each effect on or off and sizes it |

## See

- Source: [src/fx/filters.ts](../../../src/fx/filters.ts)
- Design: [docs/shader-blueprint.md](../../../docs/shader-blueprint.md)
