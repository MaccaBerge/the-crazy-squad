---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-20 (new)
description: Isometric projection, heights, walking rules and draw order
entity: src/world/iso.ts
---

# Iso

`src/world/iso.ts`: the isometric core. World (x, y, z) to screen and back, screen-relative input to a world
direction, the draw-order number, and the height grid's walking rules (stairs, cliffs, water). Pure maths, no Phaser.

## Why this shape

The game simulates a flat world and only draws in isometric ([isometric blueprint](../../../docs/isometric-blueprint.md)),
so collision and AI stay square-grid maths and height is data.

## Shape

- `project`, `unproject`: world to screen and back
- `screenToWorldDir`, `worldToScreenDir`: input and facing
- `sortKey`: draw order for everything standing
- `passable`, `surfaceZ`, `moveOnGrid`: walking on heights

## Connected to

- **joins:** [map-constants](map-constants.md) (`TILE`), the isometric test level `src/world/isoTestLevel.ts`, `src/scenes/IsoScene.ts`, placeholder art `src/world/isoArt.ts`

## If you change this

- **Hits:** `IsoScene` (the `?map=iso` level) and its tests in `src/world/iso.test.ts`.
- **Does not hit:** the top-down game (`LevelScene`) yet; phase 2 moves it onto this.

## Surfaces

| Surface | Role |
|---|---|
| `?map=iso` | the isometric test level, started from `PreloadScene` |

## See

- Source: [src/world/iso.ts](../../../src/world/iso.ts)
