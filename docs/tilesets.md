# Tilesets and slopes

How land gets its height, and how new cliffs, grounds and stairs get in. For the Painterly Twilight look only. ChatGPT and Codex draw the pictures, never the code. The rules they were given are the sizes below.

## What it is for

Marcus wants a system that is flexible and scalable, works with every tileset they could make, and gives plenty of combinations (28 December 2026). So nothing is drawn for a pair of things. A tileset is one small thing by itself, and the code joins them:

- **Any wall goes under any ground.** Ten walls and ten grounds are a hundred kinds of cliff.
- **Any ground meets any other.** The shader makes the ragged edge between them.
- **Any ground can slope,** and the wall beside a slope is cut along it.
- **Stairs, slopes and gentle slopes climb a cliff of any height,** and stay when the ground under them is changed.

## How high

Land goes up to 14 steps (`MAX_HEIGHT` in `src/world/iso.ts`). The older looks stay at 7. A level with land over 7 is format 27, where `heights` goes on with `8`, `9` and `a` to `e`.

## Soft land, only in levels that have it

The first mountain tool (31 December 2026) bent the ground between corners of different heights. Marcus saw it the same evening: "it looks unnatural and stretched", and the system has to be built round the 2D isometric style, out of pieces drawn by ChatGPT. So nothing makes soft land any more. Levels that got it stay as they are: `soft` on a tile, `src/world/soft.ts`, format 29. Pull, Level out or a new mountain over it makes it level again. Don't use it for anything new.

## A mountain in one stroke

Land, Height, Mountain (`src/editor/mountain.ts`). Draw along the top, or click for a single peak. It rises while the hand draws.

- **Only drawn pieces.** It is made of level ledges with Granite cliff between them. No cliff that is seen is over four steps, because that is the tallest that is drawn. Nothing is bent or stretched but the soft curve of `natural` (below).
- **Its form:** each ledge has an edge of its own, at least two tiles wide and with two tiles of ground in front, as that is what the pieces need. Two low cliffs sometimes join and are one.
- **The settings still change it,** until something else is done: Height, Width, Tall cliffs (from many low ledges to a few tall ones), trees and stones, and Another shape. They open the last step once more (`again` in `document.ts`), so all of it is one step to undo.
- **Big rocks lean on its cliffs** (`src/editor/crags.ts`), when the art library has any. An asset says where it belongs with `mountain` in its description: `face`, `corner`, `peak`, `foot` or `rim` ([ART-RULES.md](../public/art-kit/ART-RULES.md)). They are the kind of thing that breaks the straight lines in Marcus' concept picture. Things and not land, because then each has an outline of its own, covers several tiles, blocks as it was drawn, and can be moved, turned or erased by hand. They cost what a tree costs, nothing about them is new in the level file, and new ones come in through the art library.
- **What was placed stays.** The mountain begins a tile away from water, bridges, stairs, protected ground and anything that covers more than a tile.
- **It is land like any other** when it is made: paint it, pull it, set stairs on it, let a path climb it.
- **Only the land round the newest piece of the line** is worked out in a stroke, so the size of the level doesn't matter.

## The four kinds

Each is `public/assets/iso/tilesets/<id>/<id>.png` with `<id>.json` beside it. Put them there, and they are in the editor and the game. Nothing else has to be listed. `readTileset` in `src/world/painterly/tilesets.ts` says what is wrong with a description, and `art/painterlyTilesets.test.mjs` checks the pictures: the size, Squad 64 only, and no half clear px.

| Kind | Picture | In the description |
|---|---|---|
| `wall` | 128 × 80, flat from the front, repeats sideways. Rows of 16 px: top edge, two that repeat, foot, and one for a cliff of a single step | `"top": 1, "middle": 2, "foot": 1, "single": true` |
| `cliff` | Pieces with a broken edge, 48 px wide each, side by side, and 16 px high for each step plus 32. See below | `"wall"`: the wall that stands where no piece fits. `"rows"`: for each height, its pieces from the left |
| `ground` | 128 × 64, seen as it lies in the game, repeats both ways. Then 8 px that hang over the edge of a cliff | `"like"`: which of the first six grounds it is most like, for what grows there, footsteps and puddles. `"lip": 8`, or 0 for none |
| `stairs` | 32 × 32, one step up, climbing to the upper left. More of them side by side are variations | nothing more |

