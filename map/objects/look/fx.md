---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Shader filters: shimmer, shockwave, wind
entity: src/fx/filters.ts
---

# Effects

`src/fx/`: hand-written WebGL filters. Two on the level's screen: a shockwave ring when slow-mo starts and ends, and a heat shimmer behind Christian while he runs in slow-mo. One on single images: wind, which waves the hair and Christian's headband on the title by a map made by `art/title.mjs`.

## Why this shape

Filters are registered once per game. Without WebGL (the Canvas fallback) `registerFilters` returns false and the effects just skip, so nothing breaks.

## Shape

- `registerFilters`: `src/fx/filters.ts:11`
- `Shockwave`, and `shockwaveAt` (ring size and push over its life): `src/fx/shockwave.ts:10`, `src/fx/shockwave.ts:4`
- `Shimmer`: `src/fx/shimmer.ts:4`
- `Wind`: `src/fx/wind.ts:8`, on the title's cut-outs in `SquadTitle.layers` (`src/scenes/title/squadTitle.ts`)
- added to the level camera: `src/scenes/LevelScene.ts:364`
- tests: `src/fx/shockwave.test.ts`

## Connected to

- **owned-by:** [level-scene](../flow/level-scene.md), [title-scene](../flow/title-scene.md) (wind)
- **joins:** [abilities](../play/abilities.md) (slow-mo starts and ends them), [tuning](../play/tuning.md) (`fxShockwave`, `waveRadius`, `waveStrength`, `waveMs`, `fxShimmer`, `shimmerStrength`)
- **looks-like-but-is-not:** slow-mo's lightning and afterimages, which are drawn with graphics in `src/abilities/` ([abilities](../play/abilities.md)).

## If you change this

- **Hits:** the level camera and the title's four; anything using filters must allow for there being none.
- **Does not hit:** the HUD.

## Surfaces

| Surface | Role |
|---|---|
| T panel | turns each effect on or off and sizes it |

## See

- Source: [src/fx/filters.ts](../../../src/fx/filters.ts)
- Design: [docs/shader-blueprint.md](../../../docs/shader-blueprint.md)
