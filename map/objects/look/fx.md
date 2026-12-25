---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Shader filters: shimmer, shockwave, wind, reflection, lit edges
entity: src/fx/filters.ts
---

# Effects

`src/fx/`: hand-written WebGL filters. Two on the level's screen: a shockwave ring when slow-mo starts and ends, and a heat shimmer behind Christian while he runs in slow-mo. On the title: wind on single images, which waves the hair and Christian's headband by a map made by `art/title.mjs`, and a live reflection on a layer of the whole world, which mirrors it into the water.

## Why this shape

Filters are registered once per game. Without WebGL (the Canvas fallback) `registerFilters` returns false and the effects just skip, so nothing breaks.

## Shape

- `registerFilters`: `src/fx/filters.ts#registerFilters`
- `Shockwave`, and `shockwaveAt` (ring size and push over its life): `src/fx/shockwave.ts#Shockwave`, `src/fx/shockwave.ts#shockwaveAt`
- `Shimmer`: `src/fx/shimmer.ts#Shimmer`
- `Wind`: `src/fx/wind.ts#Wind`, on the title's cut-outs in `SquadTitle.layers` (`src/scenes/title/squadTitle.ts`)
- `Reflect`: `src/fx/reflect.ts#Reflect`, on the title's world layer (everything under depth 4.5); a Layer's filter copies the camera's zoom but not its origin, so the title sets that itself
- `Edges`: `src/fx/edges.ts#Edges`, lights the lines in an image's own picture (its outline and the lines inside it) in one colour; on the title, each of the four's lines while they're in focus (`lineLight` in `src/scenes/title/squadTitle.ts` sets how bright, in their own flicker)
- `wholeTextures`: `src/fx/wholeTextures.ts`, not an effect but a repair of Phaser 4.2's texture shader, which dropped blocks of swaying trees. Delete it when Phaser goes to 4.3
- added to the level camera: `src/scenes/LevelScene.ts#create`
- tests: `src/fx/shockwave.test.ts`

## Connected to

- **owned-by:** [level-scene](../flow/level-scene.md), [title-scene](../flow/title-scene.md) (wind, reflection, lit edges)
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
