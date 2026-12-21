# Phase 3D — A living Norwegian valley

Proposed extension of the isometric art kit after the cabin. Use the existing bridge, pond, stairs and cabin as one playable test area. Approve each addition there before expanding it across the map. The editor and campaign work keep their place in the wider blueprint.

[Image 2](art/iso-valley.png) sets the look. The [seven video studies](valley-video-references.md) suggest behaviours and composition. The [approved terrain and lighting notes](isometric-phase-3b.md) define the starting point.

## Art direction for every phase

![Approved Norwegian river valley](art/iso-valley.png)

- Start reviews at golden hour. Keep dark spruce groups, pale birch bark, cool mossy rock, emerald shallows, warm timber and small pockets of amber light. Leave quiet ground between clusters of detail. Use the brightest whites for foam and combat cues.
- Preserve 64×32 source diamonds, 32×16 logical projection and a 16-pixel world grid. Test at default zoom. Keep painted texture stable during camera movement. Snap ripple displacement and tuft motion to art pixels.
- Preserve the approved shadow direction, cliff wrapping, stair slopes, moonlight transition and occluder fade. Use the existing clock, elevation and wind as shared inputs. Reflections follow the water plane. Shadows follow the sun.
- Compare the same framing at dawn, midday, golden hour and night. Check a still for composition and a moving pass for shimmer, sorting and readability. Dogs, footsteps, attack warnings, paths and stair edges must remain legible, including with optional effects disabled.

## 3D.0 — Establish the Safari baseline and recover headroom

See [first pass measurements and Safari comparison instructions](isometric-phase-3d0-results.md). Native Safari verification is still open.

**First implementation task.** Save the current visual baseline before changing the renderer. Reproduce the reported slowdown on the player's Safari setup and compare with the in-app browser. No cause has been established yet.

1. Serve the same production build in both browsers. Record hardware, browser version, refresh rate, power mode, viewport, device pixel ratio, backing buffer size, renderer and zoom. Test the actual window first, then compare matched pixel counts. Keep the tab foregrounded.
2. Add development-only timing and individual effect switches. Separate simulation, shadow projection, texture uploads, scenery tint updates and rendering where measurable. Track frame intervals, long frames, draw calls, active objects, allocations and memory over repeated scene visits. Treat CPU submission time separately from GPU time. Mark unavailable counters explicitly.
3. Warm each route for 10 seconds, then record three 60-second passes with matching starting conditions and inputs. Save median, 95th and 99th percentile frame times, frames over 33.3 ms, and the worst visible hitch. Check cold entry separately. Use a repeatable input trace or scripted camera path for comparisons.
4. Profile one change at a time. Start by isolating the per-frame receiver scans and canvas atlas uploads in `terrainShadows.ts`, then the scenery and particles in `valleyWeather.ts`, the tile layers in `isoView.ts` and the canvas dimensions in `view.ts`. These are candidates to measure. If uploads dominate, test reusing unchanged pages. If CPU work dominates, test spatial culling. If fill rate dominates, reduce the resolution of soft effects only.
5. Keep changes that improve repeated results without visible regressions. Preserve dynamic actors and wind when caching. Test pause, restart, resize and cabin return. Repeat an outdoor loop for five minutes to check sustained speed and memory growth.

### Proposed acceptance targets

Aim for **60 FPS** on the target Mac in Safari at normal zoom. A 60 Hz display allows 16.67 ms per frame. On a matched 60 Hz run, aim for p95 frame intervals at or below 18 ms, p99 at or below 33.3 ms and no recurring visible stalls. Report the actual refresh cadence alongside the numbers. These are proposed targets, not measured results.

Reserve roughly 3 ms of headroom for new effects where active frame work can be measured. Calculate the remaining allowance from the slower representative route after baseline fixes. Do not subtract display-synchronised frame intervals to estimate spare GPU time. If the baseline misses the target, address the measured bottleneck before enabling more effects by default. If the hardware cannot sustain it, document the best stable setting and review the tradeoff with the player.

| Repeatable route | What to exercise |
|---|---|
| `?map=iso&river=bridge` | Idle, cross both ways, pan past water and trees |
| `?map=iso&river=falls` | Upper pond, spray, lower pool and overlapping water effects |
| `?map=iso&terrace=1` | Walk both stair orientations, hold each preset, then Y for three accelerated cycles |
| `?map=iso&cabin=door&time=night` | Window light, repeated entry and exit, returning to the same clock state |
| `?map=iso` | Draw dogs through grass and across the bridge, swap characters and use abilities under load |

**Exit:** Keep a before-and-after report, frame captures, a reproducible Safari route, and a decision about the available budget. The current look must survive the first round.

## 3D.1 — Water that reads clearly at rest

Build one upper pond and the channel under the bridge. Use `river.ts` and the river art pipeline to distinguish deep water, sky-facing shallows, wet edges and dark undercut banks. Let submerged stones show through clear margins. Break up repetitive shoreline dashes. Keep rapids brighter and more broken than still water.

**Cost control:** Precompute depth and shoreline masks per connected water area at map load or during packing. Reuse atlas variants and existing glints. Avoid a new full-screen pass.

**Review:** Freeze animation. Can the player distinguish a walkable bank, a shallow-looking but blocked tile, the deck and deep water at midday and night? Check crossings in both directions and retain current collision.

