---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Sound effects and music
entity: src/audio/sound.ts
---

# Sound

`src/audio/sound.ts`: every sound effect by what it's for, and one music track at a time, at the volumes in Settings.

## Why this shape

A file named after an effect in `src/audio/sounds/` (e.g. `hit.wav`) plays; a missing one stays silent, so the game works with no sound files at all (there are none yet). Music tracks go in the same folder, named by a level's `music`.

## Shape

- `SFX`, the effect names and when each plays: `src/audio/sound.ts:7`
- `FILES`, found by a Vite glob: `src/audio/sound.ts:22`
- `sfx`: `src/audio/sound.ts:34`
- `playMusic` (same track keeps playing; no key is silence): `src/audio/sound.ts:41`
- the title plays silence, a level plays its `music`: `src/scenes/TitleScene.ts:25`, `src/scenes/LevelScene.ts:337`
- tests: `src/audio/sound.test.ts` (every file is a known effect or a level's track)

## Connected to

- **joins:** [save](../flow/save.md) (volumes), [settings-scene](../flow/settings-scene.md), [levels](../flow/levels.md) (`music`), [ui](ui.md) (menu sounds), [dog-ai](../dogs/dog-ai.md) (bark), [level-scene](../flow/level-scene.md)

## If you change this

- **Hits:** renaming an effect breaks the files named after it, and `sound.test.ts` fails on any file with an unknown name.
- **Does not hit:** anything when a file is missing: that sound is just silent.

## Surfaces

| Surface | Role |
|---|---|
| whoever adds sound files | see [src/audio/sounds/README.md](../../../src/audio/sounds/README.md) |

## See

- Source: [src/audio/sound.ts](../../../src/audio/sound.ts)
