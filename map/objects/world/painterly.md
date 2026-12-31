---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-23 (new)
description: The Painterly Twilight look, drawn by one stage in the editor and the game
entity: src/world/painterly/stage.ts
---

# Painterly Twilight

`src/world/painterly/`: the official look. Rules, status, choices, missing art and measurements are in [its document](../../../docs/painterly-twilight.md).

## Why this shape

One WebGL stage draws the land, plants, light and air for both the editor and the game, so what is built is what is played. The older looks don't pass through it, and it takes nothing from them.

## Shape

- `pack.ts`: every sheet, plant and material there is, and the words for what is missing
- `turn.ts`: turned things. Whatever places a part of a picture (blocking, lights, effects, layers, shadow) must go through it
- `parts.ts`: where something stands and what it goes in front of, for editor and game. A masked picture stands in up to three parts: `under`, `rest` and `over`
- `within.ts`: things with a floor. Someone is in front of one, inside or behind it by where their feet are, and `between` moves them in the drawing order so that they fit before, between or after its layers. `among` in the view and `passed` in the editor's picture call it for everyone and everything that stands near
- `effects.ts`: smoke, sparks, fireflies and drops from library assets
- `glow.ts`: the lamps that library assets carry, and the windows and flames that shine by themselves
- `lampMap.ts`: which lamps reach which cell of the ground, so a pixel looks only at those. The cells lie still in the level, or lamps would go on and off as the view moves
- `poses.ts`: one sheet with every plant and the library's pictures, and how far wind and feet bend each (`leanOf`). `stage.ts` does the bending
- `gusts.ts`: the lines of wind in a storm
- `soil.ts`, `slabs.ts`: the ground on tile corners, and the land as pictures in order
- `tilesets.ts`, `tilesetArt.ts`: cliff walls, grounds and stairs that are added as pictures, in one sheet below `twilight-pass` ([tilesets](../../../docs/tilesets.md))
- `../soft.ts`: the corners of soft land, for walking (`iso.ts`), drawing (`slabs.ts`) and shadows (`ledges.ts`). A change there moves all three, so the squad walks where the picture shows
- `cliffs.ts`: which piece of a cliff with a broken edge stands where. and how far its rim bends. `slabs.ts` asks it before it lays the plain wall
- `shores.ts`: our own water: how far each spot is from the shore. It shares the puddles' map, and `glsl.ts` draws it, as pure water (`pure`), clear water (`clear`) or a large puddle (`lake`)
- `waves.ts`: the ripples on clear water, moved by the graphics card
- `flow.ts`: where water comes in and goes out, which way and how hard each tile of it runs, and the stones of its bed. `stage.ts` asks again when a brush changes water
- `waters.ts`: what each water is like (how fast it runs, how open, deep and cold it is), from its size, height, banks and place. `flow.ts` asks it, `glsl.ts` draws by it and `levelSound.ts` is as loud as it runs
- `ripples.ts`: what hits the water and makes waves: waterfalls, fish (only in the game), leaves and shots. The game (`drops.ts`) and the editor both ask it, and `waves.ts` takes it in
- `river.ts`: which of the four waters is drawn (`waterWay`), and for Codex's: how deep it is at each corner, and the picture for it. The sheet comes from `art/packWater.mjs`, and its alpha tells the shader what is water, a fleck or the stone edge
- `ledges.ts`: edges that face away from the viewer, their shade and rim, and where plants would cover them
- `land.ts`: the land and its puddles in squares of 32 × 32 tiles, made when they come into view and again when they change
- `src/world/near.ts`: finds what is drawn in a part of the picture, for things and tiles
- `layers.ts`: small plants under whoever walks, but over the stump or tree they grow in front of
- `stage.ts`, `glsl.ts`, `moment.ts`: the drawing, and what it needs to know about one moment
- `sky.ts`, `presets.json`: the light by the hour, on the ground and on what stands. At 20:30 the art is left as it was painted
- `air.ts`, `drops.ts`: beams, mist and fireflies that are placed; rain and spray
- `puddles.ts`: where rain gathers. The shader shows it, and `drops.ts` asks it where feet splash
- `leaves.ts`: leaves that come off the trees and blow away, in the editor and the game. How one falls is in `src/nature/leafFall.ts`
- `cover.ts`, `coat.ts`, `tracks.ts`: snow: how deep it lies, where it settles on things, and footprints ([snow](snow.md))
- `birds.ts`: where birds sit, when they sing and what makes them fly off. The game asks it once a frame (`wildlife` in `src/world/painterlyView.ts`). `birdSheet.ts`: their pictures
- `fish.ts`: the kinds of fish and the ways of each, where they swim, what scares them and when they leap, and the strips their pictures are bent in. The pictures are `fish-…` in the art library, loaded by `PreloadScene`. The game asks it once a frame (`wildlife`), `drops.ts` makes their rings, and `flow` in `stage.ts` tells them the current
- `groves.ts`: what the nature brush grows where. `src/editor/nature.ts` guards ways and keeps locked plants
- `src/world/painterlyView.ts`: the look in `LevelScene`, with the same public face as `IsoView`. It decides what goes see-through: by `box` for most, by what is really hidden (`hides`) for masked ones and those with a floor
- `src/editor/painterlyPicture.ts`: the look in the editor, on a canvas behind the tools
- `src/fx/squad64.ts`: the 64 colours, over the game's picture. People and dogs keep their own (`ALIVE`)
- `convert.ts`: a Painterly copy of an older level

