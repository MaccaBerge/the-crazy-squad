---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The level list in route order
entity: src/levels.ts
---

# Levels

`LEVELS` in `src/levels.ts`: every level in route order, each a `LevelDef` with an id, a map key, a name and optional music.

## Why this shape

Order in the array is the route: the level after a completed one unlocks. Adding a level is a Tiled map plus one entry here. The two entries now are test maps until the first real level exists.

## Shape

- `LevelDef`: `src/levels.ts:2`
- `LEVELS`: `src/levels.ts:10`
- `levelById`: `src/levels.ts:15`
- tests: `src/levels.test.ts`

## Connected to

- **joins:** [preload-scene](preload-scene.md) (loads each map), [level-scene](level-scene.md), [level-select-scene](level-select-scene.md), [title-scene](title-scene.md) (New game starts `LEVELS[0]`), [save](save.md) (drops unknown ids, unlocks by order), [sound](../look/sound.md) (`music`)

## If you change this

- **Hits:** removing or renaming an id drops it from saves on the next load (`validate`). Reordering changes what unlocks. A `map` key must match a file in `public/assets/maps/`.
- **Does not hit:** the map files themselves.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | makes the map this entry names |

## See

- Source: [src/levels.ts](../../../src/levels.ts)
- Design: [docs/game-flow-blueprint.md](../../../docs/game-flow-blueprint.md)
