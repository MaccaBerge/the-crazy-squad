---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Sprite loading, animations, facing, placeholders
entity: src/art/sprites.ts
---

# Sprites

`src/art/`: the squad's sprite sheets and animations (`sprites.ts`), the 8 facing directions (`facing.ts`), and generated stand-ins for characters without art (`placeholders.ts`).

## Why this shape

Sheets and animation lists are built by `npm run art` into `public/assets/sprites/`. Animations are keyed `<sprite>/<anim>`, e.g. `christian/walk-side`. Sheets draw 5 directions; the left-facing 3 are the right-facing ones flipped. A character without `sprite` gets a coloured placeholder with its initial, so the game runs before the art exists.

## Shape

- `preloadSprites`, `createAnims`: `src/art/sprites.ts#preloadSprites`, `src/art/sprites.ts#createAnims`
- `snapDir` (move to the nearest of 8), `sheetDir` (row and flip): `src/art/facing.ts#snapDir`, `src/art/facing.ts#sheetDir`
- `FRAME = 32`, `characterTexture`, `makePlaceholderTextures`: `src/art/placeholders.ts#FRAME`, `src/art/placeholders.ts#characterTexture`, `src/art/placeholders.ts#makePlaceholderTextures`
- used in the level: `src/scenes/LevelScene.ts#update`; in the HUD portraits: `src/scenes/HudScene.ts#create`
- tests: `src/art/facing.test.ts`

## Connected to

- **joins:** [characters](../play/characters.md) (`sprite`, `placeholder`), [preload-scene](../flow/preload-scene.md), [combat](../play/combat.md) (a swing's `anim`), [hud-scene](../flow/hud-scene.md)
- **looks-like-but-is-not:** dog sprites, loaded in [dog-kinds](../dogs/dog-kinds.md), with their own 5-direction mapping in [breeds](../dogs/breeds.md).

## If you change this

- **Hits:** animation names in the `.anims.json` files must match what the level plays (`idle-down`, `walk-side`, a swing's `anim`).
- **Does not hit:** collision; bodies are set from `CharacterDef.body`.

## Surfaces

| Surface | Role |
|---|---|
| `npm run art` | writes sheets and `.anims.json` |

## See

- Source: [src/art/sprites.ts](../../../src/art/sprites.ts)
- Design: [docs/art-animation-blueprint.md](../../../docs/art-animation-blueprint.md)
