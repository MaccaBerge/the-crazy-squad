---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Music, effects, screen-shake and performance-number settings
entity: src/scenes/SettingsScene.ts
---

# Settings scene

Scene key `'settings'`: music volume, effects volume and screen shake, over whichever screen opened it.

## Why this shape

The screen that opened it pauses and resumes on Back (`data.from`). Left and right stop at the ends, so one press too many can't jump from full to silent; picking steps up and wraps, so a mouse alone can set them. Every change is written at once.

## Shape

- shake cycles full / reduced / off: `src/scenes/SettingsScene.ts#shake`
- volumes 0–10: `src/scenes/SettingsScene.ts#volume`
- Back resumes `data.from`: `src/scenes/SettingsScene.ts`
- a window resize lays it out again (restarts with the cursor where it was, `data.at`); the title under it waits for Back to lay itself out
- performance numbers on or off, kept by `src/numbers.ts` and shared with the level editor, so not in `SettingsV1`

## Connected to

- **joins:** [save](save.md) (`settings`, `writeSettings`), [sound](../look/sound.md) (volumes), [title-scene](title-scene.md) and [pause-scene](pause-scene.md) (open it; over the title's sharp view it lays out with `uiView`, `src/scenes/SettingsScene.ts#create`), [ui](../look/ui.md)

## If you change this

- **Hits:** a new setting needs its field, default and validation in [save](save.md) `SettingsV1` and `loadSettings`. Screen shake is read in [level-scene](level-scene.md) (`src/scenes/LevelScene.ts#shake`).
- **Does not hit:** progress; settings are stored under their own key.

## Surfaces

| Surface | Role |
|---|---|
| the player | from the title or the pause menu |

## See

- Source: [src/scenes/SettingsScene.ts](../../../src/scenes/SettingsScene.ts)
