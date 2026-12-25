---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Level complete: time, best, what next
entity: src/scenes/CompleteScene.ts
---

# Complete scene

Scene key `'complete'`: over the paused level. Shows the time and best time, then Next level, Play again, Level select. Also exports `clock`, the `m:ss.t` time format.

## Why this shape

The level has already saved before this opens, and passes the result in, including whether the save worked; this screen only shows it. `clock` rounds to tenths first, so 119.97 s shows 2:00.0, not 1:60.0 (tested in `src/scenes/clock.test.ts`).

## Shape

- `Result` passed in: `src/scenes/CompleteScene.ts#Result`
- `clock`: `src/scenes/CompleteScene.ts#clock`
- "Progress could not be saved" when `saved` is false: `src/scenes/CompleteScene.ts#create`
- Next and Play again call `restartRun({ level })`: `src/scenes/CompleteScene.ts#go`

## Connected to

- **owned-by:** [level-scene](level-scene.md) (`complete()` launches it)
- **joins:** [level-select-scene](level-select-scene.md) (uses `clock`), [ui](../look/ui.md)

## If you change this

- **Hits:** the `Result` fields are built in `complete()` at `src/scenes/LevelScene.ts#complete`. `clock` is also shown on level select.
- **Does not hit:** the save; it was written before this screen opened.

## Surfaces

| Surface | Role |
|---|---|
| the player | after reaching a level exit |

## See

- Source: [src/scenes/CompleteScene.ts](../../../src/scenes/CompleteScene.ts)
