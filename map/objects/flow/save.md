---
type: object
cluster: flow
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Progress and settings in localStorage
entity: src/save/storage.ts
---

# Save

`src/save/storage.ts`: progress (`SaveV1`) and settings (`SettingsV1`) in the browser's `localStorage`, versioned, with a backup of the last good save.

## Why this shape

Every read and write is guarded, so blocked or broken storage only means the game doesn't remember; it never crashes. Saves are validated on load: unknown levels are dropped, and the level after each completed one is unlocked, so saves from before a level was added still open it. Settings are validated one value at a time, so one bad value doesn't reset the others.

## Shape

- `SaveV1`: `completed[id] = { bestTime, collectibles }`, `unlocked`, `story`, `playTime`: `src/save/storage.ts#SaveV1`
- `SettingsV1`: `shake`, `music`, `sfx` (0–10): `src/save/storage.ts#SettingsV1`
- keys `crazy-squad/save`, `crazy-squad/save.bak`, `crazy-squad/settings`: `src/save/storage.ts#SAVE`
- `migrate` (only v1 so far) and `validate`: `src/save/storage.ts#migrate`
- `loadSave` falls back to the backup: `src/save/storage.ts#loadSave`
- `completeLevel` keeps the best time and unlocks `next`: `src/save/storage.ts#completeLevel`
- `writeSave` backs up the old save only if it was valid: `src/save/storage.ts#writeSave`
- `settings` loads once at start: `src/save/storage.ts#settings`
- tests: `src/save/storage.test.ts`

## Connected to

- **joins:** [levels](levels.md), [title-scene](title-scene.md), [level-select-scene](level-select-scene.md), [level-scene](level-scene.md), [settings-scene](settings-scene.md), [sound](../look/sound.md) (volumes)

## If you change this

- **Hits:** a new field in `SaveV1` needs a default in `newSave` and handling in `validate`, or it disappears on the next load. A shape change needs `version: 2` and a step in `migrate`, or every player's saved progress is lost. A new setting needs `loadSettings` too.
- **Does not hit:** the key names in storage, unless you rename them: renaming them loses every saved game.

## Surfaces

| Surface | Role |
|---|---|
| players' browsers | hold the data; it outlives every code change |

## See

- Source: [src/save/storage.ts](../../../src/save/storage.ts)
- Design: [docs/game-flow-blueprint.md](../../../docs/game-flow-blueprint.md)
