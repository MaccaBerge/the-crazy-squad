---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-22 (new)
description: Puzzle actions (hack, repair, freeze) and the doors they open
entity: src/world/puzzles.ts
---

# Puzzles

`Puzzle` and `Door` objects on a map's Entities layer (`src/world/puzzles.ts`). A puzzle has a `verb` (hack, repair, freeze, speed) and `opens`, an object reference to a door. Only the squad member with that `verb` (`CharacterDef.verb`: Marcus hack, Kristian repair, Jonas freeze, Christian speed) can work it: F (pad B) at it, then standing still for `WORK[verb]` s. Anyone else is told whose job it is. Jonas can also freeze from range: an ice ball passing over a freeze puzzle, or a deep freeze burst near it, solves it. A solved puzzle opens its door: a `gate` fades away, `water` freezes over into a path. Isometric levels place both in the [level editor](../world/level-editor.md); there a puzzle can open many doors, and a closed gate is a fact of the tile (`IsoTile.gate`), set by `syncGate` in `src/world/isoRun.ts`.

## Why this shape

The blueprint wants "only Jonas can do this" moments (characters blueprint §2–3). One verb per member keeps swapping the answer. Doors are plain static bodies, so walking, dogs and shots all respect them with no new collision code. Placeholders are drawn in code until there's art.

## Shape

- `PUZZLE_VERBS`, `WORK`, `PUZZLE_REACH`, `VERB_COLOR`: `src/world/puzzles.ts`
- `tryWork`, `puzzleAt`, `solve`, `open`, `Work`: `src/world/puzzles.ts`
- in the scene: `interact`, `solvePuzzle`, `iceOnPuzzle`, `buildNav`, `drawPuzzles` (`src/scenes/LevelScene.ts`)
- test map: the fenced corridor below the spawn, entered from the right (terminal, gate, machine, gate, valve, water, a dog treat)
- tests: `src/world/puzzles.test.ts`, `src/world/maps.test.ts` (verbs, `opens` points at a Door)

## Connected to

- **joins:** [characters](characters.md) (`verb`), [input](input.md) (`interact`), [story](../world/story.md) (where isometric levels get theirs), [zones](../world/zones.md) (checkpoints keep `solved`), [pathfinding](../dogs/pathfinding.md) (the nav grid is rebuilt when a door opens), [map-constants](../world/map-constants.md) (`ENTITY_TYPES`)
- **looks-like-but-is-not:** zones; puzzles are entities you act on, zones act when you walk in.

## If you change this

- **Hits:** a new verb needs a look in `drawPuzzles` and a colour in `VERB_COLOR`. Doors under Grass areas: water doors cut their grass, gates don't. Shots stop at closed gates, not at water.
- **Does not hit:** the save; solved puzzles live only in the run and its checkpoints.

## Surfaces

| Surface | Role |
|---|---|
| Tiled | `Puzzle` points (`verb`, `opens`) and `Door` rectangles (`look`) on Entities |

## Open

- `speed` (Christian) has no puzzle that works it yet: timed switches.
- On Tiled maps one puzzle opens one door; the world blueprint's Signals (`targets`, `activate`) take over when switches and plates exist.

## See

- Source: [src/world/puzzles.ts](../../../src/world/puzzles.ts)
- Design: [docs/characters-abilities-blueprint.md](../../../docs/characters-abilities-blueprint.md)
