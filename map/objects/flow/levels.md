---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-22 (new)
description: The level list in route order
entity: src/levels.ts
---

# Levels

`LEVELS` in `src/levels.ts`: every level on the route, in order, each a `LevelDef` with an id, a name, optional music, and either a Tiled map (`map`) or a level file from the editor (`file`).

## Why this shape

Order in the array is the route: the level after a completed one unlocks. A level file with no entry needs no code: it is in `MADE`, listed after the route, always open, and unlocks nothing. Its id starts with `made:`, so it never meets an id on the route.

## Shape

- `LevelDef`, `LEVELS`: `src/levels.ts`
- `MADE`: the level files with no entry. A broken file is left out with a console error
- `levelFile`: a fresh `Level` from `public/assets/levels/`, bundled with the code
- `levelById`: both lists. `nextLevel`: what finishing a level unlocks
- tests: `src/levels.test.ts`

## Connected to

- **joins:** [preload-scene](preload-scene.md) (loads each map), [level-scene](level-scene.md), [level-select-scene](level-select-scene.md), [title-scene](title-scene.md) (New game starts `LEVELS[0]`), [save](save.md) (drops unknown ids, unlocks by order), [sound](../look/sound.md) (`music`), [level-file](../world/level-file.md)

## If you change this

- **Hits:** removing or renaming an id drops it from saves on the next load (`validate`). Reordering changes what unlocks. A `map` key must match a file in `public/assets/maps/`.
- **Hits:** the first entry is where New game starts, and it is always open.
- **Hits:** giving a level file an entry changes its id, so times saved under `made:<file>` are dropped.
- **Hits:** `quietLevels` in `vite.config.ts` keeps a saved level from reloading open pages, the editor included.
- **Does not hit:** the map files themselves.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | makes the map this entry names |
| the level editor | makes the files in `public/assets/levels/` |

## See

- Source: [src/levels.ts](../../../src/levels.ts)
- Design: [docs/game-flow-blueprint.md](../../../docs/game-flow-blueprint.md)
