---
type: object
cluster: dogs
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The dog state machine
entity: src/ai/dogBrain.ts
---

# Dog brain

`think` in `src/ai/dogBrain.ts`: the dog's decisions as a small state machine with no Phaser in it.

## Why this shape

idle → alert ("!") → chase → windup → attack → recover; losing sight leads to search → lost ("?") → idle. The alert pause is the player's moment to react. A windup always plays out, so it can be read and dodged. A dog can't be staggered again for 1 s after one ends, so mashing can't stun it for good.

## Shape

- `suspect`: it saw or heard something, or smells footprints in the snow (`Sense.trail`), and goes to look. A wary dog (`wary`) is sure once `surer` reaches 1. It is not in `HUNTING`

- `canBite` prevents windup across blocked ground. A committed lunge plays out, but `biteHits` requires fresh clearance to deal damage.

- `DOG_STATES`, `HUNTING`: `src/ai/dogBrain.ts#DOG_STATES`, `src/ai/dogBrain.ts#HUNTING`
- `BrainDef` (distances in px, times in s): `src/ai/dogBrain.ts#BrainDef`
- `Sense`: `src/ai/dogBrain.ts#Sense`
- `staggers`, `hurt`: `src/ai/dogBrain.ts#staggers`, `src/ai/dogBrain.ts#hurt`
- `think` returns the state it just entered, so effects start once: `src/ai/dogBrain.ts#think`
- `decide`: `src/ai/dogBrain.ts#decide`
- tests: `src/ai/dogBrain.test.ts`

## Connected to

- **owned-by:** [dog-ai](dog-ai.md)
- **joins:** [breeds](breeds.md) (the numbers)

## If you change this

- **Hits:** `HUNTING` decides which dogs get a spot in the pack ring. [dog-ai](dog-ai.md) starts effects on entered states (aim on windup, bark on alert).
- **Does not hit:** movement; the brain only names a state.

## Surfaces

| Surface | Role |
|---|---|
| none | |

## See

- Source: [src/ai/dogBrain.ts](../../../src/ai/dogBrain.ts)
