# Phase 2 — Play a fight across two terraces

Proposed implementation plan for the [isometric blueprint](isometric-blueprint.md). The first milestone is a dog below a terrace that spots the player, takes the stairs and bites only once it can reach them. The player can fight back, retreat over the bridge and swap characters. The final milestone is the complete squad and normal run loop on the existing test terrain.

## Architecture

Keep one gameplay scene, `LevelScene`. Keep Test Yard and The Backyard playable throughout. Use the generated `isoTestLevel` as a bare development map without campaign saves. Keep the Phase 1 art. The PixelLab kit, Tiled conversion, campaign ports and atmosphere belong to later phases.

- **World.** Feet in world pixels are authoritative. Derive ground height with `surfaceZ`. Airborne objects own an absolute z. Preserve the fixed Arcade step, cooldowns and world distances.
- **View.** Give the scene a small projection interface for position, direction, depth and camera bounds. Top-down uses existing coordinates. Isometric uses the Phase 1 origin, `project`, `worldToScreenDir` and `sortKey`. Convert player movement with `screenToWorldDir` once at the input boundary. AI, knockback, attack arcs and aim stay in world coordinates.
- **Actors.** Keep hidden Arcade bodies in world space for the isometric run. Visible sprites follow their feet after physics. Animation, tint, visibility and shadows belong to the view. Gameplay reads the body foot, never the projected sprite. Keep a world aim vector separate from the animation direction.
- **Terrain.** Ask separate questions for walking, melee reach and visibility. A river blocks walking but can allow a shot. A dog can see a player it cannot bite.

## Implementation order

Each step should leave a runnable game. Run the affected tests, the full suite and the production build before merging each step.

### 1. Bring the test terrain into LevelScene

Extract terrain drawing, trees, waterfall, bounds and 40% occluder fading from `src/scenes/IsoScene.ts`. Supply grid, spawn, blockers and test entities from `src/world/isoTestLevel.ts`. Branch at map setup before the Tiled loader. Keep the original demo available for comparison until the replacement passes movement checks. Update `PreloadScene` so the generated map never requests a TMJ file.

**Check** — The same terraces render in the gameplay scene. The camera follows projected feet, stays inside projected bounds and keeps the HUD fixed. Test Yard and The Backyard still load.

### 2. Make movement reliable before adding enemies

Adapt `src/world/iso.ts` from a square demo footprint to the rectangular, bottom-centred feet used by Arcade. Use the same footprint checks for movement, swaps, spawns and restarts. Define thin static barriers along forbidden tile edges using `passable`, merge contiguous runs, and include trunks and solid props. Keep Arcade as the single movement integrator. Use swept checks or cap displacement per physics substep for fast moves. Never run the demo movement loop alongside Arcade.

Prototype one stair first. Verify Arcade separation at corners and stair entrances before building the full map. If thin barriers snag or allow tunnelling, resolve attempted body displacement against the grid in substeps instead of layering two terrain solvers.

**Check** — All four characters climb and descend, slide along water and cliffs, cross the bridge and swap safely beside walls. Sprint, dash and knockback cannot cross a forbidden edge. Compare keyboard and controller directions with Phase 1. Verify results at different render rates.

### 3. Complete the first fight

Extend `src/ai/path.ts` with an edge traversal check alongside tile occupancy. Use it in neighbour expansion, diagonal checks, direct pursuit and path smoothing. The existing free-target exception must never bypass a cliff. Include footprint clearance and dynamic blockers. In `src/dogs/dogAI.ts` and `LevelScene`, reject unreachable pack positions and avoid pushing into cliffs when no route exists. Replan when a door opens.

Add a terrain ray for sight using eye heights at each end. Check crossed terrain, including ramp slopes, plus blocking props. Use the same query for dog detection and player targeting. Gate bite windup and damage separately so crossing an edge during a windup is safe. Apply the same reach rule to Marcus's slash. Project the dog, telegraph and hit feedback.

**Check** — A dog sees the player across a ledge where the eye ray clears it, routes via stairs and lands a bite. Hide behind a higher terrace and verify loss of sight. Block the stairs and verify no through-cliff hits or endless running against the wall. Repeat with a pack on the bridge.

### 4. Bring across the full combat kit

Proposed gameplay defaults, subject to playtesting:

| Interaction | Rule |
|---|---|
| Melee, lunges and bites | Keep existing world reach and arc. Require a continuous reachable ground segment, including stairs. Reject cliff and water gaps. |
| Ice balls, minigun rounds and dog shots | Track launch height and vertical trajectory. Aim targeted shots at the target body, keep unaimed shots level. Sweep each step against terrain, props and actor height intervals. Resolve the earliest hit. |
| Drone and freeze burst | Check the line from the actual emitter or burst to each target to prevent damage through solid terrain. |
| Guard and deflection | Use world facing and incoming trajectory. Preserve impact height on reflection. |

Verify Marcus's combo, spin, dash, guard and drones, Kristian's wrench and minigun, Christian's punches and slow motion, and Jonas's ice and freeze. Separate visual hand and weapon offsets from world launch points. Project trails, shadows, indicators and impact effects. Split shared graphics batches where individual shots must sort on opposite sides of a cliff.

**Check** — Shoot uphill, downhill, across open water and into a cliff. A missed shot must not hit an actor simply because the sprites overlap. Check slow motion, hit freeze, knockouts and swaps mid-fight.

### 5. Finish the run loop and switch the shortcut

Add a pickup, checkpoint, puzzle barrier, camera trigger and exit to the generated fixture. Keep their interaction coordinates separate from display positions. Verify pause, squad down, restart, trigger skip and camera return. Restore the correct elevation from checkpoint feet. Confirm the bare map leaves campaign progress untouched.

Route `?map=iso` to `LevelScene`, remove the redundant demo scene and registration after parity, and update the blueprint and system map cards. Smoke-test `?map=test`, `?map=backyard` and normal title flow.

## Regression tests

- Pure grid tests for every stair orientation, diagonal corners, different feet sizes, water edges, large displacements and valid swaps.
- Path tests for direct pursuit versus stair detours, smoothing across a cliff, inaccessible destinations and an opened shortcut.
- Combat tests for ramp melee, a bite interrupted by leaving reach, terrain occlusion, projectile sweeps and a target above or below a shot.
- Manual Phaser checks for body/view alignment, stair seams, sorting, fading, camera, effects and restart cleanup. Use a debug overlay showing projected footprints, current z, dog routes and rays to diagnose failures.
