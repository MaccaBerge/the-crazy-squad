---
type: object
cluster: dogs
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Per-breed tuning for dogs that think
entity: src/dogs/breeds.ts
---

# Breeds

`BREEDS` in `src/dogs/breeds.ts`: each kind's speed, health, poise, weight, brain timings and lunge attack. Also maps 8 facings onto PixelLab's 5 directions.

## Why this shape

Speeds are multipliers on the squad's walk tuning, like the squad's stats, so the T panel moves everyone together. Every breed shares the Bruiser's lunge for now; guns, the shield and bombs come with the dog side of combat.

## Shape

- `Breed`: `src/dogs/breeds.ts#Breed`
- shared `brain` and `lunge` numbers: `src/dogs/breeds.ts#brain`
- `BREEDS`: `src/dogs/breeds.ts#BREEDS`
- `animDir` (left-facing directions are mirrored right ones): `src/dogs/breeds.ts#ANIM_DIR`
- tests: `src/dogs/breeds.test.ts`

## Connected to

- **joins:** [dog-ai](dog-ai.md) (reads it every step), [dog-brain](dog-brain.md) (`BrainDef`), [combat](../play/combat.md) (`poise` decides stagger), [dog-kinds](dog-kinds.md)

## If you change this

- **Hits:** `poise` against each squad swing's `knockback` decides who can stagger whom (Bruiser 200: only Kristian's wrench). `windup` is how long players get to dodge; keep it at least 0.3 s.
- **Does not hit:** standing dogs ([dog-kinds](dog-kinds.md)).

## Surfaces

| Surface | Role |
|---|---|
| none | numbers to tune in play |

## See

- Source: [src/dogs/breeds.ts](../../../src/dogs/breeds.ts)
- Design: [docs/dog-ai-blueprint.md](../../../docs/dog-ai-blueprint.md)
