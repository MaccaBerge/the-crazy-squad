---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: PadReader: buttons, stick, deadzone
entity: src/input/gamepad.ts
---

# Gamepad

`PadReader` in `src/input/gamepad.ts`: reads the first connected gamepad (standard layout, Xbox names): held buttons, buttons pressed since the last read, and the left stick.

## Why this shape

Each reader keeps its own press edges, so the level and each menu can read the same pad without stealing presses from each other. `settle()` treats what's held now as old, so the button that closed a menu isn't a new press. The stick has a radial deadzone of 0.2, rescaled so a light push starts from zero.

## Shape

- button indices: `src/input/gamepad.ts#BUTTONS`
- `lastDevice` (pad or keyboard, for button prompts): `src/input/gamepad.ts#lastDevice`
- `read()`: `src/input/gamepad.ts#read`
- stick directions count past 0.5 (menus): `src/input/gamepad.ts#read`
- `settle()`: `src/input/gamepad.ts#settle`

## Connected to

- **owned-by:** [input](input.md), [ui](../look/ui.md) (menus), [title-scene](../flow/title-scene.md), [credits-scene](../flow/credits-scene.md)
- **joins:** [hud-scene](../flow/hud-scene.md) (shows the pad glyph when `lastDevice.pad`)

## If you change this

- **Hits:** every screen that reads the pad. Forgetting `settle()` after a screen change makes one press act twice.
- **Does not hit:** keyboard input.

## Surfaces

| Surface | Role |
|---|---|
| the browser Gamepad API | read every frame |

## See

- Source: [src/input/gamepad.ts](../../../src/input/gamepad.ts)
