---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: Scenes, puzzles and gates in isometric levels, from the level file to the running game
entity: src/world/story.ts
---

# Story

`src/world/story.ts`: the story pieces of a level built in the [level editor](level-editor.md). What each does is in the [blueprint](../../../docs/level-editor-blueprint.md), under "Story".

## Why this shape

Story pieces are ordinary things on the map with three more fields, so moving, copying, erasing and undo needed nothing new. The game knows none of it: `storyRun` turns them into the puzzles, doors, Trigger zones and cutscene steps it already had. No Phaser.

## Shape

- `storyFields`: checks a thing's `id`, `opens` and `scene`, for reading and writing
- `idOf`, `dress`, `twin`: an id for a new piece or a copy
- `tidyStory`: after every change, drops links to what is gone
- `relink`: points things copied with an area at their copies. A new field that names another thing or a tile belongs in it
- `gateRow`: gates that touch open as one
- `storyRun`, `startStory`: what the game plays, and the doors at the start of a run
- `openReached`, `unfinished`: the builder's help
- tests: `src/world/story.test.ts`, `src/editor/storyTool.test.ts`

## Connected to

- **joins:** [secrets](secrets.md) (a scene can start when every treat is found), [enemies](enemies.md) (a scene can start when a group is beaten, a group can come after a scene or a puzzle), [level-file](level-file.md), [level-editor](level-editor.md), [puzzles](../play/puzzles.md), [cutscenes](../look/cutscenes.md), [zones](zones.md) (Triggers), [characters](../play/characters.md) (who has which `verb`), [dog-kinds](../dogs/dog-kinds.md) (`DOG_NAMES`)

## If you change this

- **Hits:** a new step needs `readStep` and `film` here, `play` and `finish` in `playSteps` (`LevelScene.ts`), and a card in `storyPanel.ts`.
- **Hits:** in the game, pieces are remembered by tile, so scenes played and puzzles solved hold through a restart. Scenes that opened something leave it open.
- **Does not hit:** the save, or Tiled maps.

## See

- Source: [src/world/story.ts](../../../src/world/story.ts)
