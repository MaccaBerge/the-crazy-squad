# Phase 3B — A playable river crossing

## Valley weather and time of day

The iso map starts at golden hour. A day lasts four minutes of game time and follows slow motion and pause. Press 5 for dawn, 6 for midday, 7 for golden hour or 8 for night. Each selection holds the light while wind, spray and motes continue. C toggles the clock. Y switches between a 20-second preview and the normal cycle. H toggles the lighting comparison.

Append `&time=dawn`, `&time=midday`, `&time=golden-hour` or `&time=night` to the iso URL for a fixed study. The four palettes in `src/world/valleyClock.ts` control the terrain, water, haze, shafts, shadow strength and fireflies. Tree, squad and dog shadows follow the sun, shorten at midday and fade into softer moon shadows at night. Each painted block receives shadows at its actual height, including exposed cliff faces and the slopes of the north and west stairs. The shadow layer fades with its block. Use `?map=iso&terrace=1` to compare the stairway at dawn and golden hour. Contact shading and dappled ground light stay anchored. Valley weather runs separately from combat and does not modify navigation.

## Approved direction

[Image 2, Norwegian river valley](art/iso-valley.png) is the visual reference for isometric environments. Use its golden hour for the first review. Match its depth across a whole camera view. The other lighting studies guide the day cycle. This specification takes precedence over the legacy 3/4 terrain dimensions in world-art-style.md.

Keep dark spruce silhouettes, pale birch trunks, moss over cool fractured stone, translucent emerald shallows and warm timber. Reserve the sharpest highlights for water, focal props and characters. Group flowers and grass along banks and path shoulders. Leave quiet stretches between clusters. Preserve dark contact shadows under ledges, rails and tree roots in every lighting state.

## First playable test

Dress one crossing on the existing iso test level. Include a grassy approach, worn path, bridge, riverbank, one raised ledge with stairs, and a spruce the player can pass behind. Use the squad and dogs at normal gameplay zoom to judge scale. Defer the cabin and full biome until the crossing works.

1. Capture a placeholder view for comparison. Keep the 16 world pixel grid, 32×16 screen diamond, north anchor (16,0) and 16 pixel rise. Start with native art. Compare a 2× source at the same display size if detail breaks down. Check what survives the camera sampling before committing to a larger atlas.
2. Draw one connected patch first. Extract common grass, earth and water colours from the approved reference by eye. Build four compatible grass interiors, two path interiors and a water base. Use shared pixel masks for all diamonds. Choose variants deterministically from level seed and coordinates.
3. Select path and shoreline overlays from neighbours. Cover straight runs, ends, bends, inside and outside corners and junctions. Allow irregular edges to extend across cells. Add multi-cell clusters of pebbles, grass and flowers separately. Test adjacent variants on a repeating patch.
4. Separate cliff caps, lit and shaded faces, moss lips and base shadows. Join the stair art to the existing ramp endpoints. Draw submerged rocks below water highlights and animated foam. Split the bridge into deck and separately sorted rails so feet stay visible on the deck behind the near rail.
5. Anchor the spruce at its trunk and sort by its feet. Reuse IsoView occlusion fading. Keep broad canopy shadows, sun shafts, water glints and window glow independent of the base artwork so lighting can change. Use a static lighting preview for this test.
6. Load approved transparent PNG frames through Phaser. Map terrain and neighbours to frame names in IsoView.drawTiles. Retain makeIsoArt as fallback for missing pieces. Keep decorative overhangs independent of collision and navigation. Review generated artwork against pixel masks and anchor guides before packing.

## Review before expanding

Compare the same route at normal zoom and in a still screenshot. Walk both directions, pass behind the spruce, climb the stairs, lead dogs across and fight on the approach. Check for cracks, obvious diamond repeats, sorting pops, floating feet, hidden enemies and unclear bank boundaries. Revisit at night to check path contrast. Expand the kit only after the crossing passes.

## Phase 3B.2 — PixelLab 64×32 approved

Use the PixelLab meadow for the valley. Repack it with `node art/packMeadow.mjs`. The procedural tiles remain in the terrain comparison for reference.

## Phase 3B.3 — Mossy terraces

Open `?map=iso&terrace=1` to start at the first stair approach without dogs. Use W+D to climb the north-facing flight and W+A for the west-facing flights. B shows footprints. The regular `?map=iso` uses the same artwork with dogs and the original spawn. Each full 64×64 block has a 64×32 cap and 32 art pixels of rise. World heights and collision stay at 16 logical pixels per level.

## Phase 3B.4 — River crossing

Open `?map=iso&river=bridge` and hold S+D to cross, W+A to return. Use `?map=iso&river=falls` to inspect the upper pond and spray. These two review starts omit dogs. The regular iso map includes them. Reset zoom with 0 for native 64×32 ground detail.

Run `node art/packRiver.mjs` to rebuild the bank and crossing sheets. The bank mask samples nine cells around each tile. Bridge cells count as water for this artwork and stay walkable in the simulation. The two rail layers sort independently of the timber deck. PixelLab sources are bank f7d6e52d-3973-4294-adc4-da4669763df9, deck bb81a953-3429-45f0-8031-ff3e149c0e15 and fall 44c4c0ba-81e6-4685-85bc-4e69ef5aa9ae.

### Terrain comparison

Use 64×32 art diamonds for a 32×16 logical footprint. Keep the existing 16 world pixel grid. Review at ?map=terrain. Rebuild public/assets/iso/ground.png with node art/isoGround.mjs. The 16 columns encode dirt at north, east, south and west vertices with weights 1, 2, 4 and 8. Eight rows vary interiors. Paint vertices by dragging from grass or dirt. G shows joins, L toggles canopy shading and R clears edits.

## Approved shadow baseline

The full-cycle terrace playtest passed on the north and west stairs. Keep the current day and moon directions, elevation-aware cliff projection, continuous stair slopes, anchored contact shading and occlusion fade. New landmarks should use the same projection. For regression checks walk both flights at normal zoom, run Y through a full cycle, then compare 5–8 at the same location.

## Phase 3C — East-bank cabin exterior

The first building sits on the east bank, three cells per wall. Follow the path north from the far end of the bridge or start beside the cabin with `?map=iso&cabin=1`. This review start omits dogs. Compare 7 and 8 for the window glow. Walk around the back to check the roof fade. Approach the steps on the right wall and press F or gamepad B to enter.

The transparent 224×192 sprite in `public/assets/iso/cabin.png` is PixelLab object `531a9b15-0d86-4d3f-9af6-7719c0b4edf7`. IsoView slices it along both walls and uses the full silhouette for terrain shadows. The nine occupied cells use the closed gate collision rule for movement, dog vision and projectiles. The puzzle terminal only changes its own gate.


### Cabin interior

Use `?map=iso&cabin=door` to start on the steps, or approach the front door from the path with W+D. F or B at the woven threshold returns the active character to the outside steps. Esc, P or Start returns from anywhere indoors. The visit pauses the existing level and HUD, including the valley clock and combat. The room supports walking and looking around. It does not change health, inventory or checkpoint state.

The 384×320 room is PixelLab object `db0b688f-5716-4311-a778-c0013d2d11d3` in `public/assets/iso/cabin-room.png`. The indoor floor bounds in `src/world/cabin.ts` use the room's own art pixels. Keep the fireplace glow and threshold aligned if the art changes.
