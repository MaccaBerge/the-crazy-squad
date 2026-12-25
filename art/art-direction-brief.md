# Art direction brief

The filled-in brief for the `create-game-assets` skill (`.claude/skills/create-game-assets/`). Every new asset batch follows that skill's pipeline: inspect, lock the frame (below), list the batch in [asset-manifest.json](asset-manifest.json), approve one seed, generate the family from the seed, normalize, QA, record provenance. This page only collects the rules in the skill's shape.

**New art is isometric, in the Squad 64 colours.** The full rules live in [the art kit](../public/art-kit/ART-RULES.md) (trees, plants, rocks, props, buildings) and [docs/painterly-twilight.md](../docs/painterly-twilight.md) (the look, and ground, cliffs and water). The older Tiled maps keep their top-down view and their own palette: [docs/art-style.md](../docs/art-style.md) and [docs/world-art-style.md](../docs/world-art-style.md) are for them. The squad's own sprites are drawn in that older palette too (`art/build.mjs` checks it).

## Game frame

- Player fantasy: a squad of four friends on a route to Jonas's cat, from a Norwegian neighbourhood into lush river valleys and forest.
- Core verbs: walk, sprint, fight, use each friend's ability.
- Engine and renderer: Phaser 4 (WebGL), TypeScript, Vite. New levels come from the level editor (`public/assets/levels/*.json`). Old maps: Tiled (`public/assets/maps/*.tmj`).
- Target platforms: desktop browser; the level editor becomes a Mac app.
- Camera/view/facing: 2:1 isometric. A tile is a 32×16 px diamond and one height step is 16 px ([docs/isometric-blueprint.md](../docs/isometric-blueprint.md)).
- Old maps: classic 3/4 top-down (top and front of things visible).
- Native viewport and common display scale: at least 240 px on the shorter side, integer upscale, nearest filtering.
- Typical asset size on screen: characters about 26 px tall in a 32×32 frame; trees 50 to 110 px tall. Other sizes: "How big things are" in the art kit. Old maps: 16×16 tiles.

## Visual system

- Shape language: soft organic nature, chunky readable props; trees built from leaf bundles.
- Silhouette priorities: characters always read above the ground; blocking things (rocks, trunks, cliffs) read as blocking.
- Value structure: ground uses only the two or three middle steps of its ramp; characters and objects use the full ramp plus outlines.
- Palette roles and exact swatches: the 64 colours in [squad-64.hex](../public/art-kit/squad-64.hex), sorted by family in the art kit. Every pixel must be on the palette. Old maps and the squad's sprites: the 62 colours in [palette.mjs](palette.mjs), with warm characters and props in cool lush nature (teal, fern, moss, dusk shade).
- Edge/line treatment: 1 px tinted outline around objects only; no outlines on ground or flat things lying on it.
- Lighting direction and contrast: even light from above, no shadow on the ground and no painted glow; the game adds the sun, moon and lamps. Old maps: light from the top-left; tops lightest, front and right faces darkest. Shade is night blue, never black.
- Detail density: smallest detail 1 px; texture from 2 to 4 px clusters, not single-pixel noise.
- Motion character: grass and trees move by code (wind, things walking through); tiles stay still.
- Explicit exclusions: scaled assets, mixed resolutions, true perspective, top-down views in new art, text in art, black shadows.

## Technical contract

- Asset dimensions: ground on 32×16 px diamonds; one thing per picture, at most 256×256 px. Old maps: 16×16 tile grid; Wang tilesets 4×4 (16 tiles) or 4×8 (cliffs); scatter one per 16×16 cell.
- Alpha/background: ground tilesets fully opaque; objects, scatter and trees transparent background (check with `--require-alpha`).
- Anchor/pivot: the `foot` in the asset's description, as the art kit says. Old maps: trees by base point in `src/nature/treeTypes.ts`; props bottom-centre.
- Filtering: nearest, no mipmaps, integer scale.
- Naming and folders: art for the editor's library is one folder per asset, as the art kit says ([docs/art-library.md](../docs/art-library.md)). Built-in art: raw generations in `art/pixellab-<batch>/` with `results.json`; packed sources in `art/tilesets/<set>/` with `layout.json` and `pixellab.json`; built output in `public/assets/` via `npm run art`.

## Generation rules for this project

- Generator: PixelLab, run on Marcus's Mac in `/Users/marcusberge/programming/crazy-squad-art`. Since 2026-12-20 Marcus lets us use credits freely to reach the best asset: retry and make variants as needed, and record every generation and the credits used in `results.json` (tilesets cost about 15 credits, objects 5 to 6).
- Old maps: generate from the approved seed: pass the current base tile id (meadow grass `b4f5d145-2835-4a00-98c6-d69b78c9fd28`) so new transitions match it.

## QA, per batch

For library art, `node public/art-kit/check-art.mjs <asset folder>` checks the colours, edges, size and description. It can't judge the isometric view: look at that yourself.

Old maps and the squad's sprites:

```bash
python3 .claude/skills/create-game-assets/scripts/asset_report.py <ground tiles> --max-colors 62
python3 .claude/skills/create-game-assets/scripts/asset_report.py <objects, scatter, trees> --require-alpha --max-colors 62
python3 .claude/skills/create-game-assets/scripts/build_preview_sheet.py <files> --out /tmp/preview.png
npm run art   # fails on any off-palette pixel
```

Then look at it in the game at native size (`npm run dev`: "Try it in the game" in the editor, or `?map=valley` for old maps) before marking the manifest entry checked.

## Visual target

- New art: Phase 5J is the picture to match ([docs/painterly-twilight.md](../docs/painterly-twilight.md)).
- Old maps, approved seed: meadow grass base tile `b4f5d145-…` (`art/tilesets/valley/meadow-dirt.png`), chosen by Marcus 2026-12-20.
- References: Marcus's videos 1 (oasis world) and 3 (lush moving grass); see the Phase 1 plan doc.
- Native-scale gameplay capture: old maps, `?map=valley`.
- Approval owner: Marcus.
