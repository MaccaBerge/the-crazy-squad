# System map

Notes on the game's code, so an agent can answer "what is X" and "what moves if I change it" without reading all of `src/`. The code is the truth; cards point at it.

## Where things live

| Folder | What it holds |
|---|---|
| [objects/flow/](objects/flow/_index.md) | screens (Phaser scenes), the level list, the save file |
| [objects/play/](objects/play/_index.md) | the squad: characters, party, input, movement, abilities, combat |
| [objects/dogs/](objects/dogs/_index.md) | the enemies: dog kinds, breeds, AI, pathfinding |
| [objects/world/](objects/world/_index.md) | maps, zones, collision, camera |
| [objects/look/](objects/look/_index.md) | nature, effects, sprites, sound, menus and font, cutscenes |
| [processes/](processes/_index.md) | how things move: playing a level, restarting, squad down, swapping, attacking, cutscenes, adding a level |
| [effects/](effects/CONTEXT.md) | before a change: which cards to open, and what outside the code points in |
| `_meta/`, `_templates/`, `_tools/` | the card schema, blank cards, the index and link scripts |

How to walk it, and what the status words mean: [CONTEXT.md](CONTEXT.md).

## Game words vs code names

| Game word | In code |
|---|---|
| a screen | a Phaser scene, started by its key: `'level'` is `LevelScene`, `'levels'` is `LevelSelectScene` |
| squad down | scene `'down'`, `DownScene` |
| the squad, a member | `SQUAD`, a `CharacterDef`; the live state is `Party` |
| a level | a `LevelDef` in `src/levels.ts`; its map is a Tiled `.tmj` |
| a dog, an enemy | `DogAI` (one per dog), driven by `dogBrain` |
| slow-mo | the `slowmo` ability |
