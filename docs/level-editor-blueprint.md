# Level editor blueprint

Our own editor for isometric levels, made so Christian can build a level without touching code. It replaces Tiled for new levels. Open it with `npm run dev` at `http://localhost:5173/editor.html`.

## What it should feel like

- A calm, neutral tool. The level has the colour; the only coloured button is Play.
- Five tools: Move, Ground, Land, Things, Erase. The options for the chosen tool are on the right.
- What you build is what you play. Play runs the real game on the level, from the middle of the view or from the start. Esc goes back.
- Nothing is lost: every change is saved as you work, and one drag is one undo.
- It says why. If something can't go somewhere, the pointer tells you the reason. The level menu says what would stop the squad from finishing.
- Automatic edges are a switch. On: shores and paths finish themselves. Off: you pick the exact piece, and nothing round it changes.

## How it is built

The game and the editor share the data and the rules for how a tile looks. Neither has its own copy.

| File | Job |
|---|---|
| `src/world/levelFile.ts` | the level format: read, check, write, and turn into what the game plays |
| `src/world/tileLook.ts` | which picture a tile gets, bridges' direction, where waterfalls are |
| `src/world/chosenLevel.ts` | loads the level the URL asks for |
| `src/editor/edit.ts` | what the tools do to a level. No screen, so every rule has a test |
| `src/editor/document.ts` | the open level, with undo |
| `src/editor/store.ts` | where levels are kept, behind the `LevelStore` interface |
| `src/editor/camera.ts` | panning, whole-pixel zoom, the tile under the pointer |
| `src/editor/picture.ts`, `art.ts` | draws the level on a canvas with the game's own art |
| `src/editor/tools.ts`, `panel.ts` | the tools, the things you can place, and the options panel |
| `src/editor/main.ts` | the window: pointer, touch, keyboard, menus, Play |

The editor draws with canvas 2D rather than Phaser: it needs no physics, light or weather, and starts at once. Lighting, reflections and weather are seen in Play.

## The Mac app

`desktop/` is a small Electron shell for building levels without the repo or a terminal. The built game and editor are inside it, so it works offline.

| File | Job |
|---|---|
| `desktop/main.mjs` | the window, the menu, and serving the built site at `squad://editor` |
| `desktop/files.mjs` | everything that touches files, with tests |
| `desktop/preload.cjs` | the four things the page may ask for: read and write work in progress, share a level, pick a file |
| `src/editor/desktop.ts` | the app's `LevelStore` |
| `scripts/importLevels.mjs` | `npm run levels`: checks the shared levels and copies them into the game |

- **Work in progress stays on that Mac**, in the app's own folder. Two people never save over each other while building.
- **"Save to the shared folder" is a choice.** The folder is `Crazy Squad Levels` in iCloud Drive if it is there, otherwise the app asks. It never makes that folder, because a second one with the same name would not be the shared one.
- **Sharing never loses a level.** What it replaces moves to `Older versions`.
- **The app is not signed by Apple.** It has a local signature only, so the first open on a Mac goes through System Settings, Privacy & Security, Open Anyway.

GitHub builds it (`.github/workflows/mac-app.yml`) and opens the editor and the game in it before handing it over. Build it yourself on a Mac with `npm ci && npm run dist` in `desktop/`.

## The level file

`public/assets/levels/<name>.json`, played with `?map=iso&level=<name>`. Terrain is rows of characters, so a diff reads as a map.

| Key | Holds |
|---|---|
| `format` | `1`. Raise it when an old editor or game could misread the file |
| `name`, `look` | the title, and the art set: `valley` or `summer` |
| `scatter` | whether ferns, heather and rocks grow by themselves along water, paths and cliffs |
| `heights` | a digit per tile, 0 to 7 |
| `ground` | `.` grass, `~` water, `=` bridge, `N` or `W` stairs climbing that way |
| `path` | `#` where dirt lies on the tile's north corner |
| `pieces` | looks set by hand, `"x,y"` to `p0`–`p15` (grass and path) or `s0`–`s511` (shore). Left out when there are none |
| `things` | `{ kind, x, y, flip? }`: start, exit, checkpoint, cabin, treats, plants, dogs |

A level is 8 to 64 tiles a side. Waterfalls are not stored: they appear wherever water meets lower water to the south or east.

## Decisions

- **Paths lie on corners, everything else on tiles.** The path art is made that way, and it lets a path run on past a tile's edge.
- **Hand-set looks sit on top of the terrain.** They change only the picture. "Make automatic again" removes them all.
- **Play uses the game in a frame** with the level handed over in `sessionStorage`. The editor can't drift from the game, and stopping always gives a clean slate.
- **A finished level is in the game at once.** Every file in `public/assets/levels/` is in level select, after the route and always open. One entry in `LEVELS` (`src/levels.ts`) gives it a place on the route instead.
- **Stairs climb north or west only**, as the art and `iso.ts` do.

## Next

- Updates for the Mac app without sending a new file.
- Light, snow and story tools, puzzles and gates.
