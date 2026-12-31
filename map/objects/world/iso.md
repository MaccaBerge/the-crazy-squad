---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-20 (new)
description: Isometric projection, heights, walking rules and draw order
entity: src/world/iso.ts
---

# Iso

`src/world/iso.ts`: the isometric core. World (x, y, z) to screen and back, screen-relative input to a world
direction, the draw-order number, and the height grid's walking rules (stairs, cliffs, water). Pure maths, no Phaser.

## Why this shape

The game simulates a flat world and only draws in isometric ([isometric blueprint](../../../docs/isometric-blueprint.md)),
so collision and AI stay square-grid maths and height is data.

## Shape

- `project`, `unproject`: world to screen and back
- `screenToWorldDir`, `worldToScreenDir`: input and facing
- `sortKey`: draw order for everything standing
- `passable`, `surfaceZ`, `fitsFeet`, `moveFeet`, `glideFeet`, `alignCrossing`: walking on heights; the squad walks with `glideFeet` (along the edge of what is in the way), dogs and pushes with `moveFeet`; stairs side by side are one wide flight
- `slopes`, `climbed`, `leads`: slopes of the ground, steep (a step a tile) or gentle (two tiles a step), which way they climb, and whether they reach land at both ends. A `ramp` without a `slope` is stairs
- `soft` on a tile: its corners go by the land round it ([soft.ts](../../../src/world/soft.ts)). `passable`, `surfaceZ` and `stairPace` ask it
- `stairPace`: slows a step on stairs so it is as long on screen as on the ground. Squad and dogs walk by it; lunges, dashes and knockback don't, so their reach in the world holds

## Connected to

- **joins:** [map-constants](map-constants.md) (`TILE`), the isometric test level `src/world/isoTestLevel.ts`, `src/world/isoView.ts`, placeholder art `src/world/isoArt.ts`, [level-file](level-file.md) (levels made in the editor)

## If you change this

