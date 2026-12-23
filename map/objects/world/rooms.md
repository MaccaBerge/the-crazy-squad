---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-22 (new)
description: The insides of buildings, from the level file to the running game
entity: src/world/rooms.ts
---

# Rooms

`src/world/rooms.ts`: a room's floor, walls and furniture, and `wholeWorld`, which lays the rooms of a level out on one grid with it. `src/world/roomsView.ts` draws them in the game, `src/editor/roomArt.ts` in the editor.

## Why this shape

In the game a room is a far corner of the level's own grid, so walking, sight, shots, dogs and scenes need no rules of their own indoors. Only the doors are new. In the file and the editor it stays on its cabin, as a small level.

## Shape

- `FURNITURE`: each kind's size, whether it blocks, lies or hangs, and whether it has a back
- `shell`: floor, walls and shade, worked out from where there is floor
- `newRoom`, `tidyRoom`: what a building starts with, and the rule of one doormat on the floor
- `wholeWorld`: the level and its rooms on one grid. Ids that things point at are moved with `relink`
- `RoomSpot`: a room in the game, with its `mat` and the building's `door`
- `off` on a tile: no floor. It blocks walking, sight and shots

## Connected to

- **joins:** [level-file](level-file.md) (`inside` on a cabin), [iso](iso.md) (`IsoView.show`), [level-scene](../flow/level-scene.md) (`goThrough`), [level-editor](level-editor.md), [story](story.md) (`relink`)

## If you change this

- **Hits:** `src/world/cabin.ts`: `doorTile` finds a cabin's door for the room, the game and the check. A cabin off the grid is closed by `cabinRing`, which the game (`isoView.ts`) and the check (`feetOf`) share, and drawn in `cabinSlices`, which the game and the editor share.
- **Hits:** `roomPlace`. Treats found in a room are remembered by it, and the editor's Watch names a scene by it.
- **Hits:** anything that covers the whole grid. Nature, water, snow, sun and weather use `IsoLevel.yard`, the part that is outdoors.
- **Hits:** the art. Pictures and `roomFrames.json` both come from `node art/rooms.mjs`.
- **Does not hit:** a cabin without `inside`. It keeps its painted room (`CabinScene`).

## See

- Source: [src/world/rooms.ts](../../../src/world/rooms.ts), [src/world/roomsView.ts](../../../src/world/roomsView.ts), [src/editor/roomArt.ts](../../../src/editor/roomArt.ts), [art/rooms.mjs](../../../art/rooms.mjs)
