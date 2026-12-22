# Level editor blueprint

Our own editor for isometric levels, made so Christian can build a level without touching code. It replaces Tiled for new levels. Open it with `npm run dev` at `http://localhost:5173/editor.html`.

## What it should feel like

- A calm, neutral tool. The level has the colour; the only coloured button is Play.
- Eight tools: Move, Ground, Land, Things, Erase, Light, Snow, Story. The options for the chosen tool are on the right.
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
| `src/world/lighting.ts` | a level's hour and mist, and how far a lantern or a campfire reaches |
| `src/world/lightArt.ts` | paints the lantern and the campfire |
| `src/world/chosenLevel.ts` | loads the level the URL asks for |
| `src/editor/edit.ts` | what the tools do to a level. No screen, so every rule has a test |
| `src/editor/document.ts` | the open level, with undo |
| `src/editor/store.ts` | where levels are kept, behind the `LevelStore` interface |
| `src/editor/camera.ts` | panning, whole-pixel zoom, the tile under the pointer |
| `src/editor/picture.ts`, `art.ts` | draws the level on a canvas with the game's own art |
| `src/editor/tools.ts`, `panel.ts` | the tools, the things you can place, and the options panel |
| `src/editor/lightPanel.ts`, `lightPreview.ts` | the Light tool's options, and the light on the canvas |
| `src/editor/widgets.ts` | the buttons and switches every panel is made of |
| `src/world/snow.ts` | how deep snow lies: painting, reading and writing it |
| `src/world/snowSurface.ts`, `snowDress.ts` | snow as pixels: the ground's, and on trees, rocks, cliffs, stairs and the cabin |
| `src/world/isoSnow.ts`, `src/editor/snowArt.ts` | puts those pixels on screen in the game, and in the editor |
| `src/world/story.ts` | scenes, puzzles and gates: reading, checking, and turning them into what the game plays |
| `src/editor/storyPanel.ts`, `storyTool.ts`, `storyArt.ts` | the Story tool's options, what they do to a level, and its pictures |
| `src/editor/main.ts` | the window: pointer, touch, keyboard, menus, Play |

The editor draws with canvas 2D rather than Phaser: it needs no physics or weather, and starts at once. The hour and the lamps are shown with the game's own numbers while the Light tool is picked, or with the Light button (L). Otherwise you build in plain daylight. Shadows, sunbeams, reflections, mist and rain are seen in Play.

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
| `format` | `1`, or `2` when the level uses anything format 1 never had. An older editor then refuses the level instead of losing part of it |
| `name`, `look` | the title, and the art set: `valley` or `summer` |
| `scatter` | whether ferns, heather and rocks grow by themselves along water, paths and cliffs |
| `light` | `time` (the hour it starts at, 0 to 24), `moves` (time passes), `mist` (`natural`, `none`, `thick`). Left out when it is 19:00, moving, natural |
| `heights` | a digit per tile, 0 to 7 |
| `ground` | `.` grass, `~` water, `=` bridge, `N` or `W` stairs climbing that way |
| `path` | `#` where dirt lies on the tile's north corner |
| `pieces` | looks set by hand, `"x,y"` to `p0`–`p15` (grass and path) or `s0`–`s511` (shore). Left out when there are none |
| `snow` | `.` none, `1` a dusting, `2` snow, `3` deep. Left out when there is none |
| `things` | `{ kind, x, y, flip? }`: start, exit, checkpoint, cabin, treats, plants, dogs, lantern, campfire, and the story pieces below |
| `id`, `opens`, `scene` | on a thing: its number, so others can point at it; the gates a puzzle opens; what happens in a scene |

A level is 8 to 64 tiles a side. Waterfalls are not stored: they appear wherever water meets lower water to the south or east.

## Story

Six pieces, placed like anything else. Click one to change it.

| Piece | `kind` | What it does |
|---|---|---|
| Scene | `scene` | plays a list of steps, once per run |
| Terminal | `hack` | Marcus works it |
| Machine | `repair` | Kristian works it |
| Valve | `freeze` | Jonas works it, or hits it with ice from a distance |
| Gate | `gate` | blocks a tile until something opens it |
| Ice path | `crossing` | lies on water, which freezes over when something opens it |

**A scene starts** when the squad walks into its area (1, 3 or 5 tiles across), when the level begins, when a chosen puzzle is solved, when every enemy is down, or when the squad reaches the exit.

**Its steps:** Speech (a squad member, a kind of dog, or nobody), Camera (a tile, an enemy it follows, or back to the squad), Title, Gate opens, Shake, Wait. Watch plays that one scene in the real game.

- **Links are made by clicking.** The panel asks, the builder clicks the gate in the level. A line shows what opens what.
- **Gates side by side open as one**, so a wide gate needs one link.
- **The camera always comes back.** Nobody has to add a step for it, and it rests a moment on what it came to show.
- **A longer way takes the camera longer**, so nobody sets speeds.
- **The panel says what is missing**, such as a gate that nothing opens. The level menu's check walks through gates only when the squad can reach what opens them.
- **Puzzles have no sprites yet.** The game and the editor draw the same simple shapes.

Not built: comic panels and walking actors (they need art), and a puzzle for Christian's speed.

## Decisions

- **Paths lie on corners, everything else on tiles.** The path art is made that way, and it lets a path run on past a tile's edge.
- **Hand-set looks sit on top of the terrain.** They change only the picture. "Make automatic again" removes them all.
- **Play uses the game in a frame** with the level handed over in `sessionStorage`. The editor can't drift from the game, and stopping always gives a clean slate.
- **A finished level is in the game at once.** Every file in `public/assets/levels/` is in level select, after the route and always open. One entry in `LEVELS` (`src/levels.ts`) gives it a place on the route instead.
- **A new feature gets its own key, file and tool.** It reads and writes one optional key from its own file in `src/world/`, and has its own panel file. New tools go after the ones there are, so number keys never change.
- **Lamplight is a tint per corner, not a shader.** Every picture near a lamp is coloured from the sky's light towards warm light, corner by corner (`src/world/lamps.ts`). It works with any art set, needs no normal maps, and costs no extra drawing.
- **Stairs climb north or west only**, as the art and `iso.ts` do.
- **Snow is painted per tile but drawn as one surface.** Its edges wander, so no tile shows. It never lies on water and never hangs over a cliff.
- **Snow doesn't slow anyone.** Movement feels the same everywhere. The squad and the dogs leave footprints, and a trail in deep snow, until the level restarts.
- **Jonas' deep freeze reaches half as far again over snow** (`ICE.snowBurst`), and lays fresh snow where it bursts.
- **On a level with snow, it snows when it would have rained.**

## Next

- Updates for the Mac app without sending a new file.
- Sprites for the terminal, machine, valve and gate.
- Comic panels and walking actors in scenes.