- **Hits:** the shader and the editor's drawing, if `MAX_HEIGHT` changes: a height must fit in a byte (`heights` in `land.ts`), the shade behind an edge in half a `kind` (`MARK` in `ledges.ts`), and 4 bits in `src/editor/steps.ts`.
- **Hits:** ground that was taken away (`HOLE`, `isHole`) is still a tile, with height 0. Whatever draws, lands on or walks over tiles has to ask for it.
- **Hits:** `blocks.ts` says how far a point, a way or feet are from what blocks: a circle (`TRUNK`) for trunks, stones and lamps, the drawn outline (`Shape`) for the art library, one body a shape however big. Round feet of `FEET` px count for shapes only: `fitsFeet`, `way.ts` (the editor's check of the way), `actions.ts` (leaning, opening) and `shutIn` in `mask.ts`. Trees, lamps and cabins still meet the wide feet. A body is found by its tiles (`trunksNear`), so after changing the list call `moveTrunks`.
- **Hits:** `LevelScene.createIso` (the `?map=iso` level) and its tests in `src/world/iso.test.ts`.
- **Does not hit:** Tiled terrain in `LevelScene.createTopDown`. Both paths share party state, movement speeds, animations and the HUD.

## Surfaces

| Surface | Role |
|---|---|
| `?map=iso` | the isometric test level, started from `PreloadScene` |

## See

- Source: [src/world/iso.ts](../../../src/world/iso.ts)

## River appearance

`src/world/river.ts` selects the 3×3 water mask and glint pattern. Repack with `node art/packRiver.mjs` after changing the PixelLab source or `art/riverDepth.mjs`. The depth colours and stones are baked into the 64×32 bank frames. Glints reuse one sprite per open water tile. Add `&stillWater` to freeze the waterfall and glint frames for inspection. The shallow shelf remains blocked and the bridge remains walkable.

## Reflections and ripples

`waterSurface.ts` groups connected water at each height. The bridge joins the channel while covering its surface. `waterEffects.ts` updates the visible water at up to 16 Hz using cached tree stamps and a shared sheet. Up to 24 rings can overlap. Ice contacts come from the projectile sweep and falling ice fragments. Fish and leaves are ambient events.

Use `?map=iso&river=reflection&time=golden-hour&rain` to inspect the deck and rain impacts. Use `river=crowd` for dogs. Add `&surface=static` for prepainted trees or `&surface=off` for the control. Rain previews impacts only. The weather sequence is planned separately.

## Reactive grass

`tallGrass.ts` grows five tufts on every tile marked `tall`, painted in the level editor. LevelScene passes active feet, dogs and active saber arcs in world coordinates. Same-level roots use the existing foot forces and spring, looked up by tile. Tufts in view sway in the level's wind; the rest are off the display list. Compare `?map=iso&grassTest=verge&time=midday&perf=quick` with `grassTest=path` or disable the band with `&verge=off`.

## Time of day and lamps

A level's `light` (`lighting.ts`) sets the clock in `valleyWeather.ts`; `&time=dawn`, `midday`, `golden-hour` or `night` overrides it. `lamps.ts` works out once, at load, how much lamplight reaches each corner of each scenery picture. `illuminate` then tints it between the sky's colour and warm light, and the flicker repaints only what lamps in view reach. Scenery pictures carry the height of their ground in `state`: set it on any new scenery made in `isoView.ts`, or lamps treat it as lying on the lowest level. Actors keep their own colours, as at night. Lanterns and campfires block walking like trunks.

`moodSky` (`lighting.ts`) lays the level's warmth, brightness, haze and shadows over the hour. `weather.tune` changes light and weather while a level runs. The weather then turns bit by bit (`turning.ts`), and the wind in `tuning` holds the old and the new one (`mix`) until it has: read a wind with `windAt`, `windFrame` or `ofWind`, never by its own numbers.

## Canopy sunlight

`canopy.ts` samples terrain, tree and cabin heights along 33 sun directions at load. Sunbeams placed in the editor replace the built-in openings and are never shaded. Each opening in `valleyLight.ts` pairs a shaft with a ground pool. `valleyWeather.ts` uses the shadow clock and wind to modulate the pair and nearby dust. Night fireflies stay independent. Review at `?map=iso&terrace=1&time=golden-hour`, then press Y for the fast clock.

## Weather cycle

The outdoor clock in `valleyWeather.ts` drives a 90-second clear, drizzle, shower and clearing loop in `rain.ts`. Rain starts after 12 seconds, reaches full intensity at 30 and stops at 53. Ground moisture persists and drains faster in daylight. Cabin visits pause the outdoor scene. The canopy height map filters impact sites and the water renderer clips rings to exposed pools.

A level's `weather` (`levelWeather.ts`) fixes the rain and sets the wind. To override its rain append `&weather=clear`, `&weather=drizzle` or `&weather=heavy`. The older `&rain` preview now selects heavy rain. Use `&weather=clear` to repeat pre-weather benchmarks.

## River reveal and review

Add `&reveal=river` to `?map=iso` for the eight-second intro on a fresh start. LevelScene projects riverStops at terrain height and uses the checkpoint runner and skip controls. Checkpoint restores bypass the intro.

Use `?map=iso&perf=review` for three stationary 60-second samples per location after ten seconds of warmup each. Keep the tab visible through all 15 passes. The final overlay lists bridge, falls, terrace, cabin and spawn in order. Movement, combat, cabin transitions and memory require separate checks.

## Summer terrain

Use `&palette=summer` for PixelLab summer grass, paths and riverbanks, or `&palette=study` for the previous colour study. Omit both for original terrain. Run `node art/packSummer.mjs` to project the two 32×32 source sets in art/pixellab/summer onto 64×32 diamonds. The 16 path masks follow grid corners. The 512 bank masks use cell centres. Mixed grass and water tiles receive meadow lighting to avoid colour seams.

## The twilight look

`twilight.ts` paints each tile's top from a 256 px square of texture per kind of ground, looked up by place, so it runs on from tile to tile. The six kinds lie on tile corners, and the edge between two wanders by one of 16 fixed shapes that agree on every tile edge. `toTwilight` recolours the valley's cliffs, shores, stairs and bridges as they load. The plants are drawn by `art/twilight.mjs` at twice their size and shown at half, as all isometric art is. At night, `beamLight` (`canopy.ts`) makes placed sunbeams moonbeams. See it at `?map=iso&level=twilight-clearing`.