Other sizes work too, within the limits in `readTileset`. These are the ones asked for.

```json
{ "id": "mossy-rock", "name": "Mossy rock", "kind": "wall", "size": [128, 80], "top": 1, "middle": 2, "foot": 1, "single": true }
```

In the game since 28 December 2026, all drawn by ChatGPT: the walls `mossy-rock`, `tidefall-granite`, `tidefall-granite-block`, `tidefall-granite-column` and `tidefall-granite-slab`, the grounds `moss`, `tidefall-meadow` and `tidefall-sand`, the stairs `old-stone-steps` and, from 29 December, the broken cliff `granite-cliff` for one to four steps. A level that uses one needs it, so don't take one out.

## Cliffs with a broken edge

From ChatGPT's concept C (28 December 2026). A piece takes the place of the whole side of a cliff, so its rim is not straight. The land under it is the same as ever: where one can walk, sight and shadows know nothing of it.

```json
{ "id": "granite-cliff", "name": "Granite cliff", "kind": "cliff", "wall": "tidefall-granite", "size": [96, 96], "rows": [{ "steps": 4, "pieces": ["wide", "outside"] }] }
```

- **Four shapes:** `wide` is two tiles, `narrow` one, `outside` a corner that stands out and `inside` one that goes in. More of a shape are versions of it.
- **Where they go** (`src/world/painterly/cliffs.ts`): corners first, then pairs that lie still in the level, then what is left. The same version never stands twice in a row. It goes only by the land close by, so nothing is saved and nothing moves far from a change.
- **Only cliffs of exactly that height** get them. The plain wall stands at other heights, by water, bridges, stairs and slopes, and where the rock changes.
- **Drawn as they stand on the south side.** The code turns `wide` and `narrow` for the east side, and makes the right side darker, also of corners.
- **The outline** is in `art/painterlyTilesets.test.mjs`: all of the side filled, at most 3 px above the rim and 7 below the foot, and nothing sticking out in the 2 px at each end.
- **It is a choice of its own** beside the plain walls, so a level that is there already never changes.

### How it bends

Three shapes, from ChatGPT's second handoff (29 December 2026). All use the same drawings. `structured` follows the tiles, `natural` smooths the corners and wanders a little, `wild` does so about twice as much. The handoff says Marcus chose natural, so that is what is painted unless another is chosen.

- **Kept in the name of the rock:** a tile has `granite-cliff--natural`. So copy, undo, resize and the level file know it with no code of their own, and one level can mix all three. No ending, or one that is not known, is structured. A tileset can't have `--` in its id.
- **What bends** (`bendAt` in `cliffs.ts`): the rim and the foot of a side move up or down together on the screen, at its left end, middle and right end. It goes by at most four sides each way and by the place in the level, so a change further away moves nothing.
- **At most 7 px up and 13 px down.** `slabs.ts` draws the strips of land that then come into view. Only the picture bends: walking, sight, heights and clicks go by the tiles.
- **Straight again, softly,** by water, stairs, slopes, structured cliffs, where the height or the rock changes, and where there are not two level tiles in front and one behind. Cliffs with no drawing of their height, so over four steps, are plain wall.
- **Chosen for speed** over new pictures for each bend or a warp in the shader: sides are 8 px parts moved with `bend`, the same corners as slopes, worked out once for a part of the level when it changes.

## In the editor

| What | Where |
|---|---|
| Ground | Land, Ground, after the first ones |
| Cliffs | Land, Height, Cliffs: painted onto the land. They show where it is higher than what is in front. Only there when there is a wall to choose. A broken cliff also has How it bends |
| Stairs | Build, Stairs, Kind of stairs. Only there when there is more than one |
| Slope, Gentle slope | Build. Click at the foot of a cliff. Flip while holding it to climb the other way |

