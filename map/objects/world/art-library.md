---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-23 (new)
description: Art that is added without code, from the inbox and its checks to the levels it stands in
entity: src/library/card.ts
---

# Art library

`src/library/`: a picture and a description for each tree, rock, prop or building. How it works for people, and the rules, are in [its document](../../../docs/art-library.md).

## Why this shape

One description (`card.ts`, with lights and shapes in `extras.ts`, over and under in `mask.ts`) and one set of checks (`picture.ts`) serve the editor, the checker that ChatGPT and Codex run, and the importer. In a level an asset is a plant like any other, with the kind `lib:<id>`.

## Connected to

- **joins:** [painterly](painterly.md) (`shelve` puts an asset in `FLORA`), [level-file](level-file.md) (formats 15 and 16), [level-editor](level-editor.md) (`library.ts`, `artDialog.ts`, `artForm.ts`, `artScene.ts`, `artHistory.ts`, `choice.ts`, `snap.ts`)
- **reads:** `public/assets/library/<id>/`, and the browser's database `crazy-squad-art`, which the editor shares with the game it plays (`useMine` in `src/main.ts`)

## If you change this

- **Hits:** the kit people have outside the repo. Run `npm run kit` after changing `card.ts`, `extras.ts`, `mask.ts`, `shapes.ts` or `picture.ts`; a test fails until then. Change `public/art-kit/ART-RULES.md` by hand to match.
- **Hits:** every asset made so far, if a rule gets stricter: `npm test` checks those in the repo, but not those in someone's inbox.
- **Hits:** levels, if an asset's folder is renamed or removed. Put it away in the editor instead.
- **Hits:** art people have approved but not sent on, if the database or its stores are renamed.
- **Hits:** the Mac app's `desktop/art.mjs`, which reads and writes the same files. Apps from before it lack `desktop.art`, and the editor must work without it.
- **Hits:** what counts as sent lives under `localStorage` key `crazy-squad/art-sent`, and the key to GitHub in `github.key` in the app's folder (`desktop/github.mjs`).
- **Hits:** everyone's older copy, if a field is added: `readCard` refuses fields it does not know. The kit and the rules must follow.
- **Hits:** what is in front of what (`put` in `parts.ts`), the ground you can stand on and the lamps (`glow.ts`), the effects (`effects.ts`) and what is heard (`levelFile.ts` puts it with the placed sounds), if the shapes or lights in `extras.ts` are read otherwise.
- **Hits:** what the squad can do (`painterly/actions.ts` has the rules; `LevelScene` finds what is near, `PainterlyView.change` draws it), if `action` is read otherwise. The two share one list of trunks: call `forgetTrunks` after changing it. A checkpoint keeps `Actions.remember()`.
- **Hits:** "Try it in the game" (`artTrial.ts`), which hands unsaved art to the game through `sessionStorage` (`setTrial`, `useTrial` in `mine.ts`).
- **Hits:** what blocks (`shapes.ts`): the game takes the outline of each shape (`outlineOf`, in [`blocks.ts`](iso.md)) for feet, shots, sight and dogs. `circlesIn` only serves `put` in `parts.ts`, through `blocksIn`, to know what is in front. A shape object is never changed in place, as its outline is kept and shared by every copy in a level.
- **Hits:** the sheet of plants (`poses.ts` keeps one cell for each layer of a masked picture) and the parts it stands in (`put`), if `mask` is read otherwise. A mask is in px on the picture, not tiles on the ground: the tools take a `Plane` (`shapeTool.ts`) to serve both.
- **Hits:** walking into things, if `floor` is read otherwise: `within.ts` for the game and the editor, `artWalker.ts` for Marcus in the window. With a floor, all that no mark is about is in front (`layersIn` in `mask.ts`), without one it goes by what blocks.
- **Hits:** undo in the window (`artHistory.ts`), if there is something new to change there: it must be in the `Snap`, or it can't be undone.
- **Hits:** the Nature brush (`added` in `groves.ts`), when `grows` is read otherwise. Areas keep what they grew until they are grown again.
- **Hits:** what the tools offer (`placeables` in `tools.ts`), when `of` is read otherwise: only the first of several looks is on offer.
- **Hits:** turning in all four directions, when `back` is read otherwise: `frontOf`, `backOf` and `nextWay` in `pack.ts`, for the hand, what is picked and what the tools offer. The game only sees another asset.
- **Does not hit:** the older looks. The library is offered in Painterly Twilight only.

## See

- Tests: `src/library/*.test.ts`, `scripts/library.test.mjs`, `desktop/art.test.mjs`, `desktop/github.test.mjs`
