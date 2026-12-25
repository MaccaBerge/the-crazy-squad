# The Crazy Squad

A top-down pixel-art game in Phaser 4, TypeScript and Vite, made by Marcus ('Macca') and Christian ('Wrightern'), starring a squad of four friends. This file only routes.

## Where things live

| Folder | What it holds |
|---|---|
| `src/` | the game code; tests sit next to the file they test (`*.test.ts`) |
| `docs/` | design blueprints: what each part should do and why |
| `map/` | the system map: one note per piece of code, what it touches and what a change hits |
| `public/assets/` | what the game loads: maps (`maps/*.tmj`), sprites, trees |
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
| changing how levels are packed for saving and sharing | [docs/level-packing.md](docs/level-packing.md) |
| making or generating art | the `create-game-assets` skill, then [art/art-direction-brief.md](art/art-direction-brief.md) and [art/asset-manifest.json](art/asset-manifest.json) |
| adding art for levels (trees, rocks, props, buildings), or changing how it gets in | [docs/art-library.md](docs/art-library.md) |
| adding a sound | [src/audio/sounds/README.md](src/audio/sounds/README.md) |

## Commands

`npm run dev` (port 5173; `?map=test` skips the title) · `npm test` · `npm run build` (type check and build, what CI runs) · `npm run levels` (bring in levels from the shared folder) · `npm run library` (bring in approved art) · `npm run kit` (repack the art rules after changing the checks) · `npm run service` (the shared project on this computer) · `npm run art` (rebuild art) · `npm run sounds` (rebuild music and nature sounds, needs ffmpeg)
