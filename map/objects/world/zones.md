---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Checkpoints, level exits, cutscene triggers
entity: src/world/zones.ts
---

# Zones

`src/world/zones.ts`: rectangles on a map's Zones layer that do something when the active character's feet walk in: Checkpoint, LevelExit, Trigger (plays a cutscene).

## Why this shape

Rectangles checked against one character's feet are all the game needs now; polygons, enter/exit events and several players come when a zone needs them. A Trigger's Tiled properties (`cutscene`, `once`, object names) come through as `props`.

## Shape

- `Zone`: `src/world/zones.ts#Zone`
- `readZones` (unknown classes skipped): `src/world/zones.ts#readZones`
- `Checkpoint` (position, active member, hp, run time, reached): `src/world/zones.ts#Checkpoint`
- `reviveHp` (anyone down comes back at half): `src/world/zones.ts#reviveHp`
- what each kind does: `checkZones`, `src/scenes/LevelScene.ts#checkZones`
- tests: `src/world/zones.test.ts`, `src/world/maps.test.ts`

## Connected to

- **joins:** [level-scene](../flow/level-scene.md), [cutscenes](../look/cutscenes.md) (Triggers), [map-constants](map-constants.md), [complete-scene](../flow/complete-scene.md) (via LevelExit)

## If you change this

- **Hits:** the `Checkpoint` shape travels through `restartRun` from [pause-scene](../flow/pause-scene.md) and [down-scene](../flow/down-scene.md). A Trigger naming a missing cutscene fails `maps.test.ts`.
- **Does not hit:** the save; checkpoints last only for the run.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | draws zones |

## See

- Source: [src/world/zones.ts](../../../src/world/zones.ts)
- Design: [docs/world-blueprint.md](../../../docs/world-blueprint.md)
