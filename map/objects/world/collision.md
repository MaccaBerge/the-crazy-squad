---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Health, invincibility frames and going down; corner assist
entity: src/collision/hits.ts
---

# Collision

`Health` in `src/collision/hits.ts` (hit points, invincibility frames, going down) and corner assist in `src/collision/cornerAssist.ts` (sliding round a corner you only clip).

## Why this shape

Health only decides what a hit does; whoever lands it handles knockback and flashes. A hit inside invincibility frames does nothing at all, push included. Corner assist exists because walking straight into a wall and catching only its edge feels like a bug.

## Shape

- `Health.take(damage, iframes)` returns the damage taken: `src/collision/hits.ts#take`
- `protect` (safe time after swapping in): `src/collision/hits.ts#protect`
- `rectFree`, `SolidAt`: `src/collision/cornerAssist.ts#rectFree`, `src/collision/cornerAssist.ts#SolidAt`
- `cornerNudge`: `src/collision/cornerAssist.ts#cornerNudge`
- the squad gets hit in `hit()`: `src/scenes/LevelScene.ts#hit`; corner assist runs in `step`: `src/scenes/LevelScene.ts#movePlayer`
- tests: `src/collision/hits.test.ts`, `src/collision/cornerAssist.test.ts`

## Connected to

- **owned-by:** [party](../play/party.md) (one `Health` per member), [dog-ai](../dogs/dog-ai.md) (one per dog)
- **joins:** [tuning](../play/tuning.md) (`iframes`, `swapSafe`), [pathfinding](../dogs/pathfinding.md) (`SolidAt`)
- **looks-like-but-is-not:** wall collision, which is Arcade physics on the layers from [map-loading](map-loading.md).

## If you change this

- **Hits:** the squad and every dog. The HUD shows `fraction` and `down`.
- **Does not hit:** how hard hits push; that's in [combat](../play/combat.md) and [breeds](../dogs/breeds.md).

## Surfaces

| Surface | Role |
|---|---|
| none | |

## See

- Source: [src/collision/hits.ts](../../../src/collision/hits.ts)
- Design: [docs/collision-blueprint.md](../../../docs/collision-blueprint.md)
