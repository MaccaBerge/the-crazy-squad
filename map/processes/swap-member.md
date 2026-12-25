---
type: process
status: verified
verified: 2026-12-05 99f8182
description: Pressing 1–4 or LB/RB to change who is on the map
consumes: [../objects/play/input.md]
produces: []
---

# Swap member

Changing which of the four is on the map.

## Input → Movement → Output

A swap press (1–4, LB, RB). The party checks it: not the same member, not downed, not cooling down, and the new member's body fits where the old one stands. On success, the new member takes the old one's place and speed, and the camera follows them.

## Why this shape

The party decides and the scene moves the sprites, so the rules are tested without Phaser. A press made during the cooldown stays buffered, so pressing just before it ends still swaps. Swapping cancels a swing and ends slow-mo, which is Christian's alone, and the new member gets a moment where they can't be hit.

## Steps

1. A swap action in the `Intent`: `src/scenes/LevelScene.ts#step`.
2. `trySwap`: `party.targetFor`, then `party.trySwap` with a room check: `src/scenes/LevelScene.ts#trySwap`, `src/party/party.ts#trySwap`.
3. Failure: a red flash for no room or downed; a press on cooldown is kept: `src/scenes/LevelScene.ts#trySwap`.
4. `swapIn`: cancel the swing, end slow-mo, move the new sprite in with the old velocity, camera follows: `src/scenes/LevelScene.ts#swapIn`.
5. The new member is protected for `swapSafe`: `src/party/party.ts#enter`.

## If you change this

- **Hits:** the HUD's swap cooldown bar reads `party.cooldownFraction`.
- **Does not hit:** stamina, health and abilities, which each member keeps while off the map.

## Surfaces

| Surface | Role |
|---|---|
| the player | |

## See

- Objects: [party](../objects/play/party.md), [input](../objects/play/input.md), [camera](../objects/world/camera.md), [abilities](../objects/play/abilities.md)
- Source: [src/party/party.ts](../../src/party/party.ts)
