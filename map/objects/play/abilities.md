---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Signature abilities (E): cooldowns, slow-mo, drones, deep freeze, mini-gun
entity: src/abilities/ability.ts
---

# Abilities

`Ability` in `src/abilities/ability.ts`: a signature ability's states (ready, active, cooldown). Each member has one on E: Christian's slow-mo (`src/abilities/slowmo.ts`, afterimages in `src/abilities/speedFx.ts`), Marcus' drones (`src/abilities/drone.ts`), Jonas' deep freeze (`ICE` in `src/combat/shots.ts`) and Kristian's scrap mini-gun (`src/abilities/minigun.ts`: spins up for `MINIGUN.spinUp` s, then 10 shots a second at half walking speed, turning slowly, no melee while it runs).

## Why this shape

The state machine is pure, so it ticks off the map too. The `id` names which effect the level scene runs. Many abilities wait on Christian (the friend); this is kept small until they're designed.

## Shape

- `AbilityDef` (`id`, `cooldown`, `duration`, `freeSprint`): `src/abilities/ability.ts#AbilityDef`
- `Ability`: `start`, `end` (swapped out), `tick`: `src/abilities/ability.ts#Ability`
- `SLOWMO` colours and zoom: `src/abilities/slowmo.ts#SLOWMO`
- lightning: `src/abilities/slowmo.ts#lightning`
- `SpeedFx`: `src/abilities/speedFx.ts#SpeedFx`
- the effect itself: E starts it (`src/scenes/LevelScene.ts#step`), `startSlowmo` and `endSlowmo` (`src/scenes/LevelScene.ts#startSlowmo`, `src/scenes/LevelScene.ts#endSlowmo`) slow dogs via `timeScale`
- `MINIGUN`, `Minigun`, `scrapShot`: `src/abilities/minigun.ts`; in the scene `fireMinigun`, `drawMinigun` (`src/scenes/LevelScene.ts#fireMinigun`, `src/scenes/LevelScene.ts#drawMinigun`)
- tests: `src/abilities/ability.test.ts`, `src/abilities/slowmo.test.ts`, `src/abilities/drone.test.ts`, `src/abilities/minigun.test.ts`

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
| T panel | slow-mo strength and look; drone, mini-gun and ice numbers in their own sections |

## See

- Source: [src/abilities/ability.ts](../../../src/abilities/ability.ts)
- Design: [docs/characters-abilities-blueprint.md](../../../docs/characters-abilities-blueprint.md)

## Isometric combat

The isometric level shares the combat step and ability timers. `src/combat/isoShots.ts` handles absolute shot
height, swept contact, ricochets and sight from the emitter. `LevelScene` resolves impacts and projects effects
with `IsoView`. See `src/combat/isoShots.test.ts` and the [playtest controls](../../../docs/isometric-blueprint.md).
