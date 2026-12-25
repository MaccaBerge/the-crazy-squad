# Card schema

One card per piece of code an editor asks about, copied from [../_templates/object.md](../_templates/object.md). File names are kebab-case slugs.

Frontmatter:

| Key | Values |
|---|---|
| `type` | `object` (a noun, in `objects/`); `process` (a movement, in `processes/`) |
| `cluster` | objects only: `flow`, `play`, `dogs`, `world`, `look` |
| `consumes`, `produces` | processes only: links to the object cards it reads and writes |
| `universe` | `live`, `leftover`, `ghost` |
| `status` | `stub`, `verified`, `stale` |
| `verified` | `<date> <commit>`, required with `status: verified` |
| `entity` | the owning file, from the repo root |
| `description` | one line, shown in the cluster index |

Citations are `path#name` from the repo root, in backticks: the function, method, class, type or constant to look for, such as `src/scenes/LevelScene.ts#checkZones`. No line numbers, because they are wrong after the next change to the file. `npm test` checks that each name is still there (`scripts/map.test.mjs`). The **See** section links the source file.
