---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: The dev tuning panel
entity: src/tuning.ts
---

# Tuning

The T panel: `tuningPanel` in `src/tuning.ts` draws one slider per value. The values are `tuning` in `src/scenes/LevelScene.ts`; the slider ranges are in `src/main.ts`.

## Why this shape

Game feel is tuned by playing, so every feel number lives in one object the panel edits live. A plain HTML panel over the canvas, shown in every build, toggled with T.

## Shape

- `tuning` values (movement, stamina, camera, swap, hit freeze, dog pack, slow-mo, effects, aim, weather): `src/scenes/LevelScene.ts#tuning`
- the panel: `src/tuning.ts#tuningPanel`
- ranges, one per key: `src/main.ts#panel`

## Connected to

- **joins:** [movement](movement.md), [stamina](stamina.md), [party](party.md), [combat](combat.md), [abilities](abilities.md), [camera](../world/camera.md), [dog-ai](../dogs/dog-ai.md), [nature](../look/nature.md) (weather values, replaced by the map's weather on load)
- **owned-by:** [boot](../flow/boot.md)

## If you change this

- **Hits:** a value without a range in `src/main.ts` gets no slider. Values the panel changes reset on reload; to keep one, change its default in `tuning`.
- **Does not hit:** saved settings ([save](../flow/save.md)).

## Surfaces

| Surface | Role |
|---|---|
| the developer, T key | edits live |

## See

- Source: [src/tuning.ts](../../../src/tuning.ts)
