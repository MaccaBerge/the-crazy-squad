---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Loads every asset, then the title (or a ?map= dev map)
entity: src/scenes/PreloadScene.ts
---

# Preload scene

Scene key `'preload'`: loads every asset once with a progress bar, then starts the title.

## Why this shape

Everything loads up front, so no later screen waits. `?map=<key>` jumps straight into a map for testing.

## Shape

- `DEV_MAP` from the URL: `src/scenes/PreloadScene.ts#DEV_MAP`
- loads every level's map, the squad, dogs, trees, sounds and the title art: `src/scenes/PreloadScene.ts#preload`
- builds the font and animations, then starts `'level'` (dev map) or `'title'`: `src/scenes/PreloadScene.ts#create`

## Connected to

- **joins:** [levels](levels.md) (which maps to load), [map-loading](../world/map-loading.md), [sprites](../look/sprites.md), [dog-kinds](../dogs/dog-kinds.md), [nature](../look/nature.md), [sound](../look/sound.md), [ui](../look/ui.md) (font), [title-scene](title-scene.md) (`preloadTitle`)
- **looks-like-but-is-not:** level loading. `LevelScene` builds from maps already in the cache.

## If you change this

- **Hits:** a new asset type needs its preload call here, or the first scene using it finds nothing. A map not in `LEVELS` only loads when named by `?map=`. The isometric art loads when some level is a level file, or for `?map=iso`.
- **Does not hit:** the save; the title's menu.

## Surfaces

| Surface | Role |
|---|---|
| `?map=` URL parameter | dev shortcut, read once |

## See

- Source: [src/scenes/PreloadScene.ts](../../../src/scenes/PreloadScene.ts)
