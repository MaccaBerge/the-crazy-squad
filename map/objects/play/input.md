---
type: object
cluster: play
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Keys and gamepad to an Intent each frame
entity: src/input/localController.ts
---

# Input

`LocalController` in `src/input/localController.ts`: turns keyboard and gamepad into an `Intent` (move, sprint, pressed actions) each step. Bindings are in `src/input/bindings.ts`, the action list in `src/input/actions.ts`.

## Why this shape

Gameplay checks actions, never keys, so a dog AI or a network player could produce the same `Intent` later. Presses are buffered for `BUFFER_MS` (120 ms), so a press just before an action is possible still counts. Keys are physical positions (`KeyboardEvent.code`), so WASD stays put on Nordic layouts.

## Shape

- `ACTIONS`: `src/input/actions.ts#ACTIONS`
- `Intent`: `src/input/intent.ts#Intent`
- key and pad bindings: `src/input/bindings.ts#ACTION_KEYS`, `src/input/bindings.ts#PAD_ACTIONS`
- `getIntent`: polls the pad; keys beat the d-pad, which beats the analog stick: `src/input/localController.ts#getIntent`
- pad sprint only counts with the stick pushed past 0.7: `src/input/localController.ts#getIntent`
- `clearPresses` (also settles the pad), `consume`: `src/input/localController.ts#clearPresses`
- `attach` listens on the window; releases everything on blur: `src/input/localController.ts#attach`
- tests: `src/input/localController.test.ts`

## Connected to

- **owns:** [gamepad](gamepad.md) (a `PadReader`)
- **owned-by:** [level-scene](../flow/level-scene.md) (one controller, attached in `create`)
- **joins:** [party](party.md) (swap actions)
- **looks-like-but-is-not:** menu input: menus read keys and their own `PadReader` in [ui](../look/ui.md), not this.

## If you change this

- **Hits:** a new action needs an entry in `ACTIONS`, `ACTION_KEYS` and `PAD_ACTIONS` (both are `Record<Action, …>`, so the type check catches a missing one). The controls text in [pause-scene](../flow/pause-scene.md) is written by hand and must be updated.
- **Does not hit:** menus and title (their own key lists in `src/ui/menu.ts`).

## Surfaces

| Surface | Role |
|---|---|
| the player's keyboard and pad | |

## See

- Source: [src/input/localController.ts](../../../src/input/localController.ts)
- Design: [docs/players-input-camera-blueprint.md](../../../docs/players-input-camera-blueprint.md)
