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

## The three kinds

Each is `public/assets/iso/tilesets/<id>/<id>.png` with `<id>.json` beside it. Put them there, and they are in the editor and the game. Nothing else has to be listed. `readTileset` in `src/world/painterly/tilesets.ts` says what is wrong with a description, and `art/painterlyTilesets.test.mjs` checks the pictures: the size, Squad 64 only, and no half clear px.

| Kind | Picture | In the description |
|---|---|---|
| `wall` | 128 × 80, flat from the front, repeats sideways. Rows of 16 px: top edge, two that repeat, foot, and one for a cliff of a single step | `"top": 1, "middle": 2, "foot": 1, "single": true` |
| `ground` | 128 × 64, seen as it lies in the game, repeats both ways. Then 8 px that hang over the edge of a cliff | `"like"`: which of the first six grounds it is most like, for what grows there, footsteps and puddles. `"lip": 8`, or 0 for none |
| `stairs` | 32 × 32, one step up, climbing to the upper left. More of them side by side are variations | nothing more |

Other sizes work too, within the limits in `readTileset`. These are the ones asked for.

```json
{ "id": "mossy-rock", "name": "Mossy rock", "kind": "wall", "size": [128, 80], "top": 1, "middle": 2, "foot": 1, "single": true }
```

## In the editor

| What | Where |
|---|---|
| Ground | Land, Ground, after the first ones |
| Cliffs | Land, Height, Cliffs: painted onto the land. They show where it is higher than what is in front. Only there when there is a wall to choose |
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
| `src/world/iso.ts` | what a slope is, how high it is at a spot, and where one can walk |
| `src/world/painterly/tilesets.ts` | the descriptions, where each lies in the sheet, and which piece goes where |
| `src/world/painterly/tilesetArt.ts` | paints them all into one sheet when the editor or game starts |
| `src/world/painterly/slabs.ts` | the land as pieces: bent grounds, cut walls, lips |
| `src/world/painterly/stage.ts`, `glsl.ts` | draws them. The shader frays the edge of a ground by the corners it lies on |
| `src/editor/edit.ts` | `climbAt`, `flightOf`, `paintWall` |

Chosen for speed:

- **One sheet for all,** below the pictures that were in `twilight-pass`, so a level with many tilesets is drawn in as many steps as one with none.
- **Edges between grounds are made in the shader.** Drawing every edge of every ground beforehand was tried. It needs 16 pictures a ground, and the sheet grew past what graphics cards take at a few dozen.
- **Slopes are the same four corners as before, moved.** They cost nothing extra.

## In the level file

Format 26, only when a level uses any of this, so other levels are the same file as before. `sets` names the tilesets once. `walls`, `steps` and `soil` have a letter for each, by the place of its name: `A` is the first. In `ground`, `n` and `w` are steep slopes that climb that way. `A` `B` `C` `D` are the lower half of a gentle slope that climbs north, east, south and west, and `a` `b` `c` `d` the upper half.

A tileset that is missing stays in the file, and its place looks like the first of its kind.

## Not there

- **Higher than 14 steps.** The shader keeps the height of a spot in one byte, 16 for each step. More would need another kind of texture for it.
- **The older looks.** They have no slopes and no tilesets. A level with slopes that is turned back to one of them shows stairs there.
- **Corners of slopes.** A hill has cliffs at its corners.
- **An inbox like the art library's.** A tileset is put in the folder by hand, until there are enough of them to be worth it.
