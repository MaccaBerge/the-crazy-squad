# Art direction brief

The filled-in brief for the `create-game-assets` skill (`.claude/skills/create-game-assets/`). Every new asset batch follows that skill's pipeline: inspect, lock the frame (below), list the batch in [asset-manifest.json](asset-manifest.json), approve one seed, generate the family from the seed, normalize, QA, record provenance. The full rules live in [docs/art-style.md](../docs/art-style.md) and [docs/world-art-style.md](../docs/world-art-style.md); this page only collects them in the skill's shape.

## Game frame

- Player fantasy: a squad of four friends on a route to Jonas's cat, from a Norwegian neighbourhood into lush river valleys and forest.
- Core verbs: walk, sprint, fight, use each friend's ability.
- Engine and renderer: Phaser 4 (WebGL), TypeScript, Vite. Maps from Tiled (`public/assets/maps/*.tmj`) until the custom editor replaces it.
- Target platforms: desktop browser; the level editor becomes a Mac app.
- Camera/view/facing: classic 3/4 top-down (top and front of things visible). Not isometric.
- Native viewport and common display scale: 240 px tall, integer upscale, nearest filtering.
- Typical asset size on screen: 16×16 tiles; characters about 16×24; trees 50 to 100 px tall.

## Visual system

- Shape language: soft organic nature, chunky readable props; trees built from leaf bundles.
- Silhouette priorities: characters always read above the ground; blocking things (rocks, trunks, cliffs) read as blocking.
- Value structure: ground uses only the two or three middle steps of its ramp; characters and objects use the full ramp plus outlines.
- Palette roles and exact swatches: the 62 colours in [palette.mjs](palette.mjs). Warm characters and props, cool lush nature (teal, fern, moss, dusk shade). Every pixel must be on the palette.
- Edge/line treatment: 1 px tinted outline around objects only; no outlines on ground or flat things lying on it.
- Lighting direction and contrast: light from the top-left; tops lightest, front and right faces darkest. Shade is night blue, never black.
- Detail density: smallest detail 1 px; texture from 2 to 4 px clusters, not single-pixel noise.
- Motion character: grass and trees move by code (wind, things walking through); tiles stay still.
- Explicit exclusions: scaled assets, mixed resolutions, true perspective, isometric projection, text in art, black shadows.

## Technical contract

- Asset dimensions: 16×16 tile grid; Wang tilesets 4×4 (16 tiles) or 4×8 (cliffs); scatter one per 16×16 cell.
- Alpha/background: ground tilesets fully opaque; objects, scatter and trees transparent background (check with `--require-alpha`).
- Anchor/pivot: trees by base point in `src/nature/treeTypes.ts`; props bottom-centre.
- Filtering: nearest, no mipmaps, integer scale.
- Naming and folders: raw generations in `art/pixellab-<batch>/` with `results.json`; packed sources in `art/tilesets/<set>/` with `layout.json` and `pixellab.json`; built output in `public/assets/` via `npm run art`.

## Generation rules for this project

- Generator: PixelLab, run on Marcus's Mac in `/Users/marcusberge/programming/crazy-squad-art`. Since 2026-12-20 Marcus lets us use credits freely to reach the best asset: retry and make variants as needed, and record every generation and the credits used in `results.json` (tilesets cost about 15 credits, objects 5 to 6).
- Generate from the approved seed: pass the current base tile id (meadow grass `b4f5d145-2835-4a00-98c6-d69b78c9fd28`) so new transitions match it.

## QA, per batch

```bash
python3 .claude/skills/create-game-assets/scripts/asset_report.py <ground tiles> --max-colors 62
python3 .claude/skills/create-game-assets/scripts/asset_report.py <objects, scatter, trees> --require-alpha --max-colors 62
python3 .claude/skills/create-game-assets/scripts/build_preview_sheet.py <files> --out /tmp/preview.png
npm run art   # fails on any off-palette pixel
```

Then look at it in the game at native size (`npm run dev`, e.g. `?map=valley`) before marking the manifest entry checked.

## Visual target

- Approved seed: meadow grass base tile `b4f5d145-…` (`art/tilesets/valley/meadow-dirt.png`), chosen by Marcus 2026-12-20.
- References: Marcus's videos 1 (oasis world) and 3 (lush moving grass); see the Phase 1 plan doc.
- Native-scale gameplay capture: `?map=valley`.
- Approval owner: Marcus.
