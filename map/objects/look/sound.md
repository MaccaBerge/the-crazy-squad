---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-28
description: Sound effects, music, and the sounds round the squad
entity: src/audio/sound.ts
---

# Sound

`src/audio/sound.ts`: every sound effect by what it's for, and one music track at a time, at the volumes in Settings.

## Why this shape

A file named after an effect in `src/audio/sounds/` (e.g. `hit.wav`) plays; a missing one stays silent, so the game works without any (`TAKES` has which there are). Several takes of one (`hit-1`, `hit-2`) take turns. The effects in `effects/`, the music, its layers and the nature loops are made by `npm run sounds` (`art/sounds/`) ; all but the effects are fetched when first needed.

## Shape

- `SFX`, the effect names and when each plays: `src/audio/sound.ts#SFX`
- `FILES`, found by a Vite glob. A file straight in `sounds/` goes before all of ours in `effects/` with that name: `src/audio/sound.ts#FILES`
- `sfx`: `src/audio/sound.ts#sfx`
- `playMusic` (same track keeps playing; no key is silence), `fetchSound`: `src/audio/sound.ts`
- `Ambience`: one loop of each kind, its volume and side set every frame: `src/audio/ambience.ts`
- `Mood`: from where the dogs are to how quiet the animals go and which music layers play, without Phaser: `src/audio/mood.ts`, fed by `src/scenes/LevelScene.ts#feel`
- `mixSound`, once a frame from `feel`: the layers `<piece>-tense` and `<piece>-fight`, the room made for what matters (`FIRST`), the duller music in slow-mo and the echo. `restSound` lets it all go when the level pauses or ends: `src/audio/sound.ts`. Music uses Web Audio directly, to keep the layers in time
- `limit`, the last thing before the speakers, holds back the peaks: `src/audio/sound.ts`
- `roomLeft`, how loud nature may be beside something important: `src/audio/sound.ts`, used in `src/audio/ambience.ts`
- birds near the view sing through `sfx`, from where they sit (`src/world/painterly/birds.ts`), and `birds` in `Air` turns the far-off birdsong down for them: `src/world/levelSound.ts`
- how much it echoes: `hall`, the floor of what the squad stands in: `src/world/painterlyView.ts#hall`, `src/world/isoView.ts#hall`
- `Whisper` and `FITS`, when the hidden theme comes and on which bars it fits, without Phaser: `src/audio/theme.ts`
- `stepOn`, `footDown`, the sound of a step and when: `src/audio/steps.ts`, used in `src/scenes/LevelScene.ts#tread`
- `Soundscape`: what is heard where, without Phaser, and `MIX`, how loud each loop is: `src/world/levelSound.ts`. The game plays it in `ambience.ts`, the level editor in `src/editor/ears.ts`; a test holds the two to the same
- the title plays silence, a level plays its `music`: `src/scenes/TitleScene.ts#create`, `src/scenes/LevelScene.ts#create`
- a level's own `sound` (isometric levels) is used unless its entry in `LEVELS` names a `music`
- tests: `src/world/levelSound.test.ts`, `src/audio/sound.test.ts` (every file is a known effect or a level's track)

## Connected to

- **joins:** [save](../flow/save.md) (volumes), [settings-scene](../flow/settings-scene.md), [levels](../flow/levels.md) (`music`), [ui](ui.md) (menu sounds), [dog-ai](../dogs/dog-ai.md) (bark), [level-scene](../flow/level-scene.md)

## If you change this

- **Hits:** the names in `TRACKS` and the `sound-` kinds are in saved levels. Renaming one makes old levels lose it or refuse to open.
- **Hits:** the level editor listens through `src/editor/listen.ts`, not `<audio>`: the Mac app's `squad://` address can't feed one.
- **Hits:** renaming an effect breaks the files named after it, and `sound.test.ts` fails on any file with an unknown name.
- **Hits:** `DOWN` in `steps.ts` knows the walk has 6 frames and the run 8. Art with other counts has silent steps until it is told.
- **Hits:** new chords, bars or tempo in a piece move the places in `FITS` (`theme.ts`).
- **Hits:** the chords of a piece are in `SONG` (`art/sounds/music.mjs`) and its layers are made from them: build both again.
- **Hits:** a layer must be as long as its piece, or go into it a whole number of times.
- **Does not hit:** anything when a file is missing: that sound is just silent.

## Surfaces

| Surface | Role |
|---|---|
| whoever adds sound files | see [src/audio/sounds/README.md](../../../src/audio/sounds/README.md) |

## See

- Source: [src/audio/sound.ts](../../../src/audio/sound.ts)
