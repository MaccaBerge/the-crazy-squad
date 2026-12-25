---
type: object
cluster: dogs
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Dog kinds, sprite sheets, and dogs that only stand on the map
entity: src/dogs/dogs.ts
---

# Dog kinds

`src/dogs/dogs.ts`: the five dog kinds (`DOG_KINDS`), loading their sprite sheets, and `Dogs`, the ones that only stand on the map, turning to face you or looping one animation (the showcase).

## Why this shape

A map can place a dog that doesn't fight, to show off its art. Dogs that fight are [dog-ai](dog-ai.md); a `Dog` object in Tiled picks which with its `ai` property. Sheets are built by `npm run art` (`art/dogs.mjs`): 8 facing frames, right first, clockwise.

## Shape

- `DOG_KINDS`: heavy-gunner, k9-cop, long-shot, bruiser, mad-bomber: `src/dogs/kinds.ts#DOG_KINDS`
- `preloadDogs` (sheet plus `.anims.json` per kind): `src/dogs/dogs.ts#preloadDogs`
- `Dogs.add` (static body, faces you unless given a showcase animation): `src/dogs/dogs.ts#add`
- the level picks: `ai: true` makes a `DogAI`, else `Dogs.add` with `anim` and `dir`: `src/scenes/LevelScene.ts#createTopDown`
- tests: `src/dogs/dogs.test.ts`

## Connected to

- **joins:** [breeds](breeds.md) (a `Breed` per kind), [dog-ai](dog-ai.md), [preload-scene](../flow/preload-scene.md), [spawner](../world/spawner.md) (`Dog` entity)
- **looks-like-but-is-not:** [dog-ai](dog-ai.md). A standing dog has no health and blocks paths like a wall.

## If you change this

- **Hits:** a new kind needs an entry in `BREEDS` (typed `Record<DogKind, Breed>`, so the type check catches it), sheets in `public/assets/dogs/`, and an art build entry. Standing dogs are added to the dogs' path grid as obstacles (`src/scenes/LevelScene.ts#buildNav`).
- **Does not hit:** the squad.

## Surfaces

| Surface | Role |
|---|---|
| Christian, in Tiled | places `Dog` objects with `kind`, `ai`, `anim`, `dir` |
| `npm run art` | writes the sheets |

## See

- Source: [src/dogs/dogs.ts](../../../src/dogs/dogs.ts)
- Design: [docs/dog-ai-blueprint.md](../../../docs/dog-ai-blueprint.md)
