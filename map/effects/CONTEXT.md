# Before you change something

A catalog: find the change you're about to make, then open the cards listed. The cards say what it hits and what it doesn't; this page only points. If this page and a card disagree, fix the card.

## Changes inside the game

| If you are changing | Open these cards |
|---|---|
| a screen, or adding one | the screen's card in [flow](../objects/flow/_index.md), [boot](../objects/flow/boot.md) (scene list), [ui](../objects/look/ui.md) |
| the pause, down or complete menus | [pause-scene](../objects/flow/pause-scene.md), [down-scene](../objects/flow/down-scene.md), [complete-scene](../objects/flow/complete-scene.md), [restart-from-checkpoint](../processes/restart-from-checkpoint.md) |
| what is saved, or how | [save](../objects/flow/save.md), [levels](../objects/flow/levels.md), [play-a-level](../processes/play-a-level.md) |
| a setting, or adding one | [save](../objects/flow/save.md), [settings-scene](../objects/flow/settings-scene.md), [sound](../objects/look/sound.md) |
| the level list or level ids | [levels](../objects/flow/levels.md), [save](../objects/flow/save.md), [level-select-scene](../objects/flow/level-select-scene.md), [add-a-level](../processes/add-a-level.md) |
| the title, New game or Continue | [title-scene](../objects/flow/title-scene.md), [save](../objects/flow/save.md), [credits-scene](../objects/flow/credits-scene.md) (returns to it) |
| loading assets, or adding a new kind of asset | [preload-scene](../objects/flow/preload-scene.md), [sprites](../objects/look/sprites.md), [dog-kinds](../objects/dogs/dog-kinds.md) |
| anything per run in `LevelScene` | [level-scene](../objects/flow/level-scene.md), [play-a-level](../processes/play-a-level.md), [restart-from-checkpoint](../processes/restart-from-checkpoint.md) |
| a squad member's stats, attack or ability | [characters](../objects/play/characters.md), [combat](../objects/play/combat.md) or [abilities](../objects/play/abilities.md), [attack-a-dog](../processes/attack-a-dog.md) |
| a puzzle action, a puzzle or a door | [puzzles](../objects/play/puzzles.md), [characters](../objects/play/characters.md) (`verb`), [map-constants](../objects/world/map-constants.md), [pathfinding](../objects/dogs/pathfinding.md) |
| swapping | [party](../objects/play/party.md), [swap-member](../processes/swap-member.md), [hud-scene](../objects/flow/hud-scene.md) |
| health, getting hit, going down | [collision](../objects/world/collision.md), [party](../objects/play/party.md), [squad-down](../processes/squad-down.md) |
| keys, buttons or a new action | [input](../objects/play/input.md), [gamepad](../objects/play/gamepad.md), [pause-scene](../objects/flow/pause-scene.md) (controls text), [ui](../objects/look/ui.md) (menu keys) |
| walking speed, sprint, stamina | [movement](../objects/play/movement.md), [stamina](../objects/play/stamina.md), [breeds](../objects/dogs/breeds.md) (dog speeds follow walk speed), [tuning](../objects/play/tuning.md) |
| slow-mo, or its colours | [abilities](../objects/play/abilities.md), [fx](../objects/look/fx.md), [ui](../objects/look/ui.md) (shares the gold), [dog-ai](../objects/dogs/dog-ai.md) |
| a dog kind or breed | [dog-kinds](../objects/dogs/dog-kinds.md), [breeds](../objects/dogs/breeds.md), [attack-a-dog](../processes/attack-a-dog.md) |
| how dogs decide, move or see | [dog-brain](../objects/dogs/dog-brain.md), [dog-ai](../objects/dogs/dog-ai.md), [pathfinding](../objects/dogs/pathfinding.md) |
| dog body size | [dog-ai](../objects/dogs/dog-ai.md), [combat](../objects/play/combat.md) (`BODY_PAD`) |
| map layer, object or zone names | [map-constants](../objects/world/map-constants.md), [spawner](../objects/world/spawner.md), [zones](../objects/world/zones.md), [add-a-level](../processes/add-a-level.md) |
| walls, tile collision, tilesets, tile size | [map-loading](../objects/world/map-loading.md), [grid](../objects/world/grid.md), [collision](../objects/world/collision.md), [pathfinding](../objects/dogs/pathfinding.md) |
| the isometric level format, or how a tile looks | [level-file](../objects/world/level-file.md), [iso](../objects/world/iso.md), [level-editor](../objects/world/level-editor.md) |
| the time of day, mood, lamps, mist, rain or wind of a level | [level-file](../objects/world/level-file.md), [iso](../objects/world/iso.md), [level-editor](../objects/world/level-editor.md) |
| the level editor, copying areas, or a new thing to place in it | [level-editor](../objects/world/level-editor.md), [level-file](../objects/world/level-file.md) |
| patrols, a dog's sight, or groups in an isometric level | [enemies](../objects/world/enemies.md), [dog-ai](../objects/dogs/dog-ai.md), [story](../objects/world/story.md), [level-file](../objects/world/level-file.md) |
| hidden paths, cracked walls, treat chests, or the reward for every treat | [secrets](../objects/world/secrets.md), [story](../objects/world/story.md), [level-file](../objects/world/level-file.md), [iso](../objects/world/iso.md) |
| plants in an isometric level: sizes, colours, the planting brush, wild plants | [plants](../objects/world/plants.md), [level-file](../objects/world/level-file.md), [iso](../objects/world/iso.md) |
| the inside of a building, furniture, or doors | [rooms](../objects/world/rooms.md), [level-file](../objects/world/level-file.md), [iso](../objects/world/iso.md), [level-editor](../objects/world/level-editor.md) |
| the twilight look: its ground, plants or colours | [iso](../objects/world/iso.md), [plants](../objects/world/plants.md), [level-file](../objects/world/level-file.md) |
| the Painterly Twilight look: its art, light, air, planted areas or speed | [painterly](../objects/world/painterly.md), [level-file](../objects/world/level-file.md), [level-editor](../objects/world/level-editor.md) |
| the art library: its checks, its inbox, or art that is in it | [art-library](../objects/world/art-library.md), [painterly](../objects/world/painterly.md), [level-editor](../objects/world/level-editor.md) |
| snow, or art that snow lies on | [snow](../objects/world/snow.md), [level-file](../objects/world/level-file.md) |
| scenes, puzzles or gates in an isometric level | [story](../objects/world/story.md), [cutscenes](../objects/look/cutscenes.md), [puzzles](../objects/play/puzzles.md), [level-file](../objects/world/level-file.md) |
| checkpoints | [zones](../objects/world/zones.md), [restart-from-checkpoint](../processes/restart-from-checkpoint.md) |
| cutscenes or triggers | [cutscenes](../objects/look/cutscenes.md), [zones](../objects/world/zones.md), [play-a-cutscene](../processes/play-a-cutscene.md), [camera](../objects/world/camera.md) |
| the camera | [camera](../objects/world/camera.md), [play-a-cutscene](../processes/play-a-cutscene.md) |
| the HUD | [hud-scene](../objects/flow/hud-scene.md), [cutscenes](../objects/look/cutscenes.md) (the bars move it) |
| grass, trees, wind, weather | [nature](../objects/look/nature.md), [pathfinding](../objects/dogs/pathfinding.md) (trunks block) |
| sprites or animation names | [sprites](../objects/look/sprites.md), [combat](../objects/play/combat.md) (swing `anim`) |
| sounds, music, or what a level sounds like | [sound](../objects/look/sound.md), [level-file](../objects/world/level-file.md), [level-editor](../objects/world/level-editor.md) |
| shared levels, how levels are packed, accounts or access | [shared-project](../objects/world/shared-project.md), [level-editor](../objects/world/level-editor.md) |
| the game plan, or making cutscenes in it | [game-plan](../objects/world/game-plan.md), [shared-project](../objects/world/shared-project.md) |
| menus or the font | [ui](../objects/look/ui.md) (every screen uses it) |
| a feel number | [tuning](../objects/play/tuning.md) |

