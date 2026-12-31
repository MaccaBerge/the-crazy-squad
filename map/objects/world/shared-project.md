---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-23 (new)
description: Levels and approved art shared between Macs, the way to approve a level, who may do what, and the service that holds them
entity: server/project.ts
---

# Shared project

`server/` is a small service with the accounts, the levels and their older versions. `src/project/` keeps the editor's levels the same as there. How it works for people, and why, is in [its document](../../../docs/shared-project.md).

## Connected to

- **joins:** [level-editor](level-editor.md) (`main.ts` holds the levels, and beside each a `Tag`), [level-file](level-file.md) (levels travel as its text, packed)
- **joins:** the [art library](art-library.md) (`Library.mine` and `take`, through `ArtShelf` in `sync.ts`)
- **joins:** the [game plan](game-plan.md) (`plan` in `sync.ts`), which is sent whole and merged by the editor
- **uses:** the GitHub sign-in of the [art library](art-library.md) (`hub.token()` in `desktop/main.mjs`) for the admin

## If you change this

- **Hits:** `levels`, `tags` and `ids` in `src/editor/main.ts` go together. Whoever adds or removes one does it to all three.
- **Hits:** the service and every editor, if what a step in `server/folders.ts` does changes: both take the same steps and must end up with the same folders.
- **Hits:** a change to a level has to pass `LevelDoc` (`edited`), or it is never sent. `changed` alone only saves.
- **Hits:** `Link` in `src/project/link.ts` must match `desktop/preload.cjs`. Apps from before it lack `desktop.project`, and the editor must work without it.
- **Hits:** apps that are not updated yet, if the service stops answering what they ask. Add to it, and don't take away.
- **Hits:** `held` in the answer to a refused change is what tells "someone has it open" from "someone changed it" (`Refused.held` in `src/project/link.ts`). Without it the editor makes a copy.
- **Hits:** the data that is there, if a table changes: `CREATE TABLE IF NOT EXISTS` does not change one. Add the change in the constructor of `Project`.
- **Hits:** `server/*.ts` runs in Node as it is (`npm run service`, tests), so no TypeScript that needs translating, such as `constructor(private x)`.
- **Hits:** every level that is saved or shared, if what `server/pack.ts` unpacks changes. It is a format: add a new one beside it. [How levels are packed](../../../docs/level-packing.md)
- **Hits:** a level in the database is bytes, or text if it is from before 2026-12-25. Read it through `asText` or `asKept`.
- **Hits:** the key is in `project.key` in the app's folder, and the tags under `shared` in `Work/levels.json`, beside `ids` and `folders`.
- **Hits:** an approval belongs to a version (`reviews` in `server/project.ts`). Whatever writes a level goes through `next`, which takes it away.
- **Hits:** `put` in `desktop/github.mjs` is missing in apps up to build 665. The editor says so.
- **Hits:** the yellow number of every editor, if a report (`reports` in `server/project.ts`) changes without a higher `turn`. One that is removed stays as an empty row for that reason.
- **Does not hit:** the game, until a pull request from "Put in the game" is merged.

## See

- Tests: `server/pack.test.ts` (packing), `server/project.test.mjs` (the rules), `server/together.test.mjs` (two editors and the service), `src/editor/review.test.ts` (who sees what), `desktop/project.test.mjs`
