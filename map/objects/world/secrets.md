---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: Hidden paths, cracked walls and treat chests in isometric levels, from the level file to the running game
entity: src/world/secrets.ts
---

# Secrets

`src/world/secrets.ts`: the secrets of a level built in the [level editor](level-editor.md). What they do for the player is in the [blueprint](../../../docs/level-editor-blueprint.md), under "Secrets".

## Why this shape

A secret is an ordinary thing with one more field, so moving, copying, erasing and undo needed nothing new. `Secrets` decides what is broken, found and open, without Phaser. `LevelScene` hits walls, walks and opens chests, and `IsoView` draws.

## Shape

- `secretFields`: checks a thing's `secret`, for reading and writing
- `sameSecret`: pieces of a kind that touch are one secret
- `Secrets`: one run. `strike`, `walk`, `chestAt`, `open`, `count`, `power`; `done` is what a checkpoint keeps
- `WALL`, `CHEST_REACH`, `POWER`: the numbers to tune
- `src/world/secretsView.ts`: walls and false cliffs from the level's own cliff art, rubble, and the chest; `secretArt.ts` paints the cracks, rubble and chest
- tests: `src/world/secrets.test.ts`, `src/editor/secretTool.test.ts`

## Connected to

- **joins:** [level-file](level-file.md), [iso](iso.md) (`gate`, `veil` and `lane` on tiles), [story](story.md) (the `treats` start), [enemies](enemies.md), [zones](zones.md) (`Checkpoint.secrets`), [level-editor](level-editor.md)

## If you change this

- **Hits:** a standing wall shuts its tile with `gate`, as a story gate does, so dogs, shots and sight all stop at it.
- **Hits:** `veil` hides the squad from dogs, in `src/ai/isoNavigation.ts`. `lane` slides a body that is a little off into a one tile opening, in `alignCrossing`. Without it a hidden path feels solid.
- **Hits:** `power` multiplies damage in `LevelScene` (`might`): swings, drones and shots. A new attack has to use it too.
- **Does not hit:** Tiled maps, or the save. Treats found are saved as before.

## See

- Source: [src/world/secrets.ts](../../../src/world/secrets.ts), [src/world/secretsView.ts](../../../src/world/secretsView.ts)
