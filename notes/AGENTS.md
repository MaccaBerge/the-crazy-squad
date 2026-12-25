# Release notes

What the level editor shows under Settings, What's new. Christian and Marcus read them, so they are about what a person can now do, not about code.

**Every pull request that changes the editor or the game adds one file here.** GitHub checks it (`.github/workflows/release-note.yml`). If nobody will notice the change, write a line in the pull request instead: `No release note: <why>`.

```
---
in: editor
kind: new
---
# Snap to grid

A button at the bottom right puts things in the middle of their tiles. Hold Shift to do the opposite for a moment.
```

- `in`: `editor`, `game` or `both`.
- `kind`: `new` (something they couldn't do before), `better` or `fixed`.
- **Name the file after the feature** (`snap-to-grid.md`), and don't rename it later: that would make it new again. One file for each note, so that two pull requests never touch the same one.
- **The title** is what it is called on screen, at most 60 letters.
- **The text** is one to three short sentences, at most 320 letters. Say where to find it, by the words on the buttons. No code words, file names or numbers of pull requests.
- **Leave out the date and the version.** They come from git, by when the note reached main.
- If the app has to be installed again, say so in the text.

`earlier.json` holds the notes from before this, with their versions. Nothing is added to it.

`scripts/notes.mjs` reads the notes, and `npm test` checks that each of them can be read.