## Things outside the code that point in

Nothing in the code names these, so a change can break them without a failing test. Found by searching the repo on 2026-12-05; anything outside the repo (other tools, scripts, bookmarks) is not listed unless someone adds it here.

| Points at | From | Breaks if |
|---|---|---|
| `docs/*-blueprint.md`, `docs/art-style.md`, `tuning` in `src/scenes/LevelScene.ts` | `.claude/agents/game-tester.md` | those files move or are renamed |
| `docs/characters-abilities-blueprint.md` | comments in `src/characters/*.ts` | it moves (only a comment goes stale) |
| `public/assets/` | `tiled/crazy-squad.tiled-project` | the asset folders move: Tiled loses the tilesets |
| `public/assets/sprites`, `dogs`, `tilesets`, `trees` | `npm run art` (`art/*.mjs`) | those folders move, or a loader expects another name |
| `npm test`, `npm run build` | `.github/workflows/ci.yml` | the script names change |
| the dev server on port 5173 | `.claude/launch.json` | the port changes |
| `editor.html`, `#loading`, `#from`, `#game`, and `dist/` | the Mac app and its build check (`desktop/main.mjs`) | a name or the build folder changes |
| `?map=` and the `#help` element | the dev workflow, `index.html` | the URL parameter or element id changes |
| `localStorage` keys `crazy-squad/*` | players' browsers | the keys are renamed: every save is lost |
