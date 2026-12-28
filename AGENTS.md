# The Crazy Squad

A top-down pixel-art game in Phaser 4, TypeScript and Vite, made by Marcus ('Macca') and Christian ('Wrightern'), starring a squad of four friends. This file routes, and holds the rules for all code.

## Where things live

| Folder | What it holds |
|---|---|
| `src/` | the game code; tests sit next to the file they test (`*.test.ts`) |
| `docs/` | design blueprints: what each part should do and why |
| `map/` | the system map: one note per piece of code, what it touches and what a change hits |
| `public/assets/` | what the game loads: maps (`maps/*.tmj`), sprites, trees |
| `notes/` | release notes: what each change means for the people who use the editor and the game |
| `art/` | art build scripts and PixelLab source sprites |
| `tiled/` | the Tiled project for editing maps |
| `desktop/` | the level editor as a Mac app |
| `server/` | the shared project: accounts, access and shared levels, on Cloudflare |
| `.claude/agents/` | the game-tester agent |
| `.claude/skills/` | the create-game-assets skill (Apache 2.0, from gamedev-skills/awesome-gamedev-agent-skills) |

## Route by task

| If you are | Go to |
|---|---|
| changing or adding code | [map/effects/CONTEXT.md](map/effects/CONTEXT.md): the cards to open first |
| finding your way round the code | [map/AGENTS.md](map/AGENTS.md) |
| designing how something should work | the matching blueprint in [docs/](docs/) |
| adding a level | [map/processes/add-a-level.md](map/processes/add-a-level.md) |
| changing the level editor (`/editor.html`) | [docs/level-editor-blueprint.md](docs/level-editor-blueprint.md) |
| changing shared levels, sign-in or access | [docs/shared-project.md](docs/shared-project.md) |
| changing the game plan or its cutscene maker | [docs/game-plan.md](docs/game-plan.md) |
| changing how levels are packed for saving and sharing | [docs/level-packing.md](docs/level-packing.md) |
| making or generating art | the `create-game-assets` skill, then [art/art-direction-brief.md](art/art-direction-brief.md) and [art/asset-manifest.json](art/asset-manifest.json) |
| adding art for levels (trees, rocks, props, buildings), or changing how it gets in | [docs/art-library.md](docs/art-library.md) |
| changing heights, slopes, cliffs, or adding a tileset | [docs/tilesets.md](docs/tilesets.md) |
| finishing any change to the editor or the game | [notes/AGENTS.md](notes/AGENTS.md): its release note |
| adding a sound | [src/audio/sounds/README.md](src/audio/sounds/README.md) |

## Every feature is built to be fast

Marcus' rule: every feature, in the game and the editor, gets the best performance we can reach, or close to it. A feature that works but is slower than it needs to be is not done.

1. **Before building,** compare the ways to do it and take the fastest sound one. Say in the pull request which you chose and why.
2. **Nothing in a frame or a brush stroke goes through the whole level.** Levels go up to 512 × 512 tiles with over 100,000 things. Take what is near first (`src/editor/nearby.ts`), draw once and keep it (`src/editor/kept.ts`), or spread long work over frames (`src/slices.ts`).
3. **Never copy or read back the WebGL canvas in a frame,** and don't paint the level again just because the view moved.
4. **Measure before calling it done,** before and after, on a small level and at 512 × 512. The goal is a steady 60 frames a second. In `desktop/` on a Mac: `npm run speed`, or `npx electron review/mac.mjs way|land|erase|mark|size|copy|trail|random|game`. A computer without a graphics card can time the code but can't tell how it feels: if that is all you had, say so.
5. **Report the numbers,** and anything still slow, in the pull request.

Why, and how the editor does it: "How big a level can be" in [docs/level-editor-blueprint.md](docs/level-editor-blueprint.md). Earlier measurements: [docs/painterly-twilight.md](docs/painterly-twilight.md).

## Solve it with as little new code as possible

Marcus' rule, from the ponytail way of working. It covers every change, in the game, the editor and the server.

1. **Reuse first.** Look for what the game already has ([map/AGENTS.md](map/AGENTS.md)), then what Phaser, the browser or an installed package gives. Write new code only for what is left, and never a second copy of a function.
2. **Build what was asked for,** not options or layers that something might need later. Prefer deleting code to adding it.
3. **Leave a small test for tricky logic:** rules, numbers, saving, anything that could break without being noticed. Simple code needs none.
4. **Say what you skipped** in the pull request, and when it would be worth doing.

Speed wins when the two rules disagree: take the faster way even if it is more code. Never save code on checks of what comes in, on access, or on keeping people's levels safe.

## Older levels get what is new

A new feature works in every level by itself. If that would change what somebody built, it joins the list in `src/editor/fresh.ts`, which "Bring this level up to date" in Level settings shows. Never change a level without its builder choosing it.

## Every change people notice has a release note

Add one file in `notes/` in the same pull request, in plain words for Christian, who is not technical: [notes/AGENTS.md](notes/AGENTS.md). GitHub checks for it. If nobody will notice the change, write `No release note: <why>` on a line of its own in the pull request.

## Commands

`npm run dev` (port 5173; `?map=test` skips the title) · `npm test` · `npm run build` (type check and build, what CI runs) · `npm run levels` (bring in levels from the shared folder) · `npm run library` (bring in approved art) · `npm run kit` (repack the art rules after changing the checks) · `npm run service` (the shared project on this computer) · `npm run art` (rebuild art) · `npm run sounds` (rebuild music and nature sounds, needs ffmpeg)