## 3D.2 — Reflections and surface events

Start with a single spruce and one moving squad member. Reflect relative to each pool's elevation and clip to its connected water mask. Fade with distance, compress vertically and offset rows by whole pixels. Keep the bridge, banks and rocks in front. Break reflections up in faster currents and exclude falling water. Then add dogs and a shared ripple effect for falling leaves, occasional fish, rain and ice impacts that actually hit the surface.

**Cost control:** Cache static silhouettes, limit moving contributors to those near visible water and pool the rings. Compare a small water-only render target with prepainted static reflections. Skip all reflection work outside the visible water region. Reduce distortion and update rate before sacrificing shoreline art.

**Review:** Walk across the bridge at dawn and sunset. The reflection stays anchored while the shadow turns. No upper-pond reflection leaks into the pool below. Check a crowded crossing and verify that a ripple cannot be mistaken for a combat warning.

## 3D.3 — Grass that reacts to the squad and dogs

Test a narrow band of tall grass beside the stair path. Reuse the existing force and spring behaviour in `src/nature/grass.ts` and `forces.ts` with the placement rules in `valleyNature.ts`. Keep roots planted, move tips in stepped poses, compress foreground tufts and sort at the feet. Walking, sprinting, pursuing dogs and a sword sweep should leave different short-lived disturbances.

**Cost control:** Seed placement once. Batch visible patches by terrain row, update nearby or recovering tufts only, and let settled patches sleep. Keep decorative ground grass baked. Try pose frames before adding a custom shader.

**Review:** Run a dog chase up the stairs. No motion crosses a cliff level, no grass hides the bite cue, and the field settles after the chase. Compare dense grass with the same chase on the path.

## 3D.4 — Sunlight shaped by the canopy

Use the existing shadow clock and world heights to locate gaps between trees, cliffs and roofs. Start with one spruce gap above the stairs. Let the beam land in a soft pool of light. Wind carries cloud shade across the gap, dimming the shaft, ground highlight and airborne dust together. Keep fireflies independent of daylight dust.

**Cost control:** Test a cached, coarse canopy mask and a few direction samples first. Reuse current beams and motes. Update soft lighting less frequently than actors. Measure before considering per-pixel ray marching.

**Review:** Follow the gap through a complete cycle. Beams should disappear under dense cover and at night. Keep the approved cliff shadows unchanged. Check for visible jumps during the fast preview.

## 3D.5 — Cabin and local light

Extend the current window glow onto nearby grass, steps and timber with shaped pools that stop at wall corners. Let the hearth flicker touch the rug and the nearby side of the character. Preserve the cool corners and painted light already in the room. Check the roof fade from behind.

**Cost control:** Begin with painted spill masks and a small number of visible lights. Reuse textures. Introduce dynamic blockers only where a moving object makes the difference visible.

**Review:** At night, walk behind the cabin and enter with two characters. No light leaks through walls, obscures the prompt or remains outdoors after a scene change. The existing pause and return behaviour stays intact.

## 3D.6 — Weather with a visible aftermath

Script a clear → drizzle → shower → clearing sequence before adding random weather. Use a shared rain intensity, wind and slower-changing ground wetness. Layer short distant rain and longer near streaks. Let shelter suppress impacts, ground produce tiny splashes and water receive the rings from 3D.2. Darken paths and bridge planks gradually, then let them dry after sunlight returns. Reduce shafts and dust under heavy cloud.

**Cost control:** Batch rain, pool impacts, cap visible density and reuse the canopy and water masks. Disable outdoor rain work inside. Scale down foreground streaks, splash counts and cloud detail first.

**Review:** Repeat the bridge fight in heavy rain, climb to the falls and enter the cabin. Verify shelter, readable attacks, no horizontal rain rings on vertical rock, and a gradual return to the dry palette. Measure the combined load.

## 3D.7 — River reveal and final acceptance

Use Fawndell's visual idea of following one river through several heights. Compose the existing bridge, staggered pools, falls, dark spruce groups and low mist into a short optional camera reveal. End on a useful destination. Reuse the checkpoint cutscene and skip controls. Restore normal zoom, input and combat before play resumes.

**Cost control:** Keep mist in bounded patches, cull scenery along the camera route and check for first-use texture stalls. Preserve the route and visual hierarchy with atmospheric layers disabled.

**Review:** Run all five benchmark routes on Safari and the in-app browser, including the combined rain, combat and sunset case. Compare against the 3D.0 captures. Verify skipping, checkpoint restart and sustained play. Expand the kit only after the player approves the combined result.

## Decision at each phase

Build behind a development toggle. Compare the same route with the new layer off and on, then with all approved layers enabled. Record the change against both the previous phase and 3D.0. Keep gameplay, collision, player visibility, original art density and shadow direction consistent across quality settings. If a layer exceeds the remaining budget, simplify it or leave it optional. Run the production build and automated tests, then review gameplay with the player before advancing.

| Phase and build | Route / browser / pixel dimensions | Off → on p95 / p99 | Frames over 33.3 ms | Memory trend | Visual issue / decision |
|---|---|---|---|---|---|
| 3D.0 baseline | Pending | Pending | Pending | Pending | Pending |
