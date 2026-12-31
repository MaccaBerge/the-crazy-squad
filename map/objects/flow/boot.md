---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Game config and the scene list; the first scene starts
entity: src/main.ts
---

# Boot

The Phaser game config in `src/main.ts`: screen size, pixel-art settings, physics and the list of every scene.

## Why this shape

The shorter screen side always shows 240 world pixels and the longer side shows more, so any screen shape fills without black bars. Every scene is registered here once; scenes then start each other by key.

## Shape

- `VIEW = 240`, `viewSize()` and `fitView()` (re-run on window resize) in `src/view.ts`; `nativeView()` switches a screen (the title) to one game px per CSS px, and `uiView()` zooms that screen's camera back to the usual text size. `denseView()` gives isometric levels two game px per world pixel; `LevelScene` turns it on, level select and the title turn it off: `src/main.ts#game`
- the config (`pixelArt`, `roundPixels`, arcade physics, `Scale.FIT`): `src/main.ts#game`
- the scene list; `PreloadScene` is first, so it starts: `src/main.ts#game`
- performance numbers, if they were left on: `src/numbers.ts#startNumbers`
- `hold` from the level editor lets the game wait while something is written over it: `src/main.ts`
- the dev tuning panel is wired below it: [tuning](../play/tuning.md)

## Connected to

- **owns:** the scene registry (every scene card in this folder)
- **joins:** [tuning](../play/tuning.md)

## If you change this

- **Hits:** adding a scene means adding it to the list at `src/main.ts#game`, or `scene.start('<key>')` fails at run time with no type error. Changing `VIEW` (in `src/view.ts`) changes how much of every map shows, and the HUD layout.
- **Does not hit:** the order of scenes after the first only sets draw order of scenes running together; scene flow lives in each scene.

## Surfaces

| Surface | Role |
|---|---|
| the browser, via `index.html` | loads it |

## See

- Source: [src/main.ts](../../../src/main.ts)
