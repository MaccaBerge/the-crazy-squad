---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-23 (nine tools, picking by pixel, shortcuts)
description: The editor for isometric levels, editor.html, and the rules its tools follow
entity: src/editor/main.ts
---

# Level editor

`editor.html`: a separate page that builds isometric levels and plays them in the real game. The design and the file format are in the [level editor blueprint](../../../docs/level-editor-blueprint.md).

## Why this shape

The rules (`edit.ts`), undo (`document.ts`), storage (`store.ts`), view (`camera.ts`) and drawing (`picture.ts`) know nothing of each other's insides, and `main.ts` wires them to the window. Each newer tool has its own panel file (`lightPanel.ts`, `snowPanel.ts`, `storyPanel.ts`, `weatherPanel.ts`, `soundPanel.ts`, `areaPanel.ts`, `plantPanel.ts`, `naturePanel.ts`, `airPanel.ts`), and `settingsPanel.ts` puts what is for the whole level in one. `Options.mode` is what the pointer does; `toolOf` in `tools.ts` says which of the nine tools it belongs to. `checkView.ts` is the Checks panel, and the views that View draws over the level, except heights (`heights.ts`, kept in squares). `chrome.ts` makes the bars fit small windows and has the "…" menus, and `settingsDialog.ts` is the Settings window. The [art library](art-library.md) has a window of its own. Drawing boxes and shapes is `outlineTool.ts`, which `eraseTool.ts` and `limitTool.ts` (no-go areas) build on: a change there hits both. What the eraser takes is `eraser.ts`; `eraseTool.ts` marks areas for it (`areas.ts`, `patches.ts`). A new size for the level is a plan in `sizePlan.ts` until `sizeTool.ts` puts it in as one step. The Random tab makes land by itself: `landscape.ts` with `terrain.ts` and `links.ts` works on a copy of the level, and `landTool.ts` puts it in as one step. Several things chosen in Select are `Options.group`, and `group.ts` moves and copies them. A copied area (`area.ts`) is a small level, so it copies whatever a level holds. The Mac app (`desktop/`) only adds another `LevelStore`, `src/editor/desktop.ts`.

Nothing that runs in a frame or a stroke may go through the whole level, which can be 512 × 512 tiles. `places.ts` finds the things in a view and tells which parts changed (a stroke tells it where with `doc.touch(part)`), `steps.ts` keeps what a step of undo changed, `far.ts` puts a big level seen from far away together from finished squares on the graphics card, and `small.ts` makes the overview map.

`LevelDoc.level` is what the tools work on: the level, or the inside of a cabin ([rooms](rooms.md)). `LevelDoc.whole` is always the whole level, for saving, playing and the menu.

## Connected to

- **joins:** [level-file](level-file.md) (reads and writes it, and shares `tileLook.ts`), [nature](../look/nature.md) (`valleyNature.ts` plant sizes, tufts and undergrowth), [story](story.md)
- **starts:** the game, in a frame, at `?map=iso&level=draft`, with `&scene=<place>` to watch one scene. While it runs, `tellGame` in `main.ts` posts changed light, weather and sound, which `LevelScene.listenToEditor` applies
- **joins:** the [game plan](game-plan.md) (`plan` in `main.ts`, through `src/plan/door.ts`)

## If you change this