A steep slope takes one tile for each step up, like stairs. A gentle one takes two, and can also climb towards the viewer. The land under a long climb is raised for it, and is flat again when it is erased. One click of the eraser takes all of it.

## A path that climbs

Land, Height, Climb (`src/editor/climb.ts`), after Marcus' concept picture: a trail that winds up a hillside. The builder drags from low land to high land, or down. When the hand lets go, the land rises evenly along the way, as one step to undo.

- **The line is laid on a grid** as wide as the path and one gentle slope. So a bend is always level, every stretch between two bends has room for a step, two stretches never touch, and the squad can always walk all of it. The trail that is painted on it cuts the corners, so it winds.
- **Gentle slopes first.** Where the way is too short, stretches that climb up the screen get steep ones. If that is still not enough, a note by the pointer says how many steps there is room for, and nothing changes.
- **The hillside** falls away beside it, so many tiles for each step down, with edges that run in and out. 0 makes a cliff. Land in front of the path is taken down where it would hide it. Higher land behind it stays, as a rock face.
- **What was placed stays,** on level ground. Water, bridges, protected ground and buildings stop the path. Trees in its way go.
- **It is land like any other** when it is made: pull it, paint it, plant on it. It is not kept as a path that can be opened again.

## How it is built

| File | Job |
|---|---|
| `src/world/soft.ts` | how high the corners of soft land lie, for levels that have it |
| `src/editor/mountain.ts`, `crags.ts` | mountains, and the big rocks on them |
| `src/world/iso.ts` | what a slope is, how high it is at a spot, and where one can walk |
| `src/world/painterly/tilesets.ts` | the descriptions, where each lies in the sheet, and which piece goes where |
| `src/world/painterly/tilesetArt.ts` | paints them all into one sheet when the editor or game starts |
| `src/world/painterly/cliffs.ts` | which piece of a broken cliff stands where |
| `src/world/painterly/slabs.ts` | the land as pieces: bent grounds, cut walls, lips |
| `src/world/painterly/stage.ts`, `glsl.ts` | draws them. The shader frays the edge of a ground by the corners it lies on |
| `src/editor/edit.ts` | `climbAt`, `flightOf`, `paintWall` |

Chosen for speed:

- **One sheet for all,** below the pictures that were in `twilight-pass`, so a level with many tilesets is drawn in as many steps as one with none.
- **Edges between grounds are made in the shader.** Drawing every edge of every ground beforehand was tried. It needs 16 pictures a ground, and the sheet grew past what graphics cards take at a few dozen.
- **Slopes are the same four corners as before, moved.** They cost nothing extra.

## In the level file

Format 29 has soft land: `o` in `ground`.

Format 26, only when a level uses any of this, so other levels are the same file as before. `sets` names the tilesets once. `walls`, `steps` and `soil` have a letter for each, by the place of its name: `A` is the first. In `ground`, `n` and `w` are steep slopes that climb that way. `A` `B` `C` `D` are the lower half of a gentle slope that climbs north, east, south and west, and `a` `b` `c` `d` the upper half.

A tileset that is missing stays in the file, and its place looks like the first of its kind.

## Not there

- **Pieces of a cliff by hand.** One can't choose or lock the version that stands in a place.
- **Higher than 14 steps.** The shader keeps the height of a spot in one byte, 16 for each step. More would need another kind of texture for it.
- **The older looks.** They have no slopes and no tilesets. A level with slopes that is turned back to one of them shows stairs there.
- **Corners of slopes from Build.** They have cliffs at their corners.
- **A mountain that can be opened again** once something else was done, or stays as an object.
- **Drawn slopes on a mountain.** ChatGPT tried some on 30 December 2026 (`phase-8o` in the art folder). Until then stairs or Climb lead up.
- **An inbox like the art library's.** A tileset is put in the folder by hand, until there are enough of them to be worth it.
