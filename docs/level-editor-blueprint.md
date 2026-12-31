# Level editor blueprint

Our own editor for isometric levels, made so Christian can build a level without touching code. It replaces Tiled for new levels. Open it with `npm run dev` at `http://localhost:5173/editor.html`. Add `?level=<name>` to open a level from `public/assets/levels/`; your own changed copy opens if you have one. The same levels are in the menu under the level's name, as "From the game", in the Mac app too.

## What it should feel like

- A calm, neutral tool. The level has the colour; each window has one green button, for the next step. Here it is Play.
- Nine tools: Select, Land, Nature, Build, Enemies, Goals, Story, Effects, Erase. The options for the chosen tool are on the right. See "Where things are".
- What you build is what you play. Play runs the real game on the level, from the middle of the view or from the start. Esc goes back.
- Nothing is lost: every change is saved as you work, and one drag is one undo. ⌘S, or "Save now" in the level's "…" menu, saves at once and says "Saved ✓" by the name.
- Nobody has to remember a button. What a tool shows but has not put in the level yet (a trail, an area to plant, new land, a bigger size) goes in when the tool is left in any way: another tool or tab, Level settings, Play, another level, closing the app. A note at the bottom says so, with Undo. Only Cancel, Esc and Undo let go of it. What takes something away is never done by itself: areas marked to erase, and a size that cuts, wait until their tool is opened again. A whole new landscape that is only tried on is not used when the app closes, because Undo is gone then. New tools with a button of this kind join `finishWork` in `main.ts`.
- It says why. If something can't go somewhere, the pointer tells you the reason. Checks, beside Play, says what would stop the squad from finishing.
- Automatic edges are a switch. On: shores and paths finish themselves. Off: you pick the exact piece, and nothing round it changes.

## Where things are