- **Hits:** levels being worked on live in the browser under `localStorage` key `crazy-squad/editor`. Renaming it loses them.
- **Hits:** what can't be read goes to `crazy-squad/editor/backup`, a list that only grows, shown in the level menu under "Could not be opened". The Mac app takes these two keys and no others (`desktop/files.mjs`), so a third needs a new app.
- **Hits:** areas people saved are under the same key as `stamps`, read with `readLevel`. A format change must keep reading them too.
- **Hits:** a new field on a thing that names another thing or a tile needs a line in `relink` (`src/world/story.ts`), or a copied area points at the original, and a level that is made bigger or smaller points at the wrong tile.
- **Hits:** something new that is kept per tile outside `IsoTile` (such as `soil`, `groves` and `trails`) needs a line in `enlarge` and in `cut` (`enlarge.ts`), and in `apart` (`sizePlan.ts`) if it is changed in place.
- **Hits:** everyone with the Mac app. A merge to main reaches them as an update (`.github/workflows/editor-update.yml`), so saved levels must still open. A change to `desktop/main.mjs`, `menu.mjs`, `files.mjs`, `art.mjs` or `preload.cjs` needs a new app instead: raise `APP` in `desktop/updates.mjs` when the page depends on it.
- **Hits:** what is solid in the game (`trunks` in `isoView.ts`) must match `standsInTheWay` in `src/world/way.ts`, or the way the editor shows is wrong. A new reason to be stuck needs words in `src/editor/wayView.ts`.
- **Hits:** `started()` at the end of `main.ts` tells the app the editor is up. Without it the app takes the update for broken and goes back.
- **Hits:** what people read about it. A change they will notice needs a release note ([notes/AGENTS.md](../../../notes/AGENTS.md)), shown by `src/editor/news.ts` from `build.json` and `notes.json`, which `desktop/pack.mjs` writes.
- **Hits:** `Desktop` in `src/editor/desktop.ts` must match `desktop/preload.cjs`. `desktop/check.mjs` tries the built app out (`npm run check` in `desktop/`): it shares, paints, saves, reopens, plays, updates and goes back from a broken update, in a folder of its own. `SQUAD_PICTURES=<folder>` keeps pictures of the game too.
- **Hits:** the plan, the folders and choosing several, if what stands in the level menu changes: `foldersNow` in `main.ts` is the episodes of the [game plan](game-plan.md) and then the folders, and only the folders are `FolderShelf`'s.
- **Hits:** the buttons `desktop/check.mjs` clicks, by their `data-` names.
- **Hits:** a list that people can put in order uses `sortable` (`sort.ts`), and keeps its buttons for moving up and down: a finger or the keys can't always drag. Choosing several there goes by `listChoice.ts`, and `along` in `sortable` says which go together.
- **Hits:** chosen shortcuts live under `localStorage` key `crazy-squad/editor-keys`, by the names in `LIST` (`shortcuts.ts`), also in the Mac app. Renaming a shortcut there forgets the keys chosen for it.
- **Hits:** the Mac app's menus (`appMenu.ts`) use the same names, and `fromMenu` in `main.ts` does what is chosen there.
- **Hits:** a feature that older levels don't get by themselves needs a place in `FRESH` (`fresh.ts`), which "Bring this level up to date" lists.
- **Hits:** the signs and the list of special things (`special.ts`), if a kind of thing is added that isn't a plant or a piece of a building: `sortOf` puts it in one by its category in `tools.ts`.
- **Hits:** a new thing to place needs a home in `homeOf` (`tools.ts`), search words in `WORDS` (`find.ts`), its kind in `chipsOf` (`palette.ts`), and a line in `hasOffset` (`src/world/offGrid.ts`) if it can stand off the grid.
- **Hits:** speed on big levels, if something new loops over all of `things` or `tiles` in `render` or a stroke. Use `scene().places`, `src/editor/nearby.ts` or `tilesIn` (`src/world/near.ts`), and `src/editor/kept.ts` for what is drawn over the level. Try it with `npm run speed` in `desktop/`, on a Mac. Measured in [painterly-twilight.md](../../../docs/painterly-twilight.md).
- **Does not hit:** the game. It never loads anything from `src/editor/`.

## Surfaces

| Surface | Role |
|---|---|
| `/editor.html` | the editor |
| Mac app | the same page in a window, built by `.github/workflows/mac-app.yml` |
| `PUT /__levels/<name>.json` | dev server only (`vite.config.ts`): "Save into the game" in Settings, This Mac, writes the file |

## See

- Source: [src/editor/main.ts](../../../src/editor/main.ts), [src/editor/edit.ts](../../../src/editor/edit.ts), [src/editor/store.ts](../../../src/editor/store.ts)
