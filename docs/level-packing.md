# How levels are packed

A level is packed before it is sent to the [shared project](shared-project.md), and when it is saved without being open. It comes back letter for letter: nothing in it is rounded, left out or made again. The code is `server/pack.ts`.

## What it saves

Random levels from the Land tool, and the two in the game. Measured on 2026-12-25.

| Level | As text | As a ZIP file would | Packed |
|---|---|---|---|
| Deep forest, 512 × 512 | 936 KB | 354 KB | 33 KB |
| Highlands, 512 × 512 | 833 KB | 291 KB | 43 KB |
| River valley, 256 × 256 | 233 KB | 84 KB | 12 KB |
| Deep forest, 128 × 128 | 720 KB | 60 KB | 3 KB |
| River valley, 64 × 64 | 132 KB | 12 KB | 1.5 KB |
| Twilight Crossing | 53 KB | 5 KB | 1.1 KB |
| 10,000 plants with no planted area | 465 KB | 44 KB | 20 KB |

On its way to the service it is letters, as the Mac app only sends those, and takes a third more.

## How it works

1. **The level is taken apart**: the rows of the map, the plants that have nothing of their own, and the words that are left.
2. **Every part is written by guessing.** The packer guesses the next tile, plant or letter from what is round it, and writes only how wrong the guess was. It learns as it goes. A good guess costs almost nothing.
3. **For plants it throws the nature brush's dice again.** The brush decides by the tile and the area's number, so the packer has a good idea of what stands where. That is only the guess: each plant is still in the file. If the brush changes one day, old levels stay as they are and new ones take a little more room.
4. **It is tried before it is used.** Each level is unpacked again and compared. Should anything differ, its plain text is packed instead.

A sum of the whole text goes with it, so a damaged level is refused.

## Rules

- **What is packed must always open.** People's levels are in this format. Nothing in `server/pack.ts` that changes what comes out may change. A better way gets a new format number beside the old one, and `server/packed.json` has levels that a test unpacks to be sure.
- **It uses nothing from outside its file.** The dice, the pools and the packed rows are copies on purpose.
- **Only `+ - * /` and whole numbers.** `Math.exp` and the like may differ between browsers, and one bit is enough to ruin a level.
- **The page never waits.** It runs in a worker (`src/project/packer.ts`), or in small pieces where there is none. Packing the largest level takes 2 to 4 seconds there, most levels a tenth of one.

## Where it is used

- **Shared project:** the service keeps the packed bytes, older versions too. It takes a million of them for one level.
- **Saving:** the open level is written as it is, so the last change is safe at once. The others are packed a moment after they are closed. Opening the editor unpacks them, up to a second or two for each of the very largest.
- **Not in level files.** "Save as a file" and `public/assets/levels/` stay readable, so a change shows in a diff.

## Editors and levels from before

- Levels that are in the project as text stay so until somebody changes them. Everyone can open both.
- An editor from before gets the text from the service, which unpacks it.
- The editor only sends packed levels once the service says that it takes them (`packs`).
- If the Mac app goes back to an editor from before this, that one can't read the packed levels saved on the Mac. Shared ones come back from the project. The others are in `levels-backup.json` beside `levels.json` (since 2026-12-25 a list that only grows, also in the level menu under "Could not be opened"), and open again with the newer editor.
