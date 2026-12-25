---
type: object
cluster: look
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Menus, fades and the pixel font
entity: src/ui/menu.ts
---

# UI

`src/ui/menu.ts` (the menu list every screen uses, and `fadeTo`) and `src/ui/font.ts` (a 5×5 pixel font drawn in code, and `text`).

## Why this shape

One menu helper gives every screen the same keys, mouse, gamepad, sounds and highlight. Input is ignored while the camera fades, so a quick second press can't open another screen. The font is drawn in code so menu text is as crisp as the art.

## Shape

- `MenuItem` (a label can be a function, for items that show a value): `src/ui/menu.ts#MenuItem`
- keys, each event counted once: `src/ui/menu.ts#UP`
- `menu(scene, x, y, items, back?, start, depth, rows)`: scrolls past `rows`; returns `redraw`, `at` (where the cursor is) and `destroy`: `src/ui/menu.ts#menu`
- pad: d-pad or stick moves, A picks, B or Start goes back; held up or down repeats: `src/ui/menu.ts#menu`
- `fadeTo`: `src/ui/menu.ts#fadeTo`
- glyphs (capitals with Æ Ø Å, digits, a little punctuation): `src/ui/font.ts#GLYPHS`
- `makeFont`, `text` (lower case shown as capitals): `src/ui/font.ts#makeFont`, `src/ui/font.ts#text`
- `note`: text with a 1 px dark outline for short notes over the world (pickup counts, "Checkpoint"); a drop shadow alone was unreadable on sand: `src/ui/font.ts#note`

## Connected to

- **joins:** every screen in [flow](../flow/_index.md), [gamepad](../play/gamepad.md), [sound](sound.md) (`ui-move`, `ui-pick`), [abilities](../play/abilities.md) (`SLOWMO.gold` is the highlight colour)
- **looks-like-but-is-not:** gameplay input ([input](../play/input.md)); menus don't use the controller or its bindings.

## If you change this

- **Hits:** every screen at once. A character missing from the glyph list doesn't draw, so new text with other punctuation needs a glyph added.
- **Does not hit:** the HUD panel, which draws its own digits.

## Surfaces

| Surface | Role |
|---|---|
| the player | every menu |

## See

- Source: [src/ui/menu.ts](../../../src/ui/menu.ts)
