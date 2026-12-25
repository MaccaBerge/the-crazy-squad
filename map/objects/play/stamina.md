---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Sprint stamina
entity: src/party/stamina.ts
---

# Stamina

`Stamina` in `src/party/stamina.ts`: one member's sprint bar, 0 to 1.

## Why this shape

Running dry makes you winded (no sprint until the bar is back to `recoverAt`) and exhausted (slower for `exhaustTime`). Refilling waits `regenDelay`, so tapping Shift can't keep it topped up.

## Shape

- `StaminaTuning` and `defaultStamina`: `src/party/stamina.ts#StaminaTuning`, `src/party/stamina.ts#defaultStamina`
- `speedFactor` while exhausted: `src/party/stamina.ts#speedFactor`
- `empty()` (used when slow-mo ends): `src/party/stamina.ts#empty`
- `spend(amount)`: Marcus' dash thrust, and each shot or bite stopped on his guard (`onGuard` in `src/combat/shots.ts`, with `SHOT.blockShot` and `SHOT.blockBite`); winded, his guard drops
- `capacity` (from `stats.stamina` on each character, passed in by [party](party.md)): scales `drainTime` and divides `spend` amounts; refill time is the same. Christian 1, the others 2.5
- `tick(dt, sprinting)`: `src/party/stamina.ts#tick`
- tests: `src/party/stamina.test.ts`

## Connected to

- **owned-by:** [party](party.md)
- **joins:** [abilities](abilities.md) (free sprint), [tuning](tuning.md) (values spread into `tuning`)

## If you change this

- **Hits:** changing a character's `stats.stamina` changes how long they sprint and what Marcus' dash and guard cost him. Also the stamina bar drawn over the active character (`drawStamina`, `src/scenes/LevelScene.ts#drawStamina`); sprint speed in [movement](movement.md) via the level scene.
- **Does not hit:** the HUD panel; it doesn't show stamina.

## Surfaces

| Surface | Role |
|---|---|
| T panel | tunes the values live |

## See

- Source: [src/party/stamina.ts](../../../src/party/stamina.ts)
