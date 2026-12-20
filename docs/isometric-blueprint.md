# Isometric blueprint

The game is moving from straight top-down to 2D pixel isometric, for depth: visible cliff sides, terraces, bridges,
waterfalls and buildings with volume. It stays a 2D pixel-art game. The full plan, with the reasoning and the phases,
is the doc [Switching The Crazy Squad to isometric](https://claude.ai/artifact/G4FFibHNes6LuSsRgcReg4). This file is
the short version the code follows.

## Rules

1. **Simulate flat, draw isometric.** Everything has a world position (x, y on the ground in world px, `TILE` = 16 per
   tile; z its height). Movement, collision, combat, dogs and pathfinding work in the world. Only drawing projects:
   `screen x = x - y`, `screen y = (x + y) / 2 - z` (`project` in `src/world/iso.ts`).
2. **2:1 tiles.** A tile is a 32×16 diamond on screen; one height level (`STEP`) is 16 px.
3. **Heights are data.** Each tile has a whole-number level. Cliff sides are drawn from height differences. Walking
   crosses a tile edge only where both sides meet at the same height; ramps and stairs join two levels
   (`passable`, `surfaceZ`, `moveOnGrid`).
4. **Screen-relative controls.** Input turns 45° into the world (`screenToWorldDir`): up moves up the screen and the
   keyboard diagonals run along tile edges. Facing comes from the on-screen direction (`worldToScreenDir`).
5. **One draw-order number.** Flat level-0 ground is drawn first, unsorted. Everything standing is sorted by
   `sortKey(x, y, z)`: tile row (tile x + tile y) first, then height, then the exact spot. This holds because every
   static piece has a one-tile footprint; big objects are cut into one-tile slices.
6. **See-through.** A tall thing in front of the active character fades to 40%.

## Phase 1 (now)

`?map=iso` plays a test level built in `src/world/isoTestLevel.ts`, drawn by `src/scenes/IsoScene.ts` with
placeholder pieces from `src/world/isoArt.ts`: terraces on three levels, stairs, a pond spilling into a waterfall, a
river with a bridge, trees on every level. The squad walks it (1-4 swap). No dogs or combat yet; the top-down game is
untouched.

## Next

Phase 2 moves `LevelScene` onto the projection (hidden world bodies for Arcade, shots and sight with height, dogs
pathing over levels). Then the PixelLab isometric art kit, the level editor on isometric, porting the levels, and
atmosphere. See the plan doc.