## Connected to

- **joins:** [level-file](level-file.md) (`soil`, `groves`, `keep`), [iso](iso.md) (heights and walking), [level-editor](level-editor.md), [art-library](art-library.md) (its assets are in `FLORA`), [pathfinding](../dogs/pathfinding.md) (plants are trunks)

## If you change this

- **Hits:** both the editor and the game. Look at the same level in each.
- **Hits:** saved levels, if the order of `MATERIALS` or a plant's id changes.
- **Hits:** every cliff and slope, if the `phase`, `bend`, `cut` or `mask` of a slab changes: `stage.ts` and `shapedBy` in `src/editor/painterlyPicture.ts` both read them.
- **Hits:** planted areas that grow again, if `scatter` changes. What already stands stays.
- **Hits:** `LevelScene`, if `PainterlyView` loses something `IsoView` has.
- **Hits:** the leaves of the first, top-down levels too, if `src/nature/leafFall.ts` changes.
- **Hits:** the lamps, if the shader looks at ground further from a spot than its own cell: `lampMap.ts` must then put the lamps in those cells too, as it does for the smear on water (`SMEAR`).
- **Hits:** the game's colours, if `setLand` in `stage.ts` touches WebGL: the game calls it where WebGL is still Phaser's. `look` does the uploading.
- **Hits:** every `kind` test in `glsl.ts`, if a kind gets another fraction: near a hidden edge `kind` carries one (`MARK` in `ledges.ts`).
- **Hits:** the birds, if the art library's `bird-` assets get another number or order of poses, or are taken out.
- **Hits:** the fish, if the four numbers of a tile in `flow.ts` change: they swim against that current.
- **Hits:** the colours of people and dogs, if their blend mode changes (`aliveMode`), or if one is drawn without being in `casters`. Light laid over them needs `glowMode`, not Phaser's ADD, which would darken them.
- **Does not hit:** Valley, Summer and the first Twilight look.
- **Hits:** the older looks, if `streaks` in `src/world/rain.ts` changes: all looks share the falling rain. Puddles are only here.
- **Hits:** the squad and dogs in only one of editor and game, if `standing` in `glsl.ts` changes without `tintOn` in `moment.ts`.

## See

- Tests: `src/world/painterly/painterly.test.ts`, `src/world/painterly/light.test.ts`, `src/world/painterly/lampMap.test.ts`, `src/world/painterly/leaves.test.ts`, `src/world/painterly/birds.test.ts`, `src/world/painterly/fish.test.ts`, `src/world/painterly/storm.test.ts`, `src/world/painterly/puddles.test.ts`, `src/world/painterly/ledges.test.ts`, `src/world/painterly/tilesets.test.ts`, `src/world/painterly/cliffs.test.ts`, `src/world/slopes.test.ts`, `src/world/soft.test.ts`, `src/editor/painterly.test.ts`
- See it at `?map=iso&level=twilight-crossing`
