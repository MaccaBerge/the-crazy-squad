# How to walk the map

1. For a change to one piece of code, start at its group's `_index.md`; for a whole flow (a run, a hit, a swap), start at [processes/](processes/_index.md). Each index has one line per card, with its status.
2. Open only the cards your change touches. Each card says what it **Hits** and what it **Does not hit**.
3. Follow the card's **See** link to the source. If a card and the code disagree, the code wins: fix the card.

## Universes

| Universe | Meaning |
|---|---|
| `live` | on `main` and in use. Build on these. |
| `leftover` | still there, no longer the main path. |
| `ghost` | planned or named, not built. Don't build against it. |

The local play branch carries testing shortcuts (short ability cooldown, respawn on the spot). They are not on `main`, and cards describe `main`.

## Status

`stub` (frontmatter only), `verified` (checked against the code at the commit in `verified:`), `stale` (the code moved since).

## Keeping it true

- Point at code by name, `path#name`, never by line number. If you rename or move something a card points at, `npm test` says which card to put right.
- After adding or changing cards: `python3 -I map/_tools/index.py map/objects/flow map/objects/play map/objects/dogs map/objects/world map/objects/look map/processes`
- Before committing: `python3 -I map/_tools/links.py map` must pass.
- Never edit an `_index.md` by hand.
