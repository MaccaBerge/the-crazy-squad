---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The four squad members and their stats (SQUAD)
entity: src/characters/index.ts
---

# Characters

`SQUAD` in `src/characters/index.ts`: Marcus, Kristian, Christian and Jonas, in swap order (keys 1–4). Each is a `CharacterDef`: look, feet hitbox, stats, basic attack and signature ability.

## Why this shape

A character is data, not a class, so all four share one movement, combat and party code path. `speed` and `accel` are multipliers on the shared tuning, so the T panel tunes everyone at once. Stats and colours are placeholders until the characters table in the blueprint is filled in.

## Shape

- `CharacterDef`: `src/characters/types.ts#CharacterDef`
- `SQUAD` order: `src/characters/index.ts#SQUAD`
- Kristian: one heavy swing: `src/characters/kristian.ts#kristian`
- Christian: the fastest mover (`speed: 1.3`, walk and sprint) with the smallest sprint bar (`stamina: 1`, the others 2.5), punch, punch, kick combo, and slow-mo on E (`cooldown: 15, duration: 10`): `src/characters/christian.ts#christian`, `src/characters/christian.ts#christian`
- Marcus: blade combo, dash thrust, spin slash, guard, drones on E, `hack` (`src/characters/marcus.ts`); his blade timings are `BLADE` in `src/combat/blade.ts`
- Kristian: wrench, scrap mini-gun on E, `repair`; Jonas: ice ball, deep freeze on E, `freeze`; Christian: `speed`
- `verb`: the puzzle action each one works, see [puzzles](puzzles.md)

## Connected to

- **owned-by:** [party](party.md) (live state per member)
- **joins:** [combat](combat.md) (`attack: Swing[]`), [abilities](abilities.md) (`ability1`), [puzzles](puzzles.md) (`verb`), [movement](movement.md) (`stats`), [sprites](../look/sprites.md) (`sprite`, `placeholder`), [hud-scene](../flow/hud-scene.md)
- **looks-like-but-is-not:** [party](party.md): this is who they are, the party is how they're doing right now.

## If you change this

- **Hits:** the run starts with the first member who has an `attack` (`src/scenes/LevelScene.ts#create`), so giving Marcus an attack changes who you start as. Reordering `SQUAD` changes keys 1–4 and the HUD order. `body` must fit through one-tile gaps.
- **Does not hit:** the save; it stores no character data.

## Surfaces

| Surface | Role |
|---|---|
| Christian (the friend) | designs the abilities, see [docs/characters-abilities-blueprint.md](../../../docs/characters-abilities-blueprint.md) |

## See

- Source: [src/characters/index.ts](../../../src/characters/index.ts)
