Sound files go here, named after what they're for: the effect names in `src/audio/sound.ts` (`SFX`), or a level's
`music` in `src/levels.ts`. OGG, MP3, WAV or M4A. It goes before ours of that name in `effects/`, with all its takes. List anything you didn't make in
`CREDITS.md`.

`effects/`, `music/`, `layers/` and `nature/` are made by `npm run sounds` from the scripts in `art/sounds/`. Only `effects/` has
recordings in it (`CREDITS.md`). Name several takes of one effect `hit-1`, `hit-2`, …: they take turns. A better take can replace
a file: keep its name, OGG, and all but the effects must loop. A new piece of music also
needs its name in `TRACKS` (`src/world/levelSound.ts`) and in `MUSIC` (`src/editor/soundPanel.ts`).
