Sound files go here, named after what they're for: the effect names in `src/audio/sound.ts` (`SFX`), or a level's
`music` in `src/levels.ts`. OGG, MP3, WAV or M4A. Missing ones are simply silent. List anything you didn't make in
`CREDITS.md`.

`music/` and `nature/` are made by `npm run sounds` from the scripts in `art/sounds/`: our own notes and noise, no recordings, so
there is nobody to credit. A better take can replace a file: keep its name, make it loop, OGG. A new piece of music also
needs its name in `TRACKS` (`src/world/levelSound.ts`) and in `MUSIC` (`src/editor/soundPanel.ts`).
