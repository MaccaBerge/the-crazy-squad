# World art style

How the world's tiles and objects are drawn so that they belong together and with the characters. It builds on [art-style.md](art-style.md) (the palette, tinted outlines, hue-shifted ramps) and the [art and animation blueprint](art-animation-blueprint.md) (16×16 tiles, 3/4 view, light from the top-left, Tiled tilesets).

## Direction

- **Setting:** the route to Jonas's cat starts in a Norwegian neighbourhood (backyards, wooden houses and fences, gardens, roads) and gets wilder on the way: forest edge, forest, fields, water.
- **Season:** late summer. Green is the base; autumn colours are accents (a few orange or red trees, fallen leaves, berries).
- **Colour:** warm characters and props in a cool, lush nature (blue-violet shade, teal and fern greens), like the forest reference. See the warm/cool rule in [art-style.md](art-style.md).
- **Ground:** calm and quiet, so the characters stand out (rule 4). Life comes from separate systems drawn on top, not from busy tiles: code-drawn grass that moves with the wind and with anything walking through it, and trees that sway. Tiles may still have static grass.
- **Trees:** big and lush, built from leaf bundles (Slynyrd's Pixelblog 44): one leaf shape, bundles shaded like spheres, layered by light, each bundle swaying in the wind.
- **Objects:** a tinted outline around the outer silhouette only.

## Rules

Every world asset follows all of these. They're also the review checklist.

1. **One pixel is one pixel.** Never scale an asset up or down, and never mix resolutions. The smallest detail is 1 px, and details are about the same size on every object.
2. **Same view for everything.** Classic 3/4 top-down: you see the top and the front of things. Front faces (walls, fence boards, trunks, crate sides) are drawn straight up; top faces are squashed to about half their real depth. No side faces from an angle, and no true perspective.
3. **Same light for everything.** Light comes from the top-left:
   - top faces are the lightest,
   - left-facing parts are a step darker,
   - front faces and right-facing parts are the darkest,
   - highlights sit on top-left edges, shadows on bottom-right edges.
4. **The ground stays in the middle.** Ground tiles use the **two or three middle steps** of their ramp: never the ramp's darkest step, the outline colours, or the lightest highlight. Texture comes from small clusters of those middle tones (blades, pebbles, cracks, 2–4 px each), not single-pixel noise. Characters and objects use the full ramp plus outlines, so they always read above even a busy ground.
5. **Outlines on objects, not on ground.**
   - Objects get a 1 px outline around the outer silhouette in their ramp's `outline` colour.
   - Inner details (planks, windows, leaf clumps) are separated by shading, not lines.
   - Ground tiles and ground transitions never get outlines.
   - Flat things lying on the ground (puddles, leaf piles, rugs) are ground, not objects: no outline.
6. **Shading steps.** At most 3 tones of a ramp per material, plus one highlight. Use soft edges between tones (a few stepped pixels), not dithering. Mix ramps only where materials meet: wood frame, stone base.
7. **Contact shadows, not cast shadows.** Objects get a short shadow at their base, one ground tone darker, spreading down-right. There are no long cast shadows. Actors already get their shadow oval from code.
8. **Accents are rare.** Autumn and berry colours cover a small part of any screen: one orange tree among greens, flowers in small clusters, a red door. If everything pops, nothing does.
9. **Scale follows the characters.** The characters are about 14 px wide and 28–30 px tall (just under 2 tiles).

| Object | Size |
|---|---|
| Door | 1 tile wide, about 2 tiles tall, so a character fits through |
| Fence | 1 tile tall |
| Hedge or bush | 1–2 tiles |
| Crate | 1 tile |
| Rock | ½–2 tiles |
| Small tree | 2×3 tiles |
| Big tree | 3×4 tiles or more |
| House wall | 2–3 tiles per storey, plus the roof |

10. **Tall things split in two.** Anything a character can walk behind is drawn as two parts: the base, on the `Walls` or `Decor` layer, where the hitbox is, and the top, on the `Above` layer. Treetops and roofs are tops; trunks and wall bottoms are bases. The base is what blocks movement.

## Materials

Which ramps each material uses. Ground tiles use only the middle steps (rule 4).

| Material | Ramps | Notes |
|---|---|---|
| Grass (tiles) | leaf, fern or moss (middle steps) | Static tufts as small clusters; sparse flowers in berry, violet or autumn. Moving grass is its own system |
| Dirt and paths | sand, wood for the darker patches | Pebbles in stone |
| Gravel and road | stone, sand | Light on top-left edges of the bigger stones |
| Wood (fences, houses, crates) | wood | Planks shown by shading, not lines; the light top edge of each board |
| Painted wood (house walls) | berry or autumn for the classic red or yellow Norwegian house, wood for the trim | Keep it one or two steps from the ramp's lightest |
| Stone and rock | stone | Purple-grey, never neutral grey; moss in moss |
| Leaves and tree tops | teal, fern, dusk for the shade; autumn for accent trees | Leaf bundles lit top-left, darker bundles behind, dusk in the deepest gaps |
| Water | water | Lighter near the edges, a light ripple line; a sand or stone shore |
| Metal (bins, signs, bikes) | stone, water for the shine | Small and rare |

## How we make them

1. **Style test first.** Before making whole tilesets, make one small Backyard scene: a grass tileset with its edge to a dirt path, a fence piece, a bush, a small tree, a rock, a crate and a piece of house wall. Stand the four characters in it and check every rule above. Adjust the rules (or the palette) here, while it's cheap.
2. **Generate, then fix.** PixelLab generates candidates (asking for approval first, like the characters). Everything is snapped onto the palette and checked against the rules; small fixes are done by hand.
3. **Palette check in the build.** `art/build.mjs` checks only character sprites today. It gets the same strict palette check for tilesets and objects before the first one goes in, so an off-palette pixel fails the build.
4. **Then by area, in route order:** Backyard, neighbourhood street, forest edge, forest, fields and water. Each area's tileset is finished and tested in a map before the next one starts.

## Ground tileset

Inspired by DaFluffyPotato's top-down ground: one calm base everyone shares, with the other terrains sitting on it.

- **Base:** pale sandy dirt with a few darker patches. Everything else meets it.
- **Grass:** calm, flat green patches on the dirt, under the moving-grass areas. The blades on top give it life; the tile only gives it its green.
- **Deep grass:** a busier grass with blades and flowers drawn in, kept for deep woods where the ground can be richer.
- **Water:** sunk below the dirt, with square stepped edges along the tile grid and a short earth bank. Tiles with two or more water corners block movement, and moving grass never grows on blocking tiles.
- **How it's made:** three PixelLab pro tilesets (`art/tilesets/ground/`, ids in `pixellab.json`), dirt ↔ water, dirt ↔ grass and dirt ↔ deep grass, sharing the same dirt tile and drawn with our palette. `npm run art` packs them into `public/assets/tilesets/ground.png`. Each map embeds it with one corner wangset, `Ground` (Dirt, Grass, Water, Deep grass), so in Tiled you paint terrain and Tiled picks the edge tiles. Grass, deep grass and water never touch each other: keep a strip of dirt between them.
- **Known limit:** each terrain is one repeating 16 px tile, so big open areas show a pattern. Props, leaves and grass break it up.

## River-valley test kit (2026-12, in testing)

A first try at a lusher look: grass that runs into a river over a muddy bank, a raised grass plateau with a cliff face, a willow and an alder, and scattered pebbles, tufts and flowers. Play it with `?map=valley`.

- **Source:** raw PixelLab output and exact prompts in `art/pixellab-p1/` (`results.json`). `art/tilesets/valley/` packs grass ↔ dirt, grass ↔ river, the cliff (a 3-terrain set: low grass, plateau and the face between) and a decor sheet into `public/assets/tilesets/valley.png`.
- **Map:** the `Valley ground` wangset paints dirt, grass and water. Cliff tiles are placed by hand: the face sits in the row below the plateau's edge. Face tiles and water tiles with two or more water corners collide; the plateau's side edges don't, so you can walk up onto it.
- **New grass, two versions to compare:** `?map=valley` uses the PixelLab meadow grass tileset (`art/pixellab-p1b/`, `Meadow` in the wangset); `?map=valley-meadow` uses the code-painted meadow below. The river bank and cliff were regenerated on the meadow grass (`art/pixellab-p1c/`), so they match it.
- **Meadow ground (Nostra-style, code):** Ground tiles with the `meadow` property don't show their grass. Code paints one continuous field of dense tufts (3–5 blades, 1 px wide, 2–6 px tall, light tips) over their grass pixels in world space, coloured by large shade-to-sun bands (`src/world/meadow.ts`). It never repeats and has no tile seams; dirt, water and cliff pixels keep the tile art. The 8 grass fill tiles (`art/tilesets/valley/grass-fill.mjs`) sit under it and show only where a map doesn't use `meadow`.
- **Decor:** pebbles, tufts and flowers are single tiles on the Decor layer for now. A seeded scatter layer comes later.
- **Forest (batch P2a):** the map is 72 tiles wide; east of the river is a spruce and birch forest on a forest-floor tileset (`Forest floor` in the wangset), with ferns, undergrowth, stumps, roots and fallen logs on the Trees layer (fallen logs and stumps block, the rest you walk through) and forest scatter (pinecones, mushrooms, twigs, leaf piles, puddles) on Decor. The river has a deep-water middle (`Deep water`). Grass overhang strips hang from grass edges onto dirt. Raw output in `art/pixellab-p2a/`; the map is generated by `art/maps/valley.py`. Every asset is listed in `art/asset-manifest.json`.
- **Terraces and falls (batch P2b):** the plateau has a second, higher terrace on top. Every cliff in the valley uses the rust sandstone set (`terrace.png`), with meadow on both levels. A stream starts on the top terrace and drops down both cliffs as code-drawn waterfalls (`Waterfall` rectangles on Entities, `src/nature/waterfall.ts`) into a pond. Terrace tops use the normal ground tiles, so streams and banks work up there.
- **Known issues:** the plateau grass is lighter and yellower than the ground grass, the river's edges are stepped along the grid, and grass can now touch water (the dirt-strip rule above doesn't apply to this set).
