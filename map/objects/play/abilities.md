---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Ability cooldowns; slow-mo and its look
entity: src/abilities/ability.ts
---

# Abilities

`Ability` in `src/abilities/ability.ts`: a signature ability's states (ready, active, cooldown). The only ability so far is Christian's slow-mo; its colours and lightning are in `src/abilities/slowmo.ts`, its afterimages and trail in `src/abilities/speedFx.ts`.

## Why this shape

The state machine is pure, so it ticks off the map too. The `id` names which effect the level scene runs. Many abilities wait on Christian (the friend); this is kept small until they're designed.

## Shape

- `AbilityDef` (`id`, `cooldown`, `duration`, `freeSprint`): `src/abilities/ability.ts:2`
- `Ability`: `start`, `end` (swapped out), `tick`: `src/abilities/ability.ts:14`
- `SLOWMO` colours and zoom: `src/abilities/slowmo.ts:8`
- lightning: `src/abilities/slowmo.ts:33`
- `SpeedFx`: `src/abilities/speedFx.ts:16`
- the effect itself: E starts it (`src/scenes/LevelScene.ts:373`), `startSlowmo` and `endSlowmo` (`src/scenes/LevelScene.ts:517`, `src/scenes/LevelScene.ts:534`) slow dogs via `timeScale`
- tests: `src/abilities/ability.test.ts`, `src/abilities/slowmo.test.ts`

## Connected to

- **owned-by:** [party](party.md) (one per member with `ability1`)
- **joins:** [characters](characters.md), [stamina](stamina.md) (free sprint, empties at the end), [hud-scene](../flow/hud-scene.md) (cooldown, edge lightning), [fx](../look/fx.md) (shockwave, shimmer), [dog-ai](../dogs/dog-ai.md) (`timeScale`)
- **looks-like-but-is-not:** a menu colour source: `SLOWMO.gold` is also the menu highlight in `src/ui/menu.ts`.

## If you change this

- **Hits:** changing `SLOWMO.gold` recolours every menu cursor too. A new ability `id` needs its effect wired in [level-scene](../flow/level-scene.md). The play branch uses a 1 s cooldown for testing; `main` has 15 s.
- **Does not hit:** attacks; those are [combat](combat.md).

## Surfaces

| Surface | Role |
|---|---|
| T panel | slow-mo strength and look |

## See

- Source: [src/abilities/ability.ts](../../../src/abilities/ability.ts)
- Design: [docs/characters-abilities-blueprint.md](../../../docs/characters-abilities-blueprint.md)
