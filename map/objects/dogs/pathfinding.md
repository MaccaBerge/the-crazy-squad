---
type: object
cluster: dogs
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Grid paths, line of sight, pack spacing
entity: src/ai/path.ts
---

# Pathfinding

`src/ai/path.ts` and `src/ai/separation.ts`: A* paths on the tile grid, line of sight, and how a pack spreads round its target.

## Why this shape

A* is enough for a few dogs, and paths are smoothed so dogs don't zigzag cell by cell. Packmates push apart softly and take evenly spread spots on a ring round you, keeping the order they stand in, so nobody crosses the circle.

## Shape

- `src/ai/isoNavigation.ts` supplies the isometric A* edge check, full-footprint shortcuts, sight, melee lines and per-dog route cache. See `src/ai/isoNavigation.test.ts` for the generated map pursuits.

- `src/ai/flood.ts`: the search in isometric levels. It spreads out from the goal, so one search does for a pack, and it can stop and go on later. `IsoNavigation.hunt` shares it between dogs that chase, `route` is for one dog alone (last seen spot, patrol), and `tick` gives the pack 1000 tiles to look over in each physics step. Tests: `src/ai/flood.test.ts`
- `findPath` is only for the older top-down maps (limit 4000 cells): `src/ai/path.ts#findPath`
- `clearLine` (can a feet box slide straight): `src/ai/path.ts#clearLine`
- `lineOfSight` (a thin ray every 4 px): `src/ai/path.ts#lineOfSight`
- `separation`: `src/ai/separation.ts#separation`
- `ringSlots`: `src/ai/separation.ts#ringSlots`
- the level builds the grids (walls, trees, standing dogs): `src/scenes/LevelScene.ts#createTopDown`, `src/scenes/LevelScene.ts#buildNav`
- tests: `src/ai/path.test.ts`, `src/ai/separation.test.ts`

## Connected to

- **joins:** [dog-ai](dog-ai.md), [collision](../world/collision.md) (`SolidAt`), [map-constants](../world/map-constants.md) (`TILE`), [tuning](../play/tuning.md) (`packSpace`, `packPush`, `packRing`)

## If you change this

- **Hits:** every fighting dog's movement and sight.
- **Hits:** the editor's "How the dogs run" and the check for dogs that can't get out (`dogRouteSteps` in `src/world/checks.ts`), which use the same search. Both count the ice paths the squad can freeze (`frozen` in `src/world/way.ts`) as frozen.
- **Watch out:** a shared search is used for a second or more after the land changed, longer if it is big.
- **Does not hit:** the squad's collision, which is Arcade physics.

## Surfaces

| Surface | Role |
|---|---|
| none | |

## See

- Source: [src/ai/path.ts](../../../src/ai/path.ts)
