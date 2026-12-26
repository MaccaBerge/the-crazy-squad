---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-26 (new)
description: The plan of every episode, level and cutscene, made in the level editor and kept in the shared project
entity: src/plan/window.ts
---

# Game plan

`src/plan/`, with what a plan is in `server/plan.ts`. How it works for people, and why, is in [its document](../../../docs/game-plan.md).

## Connected to

- **joins:** [level-editor](level-editor.md) (`door.ts` is all `main.ts` knows of it. The level menu shows the episodes, Level settings has the tab Plan)
- **joins:** [shared-project](shared-project.md) (`plan` and `planfiles` in `server/project.ts`, `Shelf.plan` in `src/project/sync.ts`)
- **reads:** the title's art in `public/assets/title/`, the names in `MUSIC` (`soundPanel.ts`) and the files in [sound](../look/sound.md)

## If you change this

- **Hits:** every plan there is, if `readPlan` changes: what it doesn't know, it drops, and the next save is without it. A new field needs a line there. If older editors would lose it, raise `PLAN_FORMAT`: they leave a newer plan alone.
- **Hits:** both people's work, if `merged` changes. It must give the same whichever side it is asked from, or two editors send plans back and forth for ever (`both` in `server/plan.test.ts` tries that).
- **Hits:** undo and "Add from a plan file…" too: both use `merged`.
- **Hits:** a card names its level by the id it has in the folders (`idOf` in `main.ts`). A level that isn't on this Mac shows as not made.
- **Hits:** the plan is under `localStorage` key `crazy-squad/plan`, and what can't be read under `crazy-squad/plan-unread`. Files are in the browser's database `crazy-squad-plan`.
- **Hits:** `plan.css` is one `@scope`, so its short names stay inside. A rule for the window itself has to say `:scope`.
- **Hits:** what a page looks like in `film.ts` is what the game must show when it plays cutscenes.
- **Does not hit:** the game. It loads nothing of this.

## See

- Tests: `server/plan.test.ts` (reading, two people, undo), `src/plan/ask.test.ts` (moving levels), `server/together.test.mjs` (two editors and the service), `server/project.test.mjs` (files)
