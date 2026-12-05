# Card schema

One card per piece of code an editor asks about, copied from [../_templates/object.md](../_templates/object.md). File names are kebab-case slugs.

Frontmatter:

| Key | Values |
|---|---|
| `type` | `object` (a noun); `process` (a movement, later) |
| `cluster` | `flow`, `play`, `dogs`, `world`, `look` |
| `universe` | `live`, `leftover`, `ghost` |
| `status` | `stub`, `verified`, `stale` |
| `verified` | `<date> <commit>`, required with `status: verified` |
| `entity` | the owning file, from the repo root |
| `description` | one line, shown in the cluster index |

Citations are `path:line` from the repo root, in backticks. The **See** section links the source file.
