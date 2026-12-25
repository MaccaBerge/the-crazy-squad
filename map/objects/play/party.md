---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The live squad: who is active, health, swaps, abilities
entity: src/party/party.ts
---

# Party

`Party` in `src/party/party.ts`: the live state of the four: who is on the map, the swap cooldown, and each member's health, stamina and ability.

## Why this shape

Pure logic, tested without Phaser; the level scene moves the sprites when a swap succeeds. Members off the map keep ticking: health, stamina and ability cooldowns recover while you play someone else.

## Shape

- per member `stamina`, `health`, `abilities`: `src/party/party.ts#stamina`
- `tick(dt, sprinting)` returns whether the active member sprints; notices a free-sprint ability ending and empties stamina: `src/party/party.ts#tick`
- `targetFor`: keys 1–4, or LB/RB to the next one standing: `src/party/party.ts#targetFor`
- `trySwap` returns `'ok' | 'cooldown' | 'same' | 'no-room' | 'downed'`: `src/party/party.ts#trySwap`
- `forceSwap` when the active one goes down; false means the squad is down: `src/party/party.ts#forceSwap`
- swapping in gives `swapSafe` seconds of protection: `src/party/party.ts#enter`
- tests: `src/party/party.test.ts`

## Connected to

- **owns:** [stamina](stamina.md), [abilities](abilities.md) (`Ability` per member), health from [collision](../world/collision.md)
- **owned-by:** [level-scene](../flow/level-scene.md) (new one each run)
- **joins:** [characters](characters.md), [hud-scene](../flow/hud-scene.md) (reads it every frame), [input](input.md) (`SWAP_ACTIONS`)

## If you change this

- **Hits:** the HUD reads `health`, `abilities`, `cooldownFraction` directly. `forceSwap` returning false is what opens the [down-scene](../flow/down-scene.md). Tuning keys (`swapCooldown`, `swapSafe`, stamina) come from `tuning` in [level-scene](../flow/level-scene.md).
- **Does not hit:** sprites and positions; the scene does those.

## Surfaces

| Surface | Role |
|---|---|
| none outside the game | |

## See

- Source: [src/party/party.ts](../../../src/party/party.ts)
- Design: [docs/players-input-camera-blueprint.md](../../../docs/players-input-camera-blueprint.md)