| Place | What is there |
|---|---|
| Top left | the level menu (levels only), the [game plan](game-plan.md), Share, Level settings, Update level (only while the level lacks something new), the [art library](art-library.md), [Bugs and ideas](shared-project.md#bugs-and-ideas), undo, redo, search and Settings. A yellow number means something waits there |
| Top right | Checks, with the number of problems, and Play. The arrow has "from the start" |
| Left | what you put into the level, in the order a level is built |
| Right | the tool's options, or what is picked. One panel at a time |
| Bottom right | Flip (while placing), Snap to grid, zoom, Fit, and View (the level map, [special things](#special-things), the grid, the light, [performance numbers](#performance-numbers), and what to draw over the level) |

| Tool | Holds |
|---|---|
| Select | change, move or remove what is there. Drag over the ground to copy an area, hold ⌘ and drag to choose several things |
| Land | Ground, Height, Trail and Random, or Snow in the older looks. Inside a building: the floor |
| Nature | Area (a mix of plants), Single (one plant), and Protect, or Wild in the older looks |
| Build | stairs, slopes, bridges, cabins, lamps, and the props and buildings of the art library. Inside a building: furniture |
| Enemies | dogs and groups |
| Goals | the start, checkpoints, the exit, treats and secrets |
| Story | Pieces: scenes, puzzles, gates. No-go areas: where the squad can't go or has to stay, and what is said there |
| Effects | light and air at one spot, and sounds at one spot |
| Erase | how wide it is, and what goes: all things, only some kinds, or the ground |

Level settings holds what is true for the whole level: Sky, Weather, Sound, Size, Look for the older looks, and Plan, which is what the game plan says about it. Inside a building it is Room settings. The same panel changes the level live in Play.

**Bring this level up to date**, behind Update level in the top bar and at the top of Level settings, lists what is new but doesn't come to a level by itself (Marcus, 28 December: the way going forward). Nothing there changes a level until somebody switches it on. Each one shows or is heard in the level at once, "Switch on all of them" is one step to undo, and a switch goes by what is in the level, so nothing about it is saved in the level. Whether a level has the newest shows without looking for it (Marcus, 31 December): Update level in the top bar has the number of what is new, the level menu has "3 new" beside each level that lacks something, and Checks says in words what is missing, also what was left off on purpose. The buttons and the marks are only there while there is something to offer: Done takes it away for that level, also when something was left off, until there is something newer (`Offered`, remembered on each computer). A new level doesn't have it. The page can always be found with the search. The list is `FRESH` in `src/editor/fresh.ts`.

The level menu holds the levels, in folders with a name and a colour, one level deep. The episodes of the [game plan](game-plan.md) come first, as folders that the plan fills. Folders and levels are dragged into place, or moved from their "…", and what was just moved can be undone there. Removing a folder keeps its levels. Everyone in the shared project has the same folders ([how](shared-project.md)), but each person folds them in and out for themselves. A level shows a picture of the ground around its start, where it is on its way, who changed it last and when. What can be done with a level is behind its "…", also when it isn't open: move, share, rename, copy, older versions, save as a file, put away. Share holds the level's way into the game ([shared project](shared-project.md)).

**Several levels, or several steps of a scene, can be chosen and changed together.** The button with the ticks beside the search puts a box on every level, and "Choose several" does it for steps. ⌘ (Ctrl on Windows) or Shift and a click starts it too, and ⌘ and a click on a folder takes all in it. ⌘A takes all that are in sight, Esc or Done lets go. While boxes show, a click ticks a level and never opens it, as opening the wrong one is slower to put right than a tick. Dragging one that is chosen takes all of them, in the order they had. Levels are moved, copied, shared, and put away or deleted; steps are moved, copied and removed. Those that are chosen but folded in or not found are counted as "not in sight". Which one a click takes is in `listChoice.ts`, as in the art library.

Settings is for the person, not the level. It is one window with four pages: Shortcuts (⌘, or ?), People (who may do what in the shared project), This Mac (signing in, GitHub, the art folder), and What's new (the version, updates and [release notes](#release-notes)).

- **Every shortcut is on the list and can be changed**, taken away or given a second one. As in VS Code, a click opens a small box: press the keys, Return uses them, Esc cancels. If another shortcut has them, the box says which before Return moves them. The cross on a key, or Delete, removes it.
- **A few never change**, so there is always a way out: Esc, Space, Tab, the arrows, and what is held while clicking. Keys that belong to the computer, such as ⌘Q, can't be chosen.
- **Tooltips and hints show the keys chosen now.**
- **The art library has the same shortcuts** for what makes sense there (`key` in `artDialog.ts`).
- **Signs go by what is typed, not by where the key is**, so `/` and `[` work on Norwegian and American keyboards alike.

Rules for anything new:

- **Older levels are not forgotten.** A new feature either works in every level by itself, or, when it would change what somebody built, gets a place in `FRESH` (`src/editor/fresh.ts`): a name, a sentence, how to see that a level has it, how to add it and how to take it back. If it isn't in the level's own picture while building, `tryOut` in `main.ts` shows it.
- **One home for each thing.** Something for the whole level goes in Level settings, something at one spot goes in a tool.
- **The everyday settings show, the rest is folded** under "More settings".
- **One brush everywhere** (Marcus, 28 December: "implement the newest controls in every place it would make sense"). Ground, Height, Snow, Floor, Trail, Random, Nature, Protect and Erase have the same row (`brushPanel.ts`):
  - **Size** is a slider from 1 to 100 tiles, Round or Square. Shift and a drag up or down on the level does the same, as does Shift with two fingers, `[` and `]`. A new tool with a brush gets all of it from `brushOf`, never its own buttons.
  - **Box, Shape and Fill** stand beside Brush wherever an area is painted or picked (`areaBrush.ts`). What is drawn round is done at once, as one step to undo. Only the eraser keeps the area to be changed first, as what it does is harder to look over. A trail is a line, and pulling the land follows the hand, so those two have only the brush.
  - **A small brush shows its tiles, a wide one a ring.** One that is an even number of tiles wide lies round the nearest corner.
  - **Any number that isn't a choice between named things is a slider**: how wide a scene or a group starts, and how long a scene waits, are free too.
- **What is outlined is what a click picks.** The pointer picks by the pixels that are drawn: the thing under it gets a line round its whole shape, and the ground gets its tile only where the ground itself shows. White is pointed at, gold is picked, red goes away with Erase. A gap of one pixel between leaves still counts as the tree. Fingers and Erase also take what stands on the tile, since small things are hard to hit.
- **A tool looks past plants to what it works on.** With Enemies a dog behind a tree can be picked; with Select the tree in front is.
- **Everything can be searched for by general words.** "Tree" finds every kind of tree. A new thing needs its words in `src/editor/find.ts`; the types demand them.
- **A new shortcut goes in `src/editor/shortcuts.ts`**, and what it does in `DO` in `main.ts`. The types demand both, and it is in Settings by itself. If people would look for it in the Mac's menus, add it to `src/editor/appMenu.ts` too.
- **Spacing is 4, 8, 12 or 16.** 4 inside bars, 8 between things that belong together, 12 between boxes, 16 from a box's edge to what is in it. Heights are 40 for buttons, fields and rows, 32 for small ones, 44 in the bars, 56 for tools.
- **What is rarely used goes behind a "…"** (`MoreMenu` in `chrome.ts`). What can't be undone asks once more there.

### Small windows

Nothing is drawn smaller and nothing goes away. `fitBars` in `chrome.ts` measures the bars and lets parts give way one at a time until they fit: the words of Checks, the state beside the level's name, the words of Level settings and Update level, Art library, Bugs and ideas, Game plan and Share, then Find and Settings into the "…" menu, then undo and redo, then a long level name is cut shorter. A button without words gets a tip with its name and key. A new button in the top bar needs its place in that order (`b1` to `b10` in `editor.css`).

### Placing things

- **The hand starts empty.** Pick a picture on the right, and each click on the level places one. Esc, or a click on the same picture, lets it go. With an empty hand, a click on something that is there picks it.
- **The hint says what is in the hand** and which keys help. When there is no room, its last parts go first.
- **A list of more than 20 has search, kinds and "Used lately".** Build has Lamps, Props, Buildings and Ways. Nature has Trees, Bushes, Rocks and Small. `src/editor/palette.ts` sorts them, by the words of each asset.
- **Everything that is picked has the same row of buttons** under its name: Flip, Turn, Duplicate, Remove, those that fit it.
- **A tool's panel folds to its title.** In a narrow window it folds by itself while something is in the hand, so the level shows. Folded in Select, it stays folded until it is opened again: what is picked still shows its own panel.

Under 1000 wide or 660 high the tools show only their icons. Under 1000 wide the panels are narrower and the hint sits under the top bar. The app's window can't be smaller than 800 by 600. Under 720 is the layout for a phone.

## How it is built

The game and the editor share the data and the rules for how a tile looks. Neither has its own copy.

| File | Job |
|---|---|
| `src/world/levelFile.ts` | the level format: read, check, write, and turn into what the game plays |
| `src/world/tileLook.ts` | which picture a tile gets, bridges' direction, where waterfalls are |
| `src/world/lighting.ts` | a level's hour, mood and mist, and each lamp's colour, reach and brightness |
| `src/world/twilight.ts` | the Painterly Twilight look: its kinds of ground and how they meet, and older terrain art in its colours |
| `src/editor/twilightArt.ts` | that look's art on the canvas |
| `art/twilight.mjs` | packs its ground and plants from `art/pixellab/twilight/` |
| `src/world/levelWeather.ts` | a level's rain and wind |
| `src/world/turning.ts` | weather that turns bit by bit when it is changed |
| `src/world/lightArt.ts` | paints the lantern and the campfire |
| `src/world/chosenLevel.ts` | loads the level the URL asks for |
| `src/editor/edit.ts` | what the tools do to a level. No screen, so every rule has a test |
| `src/editor/document.ts` | the open level, with undo |
| `src/editor/store.ts` | where levels are kept, behind the `LevelStore` interface |
| `src/editor/under.ts` | what the pointer is on, pixel by pixel, and the line round it |
| `src/editor/camera.ts` | panning, whole-pixel zoom, the tile under the pointer |
| `src/editor/enlarge.ts`, `frame.ts` | makes a level bigger or smaller, and the edges and handles that are dragged for it |
| `src/editor/picture.ts`, `art.ts` | draws the level on a canvas with the game's own art |
| `src/editor/tools.ts`, `panel.ts` | the tools, the things you can place and which tool has them, and the options panel |
| `src/editor/find.ts` | the search: general words for every thing, tool and setting |
| `src/editor/palette.ts` | what Build and Nature list: kinds, search and what was used last |
| `src/editor/hint.ts` | draws the line that says what to do now, with its keys |
| `src/editor/shortcuts.ts` | every shortcut: its usual keys, the chosen ones, and reading what is pressed |
| `src/editor/chrome.ts` | the bars in small windows, the "…" menus and the tips |
| `src/plan/` | the [game plan](game-plan.md) and its cutscene maker |
| `src/editor/levelMenu.ts` | what the level menu and Share show |
| `src/editor/sort.ts` | dragging things in a list to sort them, one or all that are chosen. Every list with an order uses it, beside its buttons for moving up and down |
| `src/editor/settingsDialog.ts` | the Settings window, which holds the pages |
| `src/editor/keysDialog.ts` | its Shortcuts page: finding and changing them |
| `src/editor/settingsPanel.ts` | Level settings and Room settings |
| `src/editor/fresh.ts` | Bring this level up to date: what older levels can get |
| `src/editor/lightPanel.ts`, `lightPreview.ts` | the Sky tab, a picked lamp's options, and the light on the canvas |
| `src/editor/weatherPanel.ts`, `weatherPreview.ts` | the Weather tab, and rain and snow on a canvas of their own, on every frame |
| `src/editor/area.ts`, `areaPanel.ts` | copying a whole area: taking it, turning it and putting it down, and its options in Select |
| `src/world/painterly/turn.ts` | turned pictures: where each part of them and what they block ends up |
| `src/editor/group.ts` | several things at once: which a square goes round, moving and copying them |
| `src/world/way.ts` | where the squad can walk, and what is in its way: the check behind Checks, and on levels that ship |
| `src/editor/wayView.ts` | the way, drawn over the level |
| `src/editor/kept.ts` | the squares in which such views are kept, drawn again only where something changed |
| `src/editor/nearby.ts` | what stands near a place, for rules that ask what is in the way |
| `src/editor/overview.ts`, `miniature.ts` | the level map in the corner, and a level drawn small |
| `src/editor/widgets.ts` | the buttons and switches every panel is made of |
| `src/world/plants.ts` | a plant's size and colour, and how much grows by itself |
| `src/editor/grow.ts` | what the Nature brush grows where: the ready mixes, clumps, room beside paths, ways kept open |
| `src/editor/landscape.ts` | a landscape that makes itself: its ground, trails, open places and plants, round what stays |
| `src/editor/terrain.ts`, `links.ts` | its hills, rivers and lakes, and the stairs and bridges that join every place |
| `src/editor/trail.ts`, `trailTool.ts` | a trail with forest too thick to get through on both sides, and the Trail tab |
| `src/editor/mountain.ts` | mountains drawn along their top: Land, Height ([tilesets.md](tilesets.md#a-mountain-in-one-stroke)) |
| `src/editor/climb.ts` | a winding path that climbs a hillside: Land, Height, Climb ([tilesets.md](tilesets.md)) |
| `src/editor/landTool.ts`, `landPanel.ts` | the Random tab: its state, its options and the pictures of the ideas |
| `src/editor/eraser.ts`, `eraserPanel.ts` | what the eraser takes, and its options |
| `src/editor/outlineTool.ts` | drawing a box or a shape and pulling its corners: what the eraser and no-go areas share |
| `src/editor/limitTool.ts`, `limitPanel.ts` | no-go areas on the level, and their tab under Story. The rules are in `src/world/limits.ts` |
| `src/editor/eraseTool.ts` | marking what goes with a box, a shape or a patch: the pointer, the lines and the bar under the level |
| `src/editor/areas.ts` | the marked areas: which tiles they are on, and what is in them, counted |
| `src/editor/patches.ts` | all of one sort that stand close to each other |
| `src/editor/doomed.ts` | what goes with the marked areas, in red, in squares that are kept |
| `src/editor/lines.ts` | lines, dots and handles over the level |
| `src/editor/sizePlan.ts` | a new size for the level while it is only a plan: how far, what comes along, what goes, the new land |
| `src/editor/sizeTool.ts`, `sizePanel.ts`, `frame.ts` | pulling the frame, the Size page, and the line with its handles |
| `src/editor/areaLine.ts` | the line round an area of tiles and the light over it |
| `src/editor/plots.ts` | the same for a wide eraser that hovers, in plots of 8 × 8 tiles, so only its rim is looked at closely |
| `src/editor/brushSize.ts`, `brushPanel.ts`, `areaBrush.ts` | the brush every tool shares: its sizes, its row in the panel and which tool has which ways, and painting a box or a shape |
| `src/editor/plantPanel.ts` | Nature's options in the older looks, and a picked plant's |
| `src/world/tallGrass.ts` | tall grass: where its tufts stand, how it sways and bends |
| `src/world/snow.ts` | how deep snow lies: painting, reading and writing it |
| `src/world/snowSurface.ts`, `snowDress.ts` | snow as pixels: the ground's, and on trees, rocks, cliffs, stairs and the cabin |
| `src/world/isoSnow.ts`, `src/editor/snowArt.ts` | puts those pixels on screen in the game, and in the editor. Painterly Twilight has its own: [Snow](painterly-twilight.md#snow) |
| `src/editor/snowPanel.ts` | the Snow tab of Land |
| `src/world/story.ts` | scenes, puzzles and gates: reading, checking, and turning them into what the game plays |
| `src/world/enemies.ts` | what a dog sees and where it walks, and groups: reading, checking, and running them |
| `src/ai/patrol.ts` | how a dog walks its stops |
| `src/editor/enemyPanel.ts`, `enemyTool.ts` | the Enemies tool's options, what they do to a level, and what an enemy still needs |
| `src/world/levelSound.ts` | a level's music, the sounds in it, and what is heard where |
| `src/audio/ambience.ts` | plays the sounds round the squad |
| `src/editor/soundPanel.ts`, `listen.ts` | the Sound tab, a picked sound's options, and hearing one while building |
| `art/sounds/` | makes the music and the nature sounds (`npm run sounds`, needs ffmpeg) |
| `src/world/secrets.ts` | hidden paths, cracked walls and chests: reading, checking, and running them |
| `src/world/secretArt.ts`, `secretsView.ts` | their pictures, and how they stand in the game |
| `src/editor/secretPanel.ts` | the Goals tool's options, and what they do to a level |
| `src/editor/storyPanel.ts`, `storyTool.ts`, `storyArt.ts` | the Story tool's options, what they do to a level, and its pictures |
| `src/world/rooms.ts`, `roomsView.ts` | the insides of buildings: floor, walls and furniture, and how they stand in the game |
| `src/editor/roomArt.ts` | a room and its light on the canvas |
| `art/rooms.mjs` | paints the floors, walls and furniture |
| `src/editor/main.ts` | the window: pointer, touch, keyboard, menus, Play |

The editor draws with canvas 2D rather than Phaser: it needs no physics or weather, and starts at once. The hour, the lamps and the sunbeams you placed are shown with the game's own numbers while Level settings or Effects is open or a lamp is in hand, or with "The level's light" under View (L). Otherwise you build in plain daylight. Shadows, reflections, mist and fireflies are seen in Play.

## The Mac app

`desktop/` is a small Electron shell for building levels without the repo or a terminal. The built game and editor are inside it, so it works offline.

| File | Job |
|---|---|
| `desktop/main.mjs` | the window, and serving the built site at `squad://editor` |
| `desktop/files.mjs` | everything that touches files, with tests |
| `desktop/art.mjs` | the art folder: its inbox, its library and the rules in it, with tests |
| `desktop/github.mjs` | signing in to GitHub and sending approved art, with tests |
| `desktop/updates.mjs` | fetching a newer editor and game, and going back from a broken one, with tests |
| `desktop/menu.mjs` | the menus at the top of the screen, as the page asks for them, with tests |
| `src/editor/appMenu.ts` | what is in those menus, with tests |
| `desktop/pack.mjs` | numbers a build, puts the release notes beside it, and packs it as an update |
| `desktop/preload.cjs` | what the page may ask for: read and write work in progress, share a level, pick a file, update, the art folder, the menus |
| `src/editor/desktop.ts` | the app's `LevelStore` |
| `scripts/importLevels.mjs` | `npm run levels`: checks the shared levels and copies them into the game |

- **Work in progress is kept on that Mac**, in the app's own folder. In the [shared project](shared-project.md) it is sent on from there. Two people never save over each other.
- **"Save a copy as a file" is in every editor**, for everyone, signed in or not: in the level's "…" menu and in Share.
- **The shared folder is the old way to share**, and is in Settings, This Mac, for everyone. It doesn't reach the shared project. The folder is `Crazy Squad Levels` in iCloud Drive if it is there, otherwise the app asks. It never makes that folder, because a second one with the same name would not be the shared one.
- **Sharing never loses a level.** What it replaces moves to `Older versions`.
- **The page decides what is in the menus** at the top of the screen (`appMenu.ts`), so they change with an ordinary update, show the shortcuts each person chose, and have ticks for how things are now. The app only knows the Mac's own items (such as Copy and Quit) and its own three: the shared folder, changing it, and looking for updates.
- **The page hears a key before the menus do.** The menus get what it leaves, so ⌘Z in a text field undoes the words. Keys without ⌘ are only shown there. `[` and `]` are left out, because the Mac would show other keys on a Norwegian keyboard.
- **The app is not signed by Apple.** It has a local signature only, so the first open on a Mac goes through System Settings, Privacy & Security, Open Anyway.
- **One link always has the newest app:** `/app` on the shared project's service (`server/pages.ts`), with the steps to install it. The invite page leads there too, and so does "Get the new app" in the editor.

GitHub builds it (`.github/workflows/mac-app.yml`) and opens the editor and the game in it before handing it over. When a change to `desktop/` reaches main, it also puts the app on the `editor` release, where the link finds it. GitHub sometimes has no Mac free: the run then fails after 15 minutes, the link keeps the app before it, and the run has to be started again. Build it yourself on a Mac with `npm ci && npm run dist` in `desktop/`.

### Updates

Every merge to main that changes the editor or the game puts a new version on the `editor` release on GitHub (`.github/workflows/editor-update.yml`). That takes about a minute. The app looks there when it opens, when it comes to the front, every 20 seconds while it is in front and every minute while it isn't, and fetches a newer version quietly.

- **A window says that an update is available, with its release notes** (`offerUpdate` in `news.ts`), once it is fetched and ready. It takes no focus and stops nothing, waits while the game is played, and Later puts it away until the next version. The Update button at the top stays. Until one of them is pressed, or the app is opened again, nothing changes.
- **Looking costs the editor nothing.** It is one request of about a hundred letters, made by the app and not the page, and the page hears only of a change. Unpacking runs off the main thread, so a brush stroke doesn't stutter while an update comes in. GitHub stops answering at about 40 looks a minute from one place; without an answer the app waits longer each time (`nextLook` in `updates.mjs`).
- **An update swaps the editor and game inside the app, not the app round them.** An app without an Apple signature may not replace itself. A change to the round part (`main.mjs`, `menu.mjs`, `files.mjs`, `art.mjs`, `github.mjs`, `preload.cjs`, or the icon, `icon.png`) needs a new app: raise `APP` in `updates.mjs` when the new editor depends on it.
- **A damaged download is thrown away.** Its checksum has to match.
- **A version that doesn't start is dropped.** The app goes back to the one before it by itself, and never tries that one again.
- **Work in progress is outside the editor**, so an update can't replace it. `Work/levels-before-update.json` keeps a copy from just before.

### Release notes

What each update brought, in plain words, is under Settings, What's new. It is in the Help menu and the search too. The page also says which build this is and when it came out.

- **After an update a "What's new" button** stands where the Update button was, until it is pressed.
- **Whoever skipped updates sees all they missed**, first and apart from the rest. The editor remembers the last build this person read about (`localStorage`, `crazy-squad/editor-news`). Someone who never looked gets only the newest as new.
- **A note is a file in `notes/`**, written as [notes/AGENTS.md](../notes/AGENTS.md) says. Its build and date come from git (`scripts/notes.mjs`): the step on main that brought the file.
- **GitHub stops a pull request that changes the editor or the game without a note** (`.github/workflows/release-note.yml`), unless its text has a line `No release note: <why>`.
- **Nothing waits for it.** At the start only `build.json` is read, a hundred letters. `notes.json` is read when the page is opened, and shows 20 notes at first, or all that are new.

## The level file

`public/assets/levels/<name>.json`, played with `?map=iso&level=<name>`. Terrain is rows of characters, so a diff reads as a map.

| Key | Holds |
|---|---|
| `format` | the lowest that has everything the level uses, so an older editor refuses the level instead of losing part of it. `2` brought light, snow and story. `3` brought the mood, lamp settings, sunbeams and weather. `4` brought tall grass. `5` brought patrols, sight and groups. `6` brought secrets. `7` brought sound. `8` brought sizes and colours of plants, and settings for wild ones. `9` brought insides, and more than one cabin. `10` brought the twilight look, its ground and its plants. `11` brought plants off the middle of their tiles. `12` brought Painterly Twilight. `13` brought everything standing anywhere, off the grid `14` brought puddles that always or never lie there. `15` brought things from the art library. `16` brought signs with words of their own. `17` brought things that are turned. `18` brought levels with no leaves in the wind, or many. `19` brought levels of more than 64 tiles a side. `20` brought levels of more than 128, with rows and plants packed. `21` brought ground that was taken away. `22` brought no-go areas. `23` brought trails that can be worked on again. `25` brought areas to stay inside, which an older editor would turn round. `26` brought slopes and [tilesets](tilesets.md). `30` brought snow to Painterly Twilight. `31` brought blizzards, drifts and snow that builds up. `32` brought ice |
| `name`, `look` | the title, and the art set: `valley`, `summer`, `twilight` or `painterly` ([its own document](painterly-twilight.md)) |
| `scatter` | whether ferns, heather and rocks grow by themselves along water, paths and cliffs |
| `wild` | what is not as usual of those wild plants: `water`, `cliffs`, `paths`, `open` and `meadow` (tufts and daisies), 0 to 300 per cent, `without` (kinds that don't grow) and `seed` |
| `light` | `time` (the hour it starts at, 0 to 24), `moves` (time passes), `mist` (`natural`, `none`, `thick`), and what is not as usual of `day` (minutes a whole day takes), `lamps` (`dusk`, `always`, `off`), `warmth`, `brightness` (-100 to 100), `haze`, `shadows`, `beams`, `motes` (per cent). Left out when all of it is as usual |
| `weather` | what is not as usual of `rain` (`natural`, `clear`, `cloudy`, `drizzle`, `heavy`, `blizzard`), `puddles` (`rain`, `always`, `none`; Painterly Twilight only), `leaves` (`some`, `none`, `many`; Painterly Twilight only), `wind` (`still`, `breeze`, `windy`, `storm`) `blows` (`right`, `left`), and for snow in Painterly Twilight `snow` and `drift` (0 to 100), `line` (the height it starts at) `builds` (it builds up while it snows) and `ice` (all water is frozen) |
| `heights` | a character per tile, `0` to `7`, and on to `e` (14) in [Painterly Twilight](tilesets.md) (`format` 27) |
| `ground` | `.` grass, `~` water, `=` bridge, `N` or `W` stairs climbing that way, a space where there is no ground (`format` 21), and the letters of [slopes](tilesets.md) (`format` 26) |
| `sets`, `walls`, `steps` | the names of the [tilesets](tilesets.md) in the level, and where cliffs and stairs are made of them |
| `path` | `#` where dirt lies on the tile's north corner |
| `floor` | what lies on the tile's north corner in the twilight look: `d` deep forest floor, `e` packed earth, `r` rock, `w` wet ground. Left out when there is none |
| `pieces` | looks set by hand, `"x,y"` to `p0`–`p15` (grass and path) or `s0`–`s511` (shore). Left out when there are none |
| `tall` | `^` where tall grass grows. Left out when there is none |
| `snow` | `.` goes by the whole level, `0` stays bare (only Painterly Twilight), `1` a dusting, `2` snow, `3` deep. On water in Painterly Twilight: `0` open, `1` thin ice, `2` firm ice. Left out when nobody painted. The snow of the whole level is `snow` and `line` in `weather` |
| `limits` | no-go areas: `at` (its corners, `[x, y]` in world px), `says` (up to 140 letters, may be empty) and `who` (as in a scene's speech; left out: whoever is played). `stay: true`: the squad stays inside it instead. Left out when there are none |
| `things` | `{ kind, x, y, flip? }`: start, exit, checkpoint, cabin, treats, plants, dogs, lantern, campfire, sunbeam, group, hidden path (`hidden`), cracked wall (`wall`), treat chest (`chest`), and the story pieces below |
| `kind` | `lib:<id>` as a `kind` is a thing from the [art library](art-library.md). One that is missing stays in the file |
| `says` | what is written on a thing from the art library that can be read, when it is not what all of them say. A new line is a new page |
| `dog` | on a dog: what is not as usual of `sees` (tiles), `walk` (its stops, `[x, y]`) and `round` |
| `group` | on a group: `who` (how many of each kind), `start` (`walk` or `after`), `size` of its area, `after` (the id it comes after), `from` (where it comes in) |
| `secret` | what is not as usual of `as` (`birch` or `rock`) and `plain` (no glint) on a hidden path, and of `holds` (`power`) on a chest |
| `lamp` | on a lantern or a campfire: what is not as usual of `colour`, `reach`, `bright` (per cent) and `steady` |
| `sound` | what is not as usual of `music` (`none`, or one of `TRACKS` in `levelSound.ts`) and `nature` (nature is heard by itself) |
| `voice` | on a placed sound (`sound-river`, `sound-falls`, `sound-wind`, `sound-fire`, `sound-birds`, `sound-crickets`): `reach` in tiles and `loud` in per cent, when not as usual |
| `plant` | on a tree, bush or rock: what is not as usual of `size` (50 to 160 per cent) and `colour` (`fresh`, `dark`, `gold`, `red`), and `x` and `y`: how far it stands from the middle of its tile, from -8 to 7 world px |
| `dx`, `dy` | on everything else that can stand off the grid (`src/world/offGrid.ts`): how far it stands from the middle of its tile, from -8 to 7 world px. A cabin is held by the tile at its north corner |
| `inside` | on a cabin: `look` (`stone`) and `light` (`dim`, `dark`) when not as usual, `floor` (rows, `#` where there is floor) and its own `things`, furniture among them. Left out, the cabin has the painted room it always had |
| `id`, `opens`, `scene` | on a thing: its number, so others can point at it; the gates a puzzle opens; what happens in a scene |

A level is 8 to 64 tiles a side. Waterfalls are not stored: they appear wherever water meets lower water to the south or east.

## Light and weather

- **The hour gives the light, the mood changes it.** Warmth, brightness, haze, shadows, sunbeams and fireflies are laid over whatever the hour brings, so they hold as time passes. At their middle they change nothing.
- **A ready mood sets all of it in one click:** the hour, the light, the mist and the fireflies. Twilight is the light of the Twilight Clearing and stays at 22:00. The green looks get a cooler light than the twilight look, whose art is cool already, and a ready mood follows when the look is changed. Normal is the light a level has when its file doesn't say. A new level starts with the twilight look and mood. The weather, the look and the lamps placed in the level stay as they are, and one undo takes it back.
- **Click a lamp to change it.** Colours are a set of seven, so they fit the art. Where two meet, they mix.
- **Lamps close together share one glow** (`glowShares`), so a camp full of them stays readable instead of turning white.
- **Thick mist covers, natural mist brightens.** Thick mist drifts over the level in banks at any hour.
- **Darkening a level brings its lamps up**, whatever the hour.
- **The twilight look has more ground and more plants.** Deep forest floor, packed earth, rock and wet ground are offered under Land only there, and so are the oak, the pine and ten smaller things. Another look draws packed earth as a path and leaves the other three out. Water, cliffs, stairs and bridges are the valley's in twilight colours; the cabin keeps its own. The texture belongs to the place and not to the tile, so no grid shows.
- **Sunbeams at night are moonbeams:** cooler and fainter.
- **Sunbeams you place take over** from the few that fall by themselves, and always find a gap in the leaves. They lean and fade with the sun.
- **Weather either comes and goes or lasts.** Lasting rain starts with wet ground and full puddles.
- **Weather that is changed turns, it never jumps** (Marcus, 2026-12-24). Rain, clouds and wind take 2.5 seconds, wet ground 3.5 and puddles 5 (`TURN` in `turning.ts`). The last drops fall to the ground, snowflakes fade, and leaves in the air still land. It holds while building and while the game runs, where the ground and the puddles dry at the game's own slower pace. Another level opens with its weather settled, and so does everything for those who asked their computer for less motion. Seen from so far away that a level is put together from finished squares, the ground changes square by square.
- **Puddles follow the rain, always lie there, or never do.** Where they gather comes from the ground: most on trodden earth, few on grass, none by cliffs, stairs, bridges and rivers.
- **Leaves blow off the trees:** none, some or many. They show while building too, in the wind of the level.
- **Light, weather and sound can be changed while the game runs.** The button beside "Back to building" opens the same options over the game. The game gets each change in a message and the level keeps it. Lamps and sunbeams are placed while building.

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

**A scene starts** when the squad walks into its area (1 to 31 tiles across, always an odd number, so it has a middle), when the level begins, when a chosen puzzle is solved, when every enemy is down, or when the squad reaches the exit.

A level with a size other than 1, 3 or 5, or a wait other than 1, 2 or 4 seconds, is format 24: an older editor would quietly put another one in its place, so it refuses the level instead.

**Its steps:** Speech (a squad member, a kind of dog, or nobody), Camera (a tile, an enemy it follows, or back to the squad), Title, Gate opens, Shake, Wait. Watch plays that one scene in the real game.

- **Links are made by clicking.** The panel asks, the builder clicks the gate in the level. A line shows what opens what.
- **Gates side by side open as one**, so a wide gate needs one link.
- **The camera always comes back.** Nobody has to add a step for it, and it rests a moment on what it came to show.
- **A longer way takes the camera longer**, so nobody sets speeds.
- **The panel says what is missing**, such as a gate that nothing opens. The check walks through gates only when the squad can reach what opens them.
- **Puzzles have no sprites yet.** The game and the editor draw the same simple shapes.

Not built: comic panels and walking actors (they need art), and a puzzle for Christian's speed.

## Enemies

Click a dog or a group to change it.

- **Kinds:** Guard, Lookout, Sleeping and Patrol are ready-made settings (`DOG_TYPES` in `src/world/enemies.ts`). Anything changed after that makes it "your own mix". The kind itself is not saved: it is read from the settings.
- **Sees:** a slice of a circle, 30° to all round, 2 to 18 tiles long. R turns the dog, in the hand and when picked. Three dots in the level turn the view and shape it. Gold is what it really sees: cliffs, tree trunks and closed gates hide the squad (`dogView.ts`, with the game's own line of sight).
- **Suspicious first:** a "?" that fills with gold as the dog gets surer, faster the nearer the squad is. Until it is full the squad can slip away. Then the dog goes to look where it last saw them.
- **Hears:** running and fighting within the dotted ring, through walls too. Walking is quiet. A noise makes a dog look, it doesn't make it sure.
- **Asleep:** sees nothing until a noise, a hit, a bark or a touch wakes it. After that it stays awake.
- **Barks for help:** a dog that is sure brings those within 10 tiles along. It can be turned off.
- **Dogs from before format 28** have no `cone`. They see all round and attack at once, as they always did, until a kind is chosen or "Bring this level up to date" is used.
- **Walks:** the builder clicks its stops in order. It strolls back and forth or round, and rests at each stop. After a chase it goes back to its round, or to its spot if it has none.
- **A group isn't there at first.** It has up to 12 dogs, a spot to come from, and a reason to come: the squad walks onto its marker, or a puzzle, a scene or another group is done. Groups after each other make waves.
- **A group comes for the squad.** It knows where they are until it sees them itself. The dogs come in one after another, in a puff of dust.
- **A scene can start when a group is beaten**, so an ambush can hold a gate shut. "Every enemy is beaten" counts groups that have not come yet.
- **After a restart** a group beaten before the checkpoint stays away. The others come again.
- **The panel says what is missing**, such as a stop the dog can't walk to.

## Secrets

Three pieces, and the cat treats. Pick one and click, or drag to make a path longer or a wall wider.

- **Hidden path:** looks like a spruce, a birch or a cliff, but the squad walks right through. It takes the look of what it is placed beside. It glints now and then, unless the builder turns that off. It turns see-through while someone is in it, and dogs can't see through it from outside.
- **Cracked wall:** as tall as the cliff it stands in. Anyone can break it, with one combo, two swings of the wrench or three ice balls. It cracks more with each hit and leaves rubble.
- **Treat chest:** the reward for finding every cat treat. It opens when the squad walks up to it, and says how many are missing until then. It holds health (everyone gets up again, with full health) or power (the squad hits twice as hard for the rest of the level).
- **A scene can start when every treat is found**, so finding them all can also open a gate.
- **Touching pieces of a kind are one secret.** The game counts secrets as they are found, and Level complete shows how many. Level select marks a level where every treat is found.
- **After a restart** what was found before the checkpoint stays found.

## Sound

- **Nature is heard by itself.** Water, waterfalls, campfires, wind and rain sound where they are, birds sing by day and crickets at night. One switch turns it all off. Snowy levels have no birds, crickets or rain.
- **Placed sounds add to that.** The ring shows how far one is heard, and it gets louder as the squad comes closer. A sound can stand anywhere, over water too, and nothing shows in the game.
- **The nearest of a kind is the one you hear**, so ten campfires are not ten times as loud.
- **A level has one piece of music, or none.** It starts with none.
- **Listen plays a piece or a sound while building.** In Play they are chosen with "Light, weather and sound".
- **Hear the level** (the speaker at the bottom right, or K) plays the level while building: its music, and what the squad would hear from the middle of the view (`ears.ts`, with the rules of `src/world/levelSound.ts`). It is off until it is switched on, and each computer remembers it. It rests while the game, the art library or the game plan is open, and while Listen plays. It is as loud as the game's own volumes. Dogs don't silence the birds here, and showers that come and go aren't heard.
- **Music and nature are our own**, written and made by the scripts in `art/sounds/`. Steps, blows and barks start from free recordings (CC0), listed in `src/audio/sounds/CREDITS.md`. A better recording can replace a file of the same name.
- Volumes follow Music and Sound effects in Settings. While the game is paused, nature is quieter.

### Sound that follows the game

The first piece of the sound director Marcus asked for on 2026-12-28. It only reads the game (`src/audio/mood.ts`), so nothing in it can change a fight.

- **The wood warns you.** Birds and crickets fall silent when a dog comes within 17 tiles (dogs see 9), or 12 from where a group will come in. They come back slowly.
- **An ambush is told by the silence alone.** The music doesn't change until the dogs are there.
- **The same piece gains layers.** Each of the six has a `-tense` layer for dogs that are near and a `-fight` layer for a fight. They have its beat and a length that comes round with it, and play all the time without being heard, so they can fade in at any moment. The fight goes on for 3 seconds after the last dog lost you.
- **Steps** are heard on the frame where a foot comes down, by the ground under it (`src/audio/steps.ts`).
- **From afar a sound is dull**, and clear close by. So are wind, rain and birds heard from inside a building.
- **Nothing sounds the same twice in a row:** an effect has several takes, each a little higher or lower.
- **What matters is heard.** When someone is hurt, a dog barks, a puzzle is solved or a secret is found, the music and nature step back for a moment. While someone speaks they stay a little lower.
- **Echo comes by itself** inside caves and buildings, stronger the more floor they have. It can't tell wood from stone.
- **Slow-mo dulls the music**, and it clears again as time picks up.
- **Dogs have paws you can hear**, as long as they are in the picture.
- **A hidden theme:** five notes that lie in the music now and then in calm moments, after 50 seconds and then every two to three minutes, in the key of the piece and on a bar where they fit (`src/audio/theme.ts`). `hunt` has none.
- **Swapping a sound:** put a file named after the effect in `src/audio/sounds/` and it goes before ours.
- **Nothing crackles.** With everything at once the loudest peaks are held back, last of all, so a full fight can't go over the top (`limit` in `src/audio/sound.ts`).
- **Not built yet:** a level's own say over the theme and the echo, themes for others in the story.

## Several things at once

The same keys as in the art library:

- **⌘ (Ctrl on Windows) and a drag in Select** draws a square. What has its foot inside it is chosen. ⌘ and a click takes one more or lets it go, Shift adds a square to what is chosen, ⌘A takes all, Esc lets go. While ⌘ is held the signs of light and air show, so they can be chosen too.
- **They move, are copied and removed together**, by dragging one of them, the arrow keys, ⌘D and ⌫. They all fit or none of them moves, and a note at the pointer says why. If one of them keeps to the grid, all go by whole tiles.
- **Shift and drag takes a copy away**, of one thing or of all that is chosen. Copies point at each other where the originals did, and a copied dog walks its round where the copy is. The copy shows as soon as there is room for it.
- **A click beside everything lets go**, on empty ground or outside the level.
- **⌘C and ⌘X take what is picked**, and ⌘V puts it down as often as you like, without the ground between, in this level or another. ⌘X removes it.
- **⌥ while dragging** moves at a quarter of the pointer's speed, so every px can be hit from far away too. Shift with the arrow keys takes five steps.
- **Shift lines up with the grid** while placing, and once a drag has begun. In the level editor it places freely when Snap to grid is on.
- **The box round what is picked has a round handle that turns it** round its foot: plants, stones and all from the art library. Steps of 5°, ⌥ 1°, Shift 45°, and a double-click sets it straight. What it blocks, its lights, effects, shadow and what it goes in front of turn along with the picture (`src/world/painterly/turn.ts`). Flipping a turned one mirrors it as it is seen. Only one at a time. The handle goes to another side of the box when there is no room over it.

## Erasing

Four ways: **Brush** takes at once. **Box**, **Shape** and **Patch** mark an area first, which can be changed until it is erased.

- **The brush's ring is what it reaches, and red is what goes**, before the click. At its smallest it takes the one thing that is pointed at.
- **Round or square.** The square covers whole tiles, as many each way as its size says, so it makes straight edges along the grid. On the screen it lies on the land like a tile does.
- **Shift changes the brush's size without the panel**, in every tool with a brush: hold it and drag up for bigger, down for smaller, with one finger pressed or two fingers swiping (a wheel does too). The ring stays where it is and nothing is erased. What a trackpad rolls on after the fingers left never moves the view (`SizeSwipe` in `brushSize.ts`).
- **Box** lies along the tiles. **Shape** is drawn by hand or corner by corner, and the two can be mixed. Near its yellow start the line jumps there and says so ("Click to close"): it pulls from 26 px and holds until 34, so it doesn't flicker. Double click and Return close it too, ⌫ takes back a corner.
- **Patch** takes all of one sort that stand close to each other, or all of that very kind. What is pointed at lights up. It need not be hit exactly, small plants give way to what is bigger, and another patch has to be meant for a moment before it takes over. A click marks it, a click on a marked one lets go, and a drag moves the view.
- **Several areas add up.** "Keep this part" (or ⌥ for one of them) takes a piece out again. Corners, the dots between them and the handle in the middle can be dragged. Undo goes back through the marking first, one step at a time, and then through the level.
- **The bar stands still**, at the bottom in the middle, and its green button says how many things go. Hold the eye to see the level without them. Return erases, Esc lets go.
- **One list says what goes**, with how many there are, or "3 of 5" in the marked area. An exit and checkpoints stay unless they are ticked. "How much of it" thins out: which ones go is fixed by where they stand, so doing it twice takes no more. "Erase outside it instead" turns it round, and "Cut the level down to this area" opens the level's size with that frame. ⌥ click with the brush chooses only the kind under the pointer.
- **A thing goes when its foot is in the ring or the area**, not its leaves. A building goes when any part of it is.
- **The ground too** leaves a hole. What stands on it goes as well, but for light, sounds and the squad's start, which keeps its tile. So does an exit that isn't ticked. Nobody can walk or stand there; shots pass over. Painting any ground with Land fills it, as high as the land beside it. Inside a building it takes up the floor.
- **It stays fast in the largest level** because each tile knows whether it is in, out, or on an edge (`Marked` in `areas.ts`). Only what stands on an edge is looked at closely, and only the squares of red that an edge goes through are drawn again.
- **In the file** a hole is a space in `ground`, and the level is format 21, so an older editor or game refuses it. Without holes nothing changed.

## Copying an area

Drag over empty ground with Select and press Copy (⌘C), then click to put the copy down as often as you like, in this level or another. "Save for later" keeps it in the list with a name.

- **What you see before the click is the result.** The preview is the real level with the copy in it, shores and paths joined.
- **A copy sits on the land it is put on.** It is raised or lowered as a whole, so a camp from the valley can go on a plateau.
- **Paths join at its rim.** Everything else in the area is replaced.
- **A copy stands on its own.** A copied terminal opens the copied gate. A link to something outside the area is let go, and Checks says what is missing.
- **"Bring the ground" off** puts down only the things, where they fit.
- **Mirror swaps left and right.** There is no turning, because stairs and steep slopes climb north or west only.
- **The squad's start is never copied or covered**. A copied cabin brings a copy of its inside.
- **A saved area is a small level** in the same format, kept with the work in progress (`stamps`). A new thing a level can hold is copied by itself. If it points at another thing or a tile, add it to `relink` in `story.ts`.

Saved areas stay on that Mac. To hand one over, put it in a level and share that.

## How big a level can be

A Painterly Twilight level can be 512 × 512 tiles, an older look 64 × 64: those draw every tile by itself. New level offers 16 to 512. **Change size** under the level map, or Size in Level settings, makes a level bigger or smaller.

- **It is a plan until "Make it".** A frame lies round the level, with a handle on every edge and corner, and an edge can be held anywhere along it. Out adds land, in cuts it away (red). The handle in the middle slides the frame. ⌥ moves both sides, ⇧ as much both ways. The size can be typed too, and "Where it grows" says which side then moves. Undo, Esc or Cancel lets go of the plan, and Cancel brings the view back. Left any other way, a bigger level is made and a cut waits (`sizeTool.ts`, `sizePlan.ts`).
- **New land is shown for real before it is made**: it carries on what is there, or is forest, meadow, water or bare grass. "Another one" grows it differently. It is made a little in every frame, once the frame lies still, and "Make it" puts in that same land. The older looks only get bare grass.
- **The page says what it means**: the new size, how long it takes to walk along it, how many tiles come and what goes.
- **The start and the exit come along** to the nearest dry and free tile in the frame. If there is none, it can't be made, and the page says so.
- **An edge held against the side of the window moves the view along.** From far away it goes a few tiles at a time, to a round size.

- **Making it bigger loses nothing.** Everything keeps its place in the land, and what points at a tile still points at the same one (`src/editor/enlarge.ts`). Undo takes the land away again.
- **What leaves the level goes on:** hills, rivers and paths up to 12 tiles wide. What is wider lies along the edge, such as a shore or a road, and becomes plain land.
- **Treats someone has found** are known by their tile. Land added or cut up to the left or up to the right moves every tile, so in a level that is in the game already they count as new. Use the sides down to the left or right there.
- **Places past the 64th tile** have numbers of their own (`placeId`), so those in older levels keep theirs.
- **A cut takes what stands on that land, also in part.** What pointed there lets go. 8 tiles is the least, and 8 rows of the old land always stay.
- **Work follows what is in view and what changes, never the whole level.** The land is made in squares of 32 × 32 tiles (`src/world/painterly/land.ts`), things are looked up by where they are drawn (`src/world/near.ts`, `src/editor/places.ts`), and Undo keeps only what a step changed (`src/editor/steps.ts`). New code that runs in a frame or a stroke must keep to this. A rule that asks what is in the way takes what is near first (`src/editor/nearby.ts`): one look at where each thing is costs a few ms in the largest level, working out what each one covers costs seconds.
- **A stroke says which land it touched** (`doc.touch(part)` in `document.ts`), and then the places, the land, the pictures of the plants and Undo look at that part alone. Leave `part` out when anything else changed than land in it and things that were taken away: then everything is compared, once.
- **Saving a level above 100 × 100 goes a little at a time** (`saving` in `store.ts`, `writeSteps` in `levelFile.ts`), and starts over when the level changes. Closing the window, opening another level and Save now still write all of it at once.
- **Moving the view paints nothing extra.** The canvas is a sixth of the window larger on each side than what shows. While what shows is still on it, the browser only moves the finished picture (`place` in `painterlyPicture.ts`). Leaves, water and fires go on at their own pace meanwhile, ten pictures a second (twenty in a storm), so most frames of a move still paint nothing.
- **Getting around close up:** a swipe goes a little further than the fingers do above 2× (`swipe` in `camera.ts`), and a held arrow key glides, slowly at first (`glide`).
- **From far away** (more than 2.6 million px of the level in view, `LIVE` in `main.ts`) the level is put together from finished squares, one in every frame while the view moves and up to four while it rests (`src/editor/far.ts`). Until a square is ready, plain colours show there. Nothing moves in that view.
- **The squares stay on the graphics card.** Nothing may copy the WebGL canvas to another canvas in a frame. It is slow on every computer, and worst on a Retina screen.
- **Measure on a Mac.** `npm run speed` in `desktop/` opens a window, moves and zooms by itself and says what each frame took. A computer without a graphics card can't tell how the editor feels. `npx electron review/mac.mjs open|way|land|erase|mark|size|copy|random|game` there does the same for the views, strokes, erasing, the level's size, copying and the game.
- **Checks** on a level above 100 × 100 are worked out a little in every frame (`src/slices.ts`), so the number follows a moment later.
- **The file:** a level above 128 × 128 is format 20. Its rows and plants are packed (`src/world/compact.ts`), or it would be many times longer and slow to save. Up to 128 × 128 nothing changed: a row of the file is still a row of the map.
- **Why 512:** as text it is about 900 KB when full of plants, and the browser keeps about five million letters in all, with the open level as it is. The shared project has room for far more, since levels are [packed](level-packing.md) there. The number is `MAX_SIZE` in `levelFile.ts`.

## Checks and the way

W, or the Checks button, lists what is wrong. The button always shows how many problems there are. While the list is open, the level shows where the squad can walk, and it follows along while the builder paints. "Show it on the level…" leads to the other views, which are in View.

- **Green is where the squad gets, amber is where it never does.** What has no colour is closed: water, cliffs, buildings and shut gates.
- **A dark circle is the room a trunk, a lamp or a chest takes, and a dark shape is what blocks of something from the art library.** Leaves take none. The squad squeezes past two that touch at a corner, but not between two side by side.
- **A dashed line is the easiest way from the start to the exit.** If something is in the way, the line goes straight through it, and the place is red with a sign. Point at it to read what would help.
- **It shows the fewest places that have to be cleared**, so one gap in a row of trees and not every tree.
- **A gate that stays shut also shows what keeps the squad from its switch.**
- **"Show" beside a problem goes there**, and into the building if it is inside one.

It goes by whole tiles, so it can call a gap closed that the thinnest of the squad just fits through.

View, at the bottom right, draws one thing over the level at a time: where the squad can walk, what blocks, what is drawn in front of what, heights, or how each dog runs to the squad. It stays until it is switched off, and View is yellow meanwhile. Heights, where the squad can walk and what blocks are drawn once, in squares that are kept, and moving only lays those down (`src/editor/kept.ts`). The dogs' ways are shown for every dog, however far away: one search from the start finds them all, and where they meet one line is drawn (`src/editor/dogLines.ts`). In the game a dog only sets off when it notices the squad, and stands still while they are more than 60 tiles apart unless it is already hunting.

Checks also finds bridges and stairs that lead nowhere, dogs that can't get out (an ice path that the squad can freeze counts as a way for them), places nobody reaches, and plants that stand in the way. Land that only trees and rocks keep the squad from is not a problem: that is what a trail's forest is for. A treat, a checkpoint, an exit or a dog in there still is. In a Painterly level it tells which art is turned round because its own is missing.

## The level map

The whole level in the bottom left corner, with the start, the exit and the enemies, and a frame round what is on screen. When a low window has no room for it under the tools, it moves beside them. Click or drag on it to go there. M, or Level map under View, turns it off, and it stays the way it was left. Phones don't have room for it.

## Special things

Marcus asked on 28 December for a clear way to see where enemies, effects, story pieces and the like stand. Until then each tool showed only its own. `special.ts` has the rules, the signs and the list.

- **One view, in every tool.** T, Special things under View, or the button in Select puts a sign over each of them, above the trees. A click on a sign picks what it belongs to, also when that is behind something. View is yellow while they show, and each computer remembers the choice.
- **The kinds** are enemies, the way through (start, checkpoints, exit), treats and secrets, story, no-go areas, light and air, sounds, and lamps. Each has a colour and an icon. No-go areas are drawn as the areas they are.
- **The list has them all by name.** A click goes there and picks it, a second click opens its settings. The eye beside a kind takes its signs away.
- **The level map gets dots in the same colours.** The start, the exit and the enemies are always on it. The colours are explained by the list and the signs, so the map stays small enough for its corner.
- **What is one thing has one sign:** a wide gate, or a hidden path of many tiles.
- **Signs keep their size when the view zooms.** From far away they are small squares.
- **What is special is found once for each version of the level,** from what `places.ts` already keeps apart from the plants. A frame only lays down what is in view.

Things inside a building show when you are in it, not from outside.

## Performance numbers

Marcus asked on 28 December for numbers he can switch on, to see for himself what runs smoothly. They are under View (I), as Numbers at the top while playing, and in the game's Settings. One choice for all three, kept on this computer (`src/numbers.ts`).

- **Frames a second** goes by the last second. The rest goes by the last five, so a stutter can still be read after it happened.
- **Smooth** means no frame took longer than 25 ms. "Small stutters" is up to 1 in 20 of them, "Not smooth" is more.
- **Longest frame** is the worst stop. The graph has a bar for each frame, the newest to the right.
- **Our code** is what our own work takes in a usual frame, brush strokes included. A screen with 60 frames a second leaves 16.7 ms.
- **Waits for** says what the late frames waited for: our code, if it took over half their time, or else the graphics card or the rest of the computer. The browser doesn't tell those two apart, and work done outside frames and strokes (loading, saving) counts as the second.
- **They cost next to nothing.** They ask for no frames of their own, are written four times a second, and measure nothing while they are off.

## Trails

Land has a Trail tab in the Twilight look. It keeps the squad on a trail without an invisible wall: the builder draws where they walk, and the sides close by themselves.

- **The edge changes along the way** (Marcus, 28 December: a wall of trees alone looks planted). Here the ground rises, there water runs beside the trail, and between them is forest. "Banks and water" sets how much; 0 is all forest. Both get narrower to their ends, inside the forest. Only level, empty ground changes, and land never rises where it would hide the trail.
- **The squad can wander in.** The first trees stand apart, with ferns and dark ground between them. They get closer until there is no way on. "Wander in" sets how far.
- **The player sees why before they try.** Trees, rocks and dead wood stand side by side along the open ground, and the forest gets dark behind them within a few steps. Where water or a cliff stops the squad already, nothing is added.
- **What blocks is what blocks everywhere.** Only things that are solid in the rest of the game stand in the way, so a bush never stops anyone.
- **It looks grown, not placed.** Marcus' first verdict was that a developer had put a lot of trees there: rows of stumps, logs and boulders gave it away. So trunks come first, one sort for a stretch and then another. Rocks lie together in a few places, a log or stump always stands alone (`trail.test.ts`), and ferns and bushes grow in patches at their feet, on both sides, so no line shows where the forest begins. The squad walks through those as everywhere.
- **It is no corridor.** The open sides are wider here and narrower there, with a small clearing now and then. "Open sides" and "Forest" set how much of each.
- **The trail stays in sight.** On the far side trunks may stand right behind it. On the near side only low things stand close, and a crown may hang over no more than the near rim of a trail at least two tiles wide.
- **Hidden gap** draws a way into the forest with nothing but bushes in it, now or in a forest that was made before. A wide brush makes a clearing. It cuts through a bank one step high and makes a ford in a stream. Where it leaves the trail nothing tall covers it, so there is something to notice.
- **What was placed stays**, with room round it and a narrow way in. Protected ground doesn't change. Paths that were there stay open where they meet the trail.
- **A trail can be worked on again** (Marcus, 28 December). The level keeps where each trail goes, how it should be and what it changed in the land (`world/trails.ts`); what grew for it carries its number. The Trail tab outlines the trails that were made. A click opens one, and drawing from it, or on to it, goes on with it. Taking it away brings back what was there, but for places that were built on or painted since. Whatever is moved or changed by hand is no longer the trail's, and stays. Trails from before level format 23 were not kept, so those can't be opened.
- **Trails that meet are one.** When their edges would meet, a new trail and the old one become one and grow together, so no forest, bank or water of one lies on the other. Where only their forests reach into each other they stay two, and both grow again side by side, in the order they were made. That goes on from trail to trail, so many long ones close together take longer to show (12 beside each other at 512 × 512: a second), a little in every frame.
- **Growing the forest again in Nature never opens the sides**: they don't belong to a planted area.
- **Why it is closed:** every tile that can be stepped on from open ground, corners too, gets something solid in its middle. Such tiles always hang together side by side, and two trunks side by side leave no room. `trail.test.ts` walks it with the rules of Checks.
- **Nothing waits for it.** Only the land round the trail is looked at, a little in every frame, after the hand lets go.

## No-go areas

Story has a No-go areas tab. The builder draws round a place, and the squad can't walk in. When someone tries, they stop at the edge and a line says why, so it is the squad that decides and not an invisible wall. A trail's forest does the same with nature alone; this is for where that doesn't fit.

- **Drawn like the eraser's areas** (`outlineTool.ts`): Box or Shape, corners to pull, the same snap to the start. It is in the level at once, as one step of undo. Click one to pick it, drag it to move it.
- **Exactly as drawn.** The game holds the middle of the feet against the shape itself, not against tiles, and nothing gets through it, also not someone who is thrown or lunges.
- **Stay inside is the same thing turned round** (`stay`). Marcus wanted one square round the map that the squad can't leave. Choose it before drawing or on one that is there, or press "Round the whole level". Where several meet, the squad walks from one to the next, so a way can be made of more than one. No-go areas inside it work as always. It ends half a tile before the land does, so they stop there too before they walk against the end of the level. Whoever starts outside is free until they walk in, and the panel says so.
- **Red is where the squad can't go,** in both kinds: in a no-go area, and all round an area to stay inside, which has a broken line. One to stay inside is picked by its line, because the rest of the level is drawn on inside it.
- **They stop, they don't collide** (`steer`). Marcus: it must not look like someone running into an invisible wall. A few px before the edge they slow down as if the key was let go, and stand there looking at it. Who is within 35 degrees of going past walks on along the edge instead.
- **Only the squad is stopped,** also when it is thrown or dashes. Dogs, shots and drones pass.
- **Nobody gets stuck.** Only a step into an area is stopped. Whoever is in one already walks on in it and out. The panel says so when the squad starts in one, and Play from where the view is starts beside one, not in it.
- **The line doesn't stop the game.** It stands above the portraits while someone is sent into the area and long enough to be read after. A cutscene takes it away.
- **Checks** says when one closes the way to the exit, a checkpoint or a treat. Land behind one is not a problem: it was meant to be closed.
- **They move with the land** when a level grows or is cut. Copying an area of the level doesn't bring them, and there are none inside buildings.

## Random landscapes

Land has a Random tab in the Twilight look, so a level starts with a place instead of an empty floor. A new level opens on it.

- **Four ideas at a time, as pictures.** Pick one and the level shows how it would look. "Use this one" puts it in, "Four others" makes more. Until then nothing has changed, and one Undo takes it back.
- **Six kinds of land**, each a set of values for the sliders: Hills, Water and Plants. More settings has open places, trails, and a new start and exit. That last one is on when the level has no exit yet.
- **The whole level or an area.** An area meets the land round it: heights run together at its rim, and a river that reaches it from two sides runs on through.
- **What was placed stays**, on dry and level ground: enemies, buildings, lamps, goals, locked plants. Protected ground doesn't change at all, so it works as a lock. Round gates, ice paths, hidden paths, cracked walls and boats the land stays too. Other plants make room.
- **Every place can be reached.** Stairs and bridges join the places with the cheapest links there are, a few more make ways round, and what can't be joined is levelled. Trees that would close a way go. `landscape.test.ts` runs every kind of land through Checks.
- **It is ordinary land afterwards.** The file has no trace of it: tiles, and planted areas that Nature can open. The same wishes and number always give the same land, but the number is not saved.
- **In steps:** heights wanted, then water, valleys down to it, steps at least three tiles wide, links, start and exit, open places, trails, ground, plants. High land lies up the screen where it can, but every hill has a far side.
- **Heights stay easy to see.** The far side of a hill goes down slowly, at most one step in 20 tiles, so hidden edges never lie close behind each other. Nothing grows on them or right behind them. How they show is in [Painterly Twilight](painterly-twilight.md#edges-that-face-away).
- **Nothing waits for it.** It works a little in every frame. Over 100 × 100 tiles the pictures show the land alone, and plants come once one is tried. On 512 × 512 a picture takes several seconds.

## Plants

A brush that plants a mix, for a forest in one stroke. Pick a mix, drag, then change the settings and watch the planted area follow.

- **Six ready mixes** to start from: Forest, Birches, Autumn, Bushes, Meadow, Rocky.
- **Settings:** how many plants, how much they stand in groups, tall grass among them, size, variation in size, how far they stand off the grid, colour, and how much of each kind.
- **The area planted last follows the settings** until another one is planted or Done is pressed. Shuffle grows it another way. One drag of a slider is one undo.
- **Growing again replaces only what the brush grew there.** What was built by hand stays.
- **Fill area** plants everything joined to a spot at the same height, up to paths and water. **Clear** takes plants and tall grass away.
- **Trees never close a way**, unless the builder turns that off. They also keep off paths and leave room beside them.
- **What it grows is ordinary plants.** Each can be moved, erased, or given its own size and colour with Select.
- **Plants stand off the middle of their tiles**, so a forest shows no rows. The brush does it by itself, up to 7 px and 4 for a tree. One put down by hand stands where the pointer is. Two buttons take every plant in a level off the grid, or back on it.
- **What is worked on can be seen.** Light, air and the effects of an asset show while it is in the hand. Light and air in the hand or picked are at least as strong as at dusk, whatever the hour and weather, and the Effects tool always shows the level with its light. Once let go, it is as in the game.
- **Off the grid is the usual way to place.** Plants, light, mist, sounds, lamps, cabins, treats, chests and puzzles stand exactly where the pointer is, unless **Snap to grid** is on: the button with the magnet at the bottom right, or N. Then they go to the middle of tiles, placed or dragged, and the tile lights up. Shift does the opposite of the button for as long as it is held (when dragging: press first, then hold it). The choice stays on each computer. View's Tile grid only draws the lines. Placed freely, no tile lights up under them, only when they can't go there. The arrow keys move the picked one a px at a time. They may share a tile when they stand apart, except those the game knows by their tile (treats, chests, puzzles). Stairs, bridges, gates, ice paths, hidden paths, cracked walls, markers, enemies and furniture stay on the grid.
- **What is on its way can be flipped**: R, or the Flip button at the bottom right, which is there while something with two sides is in the hand. It shows flipped at once, and the next ones go down the same way until something else is taken in the hand. R also flips what is being dragged and a copy in the hand. Furniture turns only where it fits, and what an asset's card says may not be flipped is left alone. The rule is `canFlip` and `facing` in `edit.ts`. **What has a drawing from behind turns instead**, through all four directions: the button says Turn, on the panel too, and each press goes one side on ([art-library.md](art-library.md)).
- **The check of the way still walks tile by tile.** With trunks between tiles it may call a tight way closed, but it never shows one the game doesn't have.
- **It still belongs to one tile.** A tree moves less than a bush, so there is always room to walk between two tiles side by side. Two trees corner to corner can lean together and close the gap: Checks shows that, and neither the brush nor the button does it where a way needs the gap.
- **Wild plants** are the ones that grow by themselves and follow the land. In the twilight look they stand off the grid too. How much grows by water, cliffs, paths and elsewhere can be set, and which kinds. Keep these turns them into ordinary plants.
- **Colours are painted by code** from the same five pictures, so a new colour needs no new art.

## Inside a building

Pick a cabin and press Edit the inside, or double-click it with Select. The room opens with the same tools. Back outside returns to the level.

- **A building and its inside are one thing.** The inside is kept on the cabin, so moving, copying or removing the cabin takes it along. Nothing has to be linked by hand.
- **It starts furnished**, as the painted cabin room, in pieces that can be moved.
- **You lay floor, and the walls follow.** They stand along the far edges and stay low where there is floor behind them. The near sides are open, so the squad is always seen.
- **Furniture turns its back to the wall beside it.** Turn does it by hand. Windows need a wall. A rug can lie under something.
- **The doormat is the way in and out.** There is always exactly one, and it can't be erased.
- **Wood or stone, and bright, dim or dark.** The hour and the weather outside don't reach in. Lamps and fireplaces give light.
- **Dogs, treats, checkpoints, chests, scenes and puzzles work inside.** Treats inside count with the rest, and a checkpoint inside brings the squad back there.
- **Dogs stay in the place they are in.** They stand still while the squad is somewhere else.
- **Play here starts on the doormat** when a room is open.
- **Undo leads to where the change was made**, in or out.
- **Not possible yet:** a puzzle inside that opens a gate outside, or the other way round.

In the game the rooms lie on the same grid as the level, far off to the east, with nothing in between. Walking, sight, shots and scenes therefore need no rules of their own indoors.

## Decisions

- **Paths lie on corners, everything else on tiles.** The path art is made that way, and it lets a path run on past a tile's edge.
- **Hand-set looks sit on top of the terrain.** They change only the picture. "Make automatic again" removes them all.
- **Play uses the game in a frame** with the level handed over in `sessionStorage`. The editor can't drift from the game, and stopping always gives a clean slate.
- **A finished level is in the game at once.** Every file in `public/assets/levels/` is in level select, after the route and always open. One entry in `LEVELS` (`src/levels.ts`) gives it a place on the route instead.
- **A new feature gets its own key, file and tool.** It reads and writes one optional key from its own file in `src/world/`, and has its own panel file. It joins one of the nine tools or Level settings. A tenth tool is the last way out. (Changed 2026-12-23, when fourteen tools became nine and the number keys changed once.)
- **Lamplight is a tint per corner, not a shader.** Every picture near a lamp is coloured from the sky's light towards warm light, corner by corner (`src/world/lamps.ts`). It works with any art set, needs no normal maps, and costs no extra drawing.
- **Tall grass is a kind of ground, not a thing.** It is painted with the brush, and trees, dogs and lamps can stand in it. It hides nobody.
- **Stairs climb north or west only**, as the art and `iso.ts` do.
- **Snow is painted per tile but drawn as one surface.** Its edges wander, so no tile shows. It never lies on water and never hangs over a cliff.
- **Snow doesn't slow anyone** in the older looks. In Painterly Twilight [deep snow does](painterly-twilight.md#snow). The squad and the dogs leave footprints, and a trail in deep snow, until the level restarts.
- **Jonas' deep freeze reaches half as far again over snow** (`ICE.snowBurst`), and lays fresh snow where it bursts.
- **On a level with snow, it snows when it would have rained.**

## Next

- Links between a room and the level outside, so a terminal indoors can open a gate outdoors.
- More buildings than the cabin.
- Sprites for the terminal, machine, valve and gate.
- Comic panels and walking actors in scenes.
