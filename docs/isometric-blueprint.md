# Isometric blueprint

The game is moving from straight top-down to 2D pixel isometric, for depth: visible cliff sides, terraces, bridges,
waterfalls and buildings with volume. It stays a 2D pixel-art game. The full plan, with the reasoning and the phases,
is the doc [Switching The Crazy Squad to isometric](https://claude.ai/artifact/G4FFibHNes6LuSsRgcReg4). This file is
the short version the code follows.

## Rules

1. **Simulate flat, draw isometric.** Everything has a world position (x, y on the ground in world px, `TILE` = 16 per
   tile; z its height). Movement, collision, combat, dogs and pathfinding work in the world. Only drawing projects:
   `screen x = x - y`, `screen y = (x + y) / 2 - z` (`project` in `src/world/iso.ts`).
2. **2:1 tiles.** A tile is a 32×16 diamond on screen; one height level (`STEP`) is 16 px.
3. **Heights are data.** Each tile has a whole-number level. Cliff sides are drawn from height differences. Walking
   crosses a tile edge only where both sides meet at the same height; ramps and stairs join two levels
   (`passable`, `surfaceZ`, `moveFeet`).
4. **Screen-relative controls.** Input turns 45° into the world (`screenToWorldDir`): up moves up the screen and the
   keyboard diagonals run along tile edges. Facing comes from the on-screen direction (`worldToScreenDir`).
5. **One draw-order number.** Flat level-0 ground is drawn first, unsorted. Everything standing is sorted by
   `sortKey(x, y, z)`: tile row (tile x + tile y) first, then height, then the exact spot. This holds because every
   static piece has a one-tile footprint; big objects are cut into one-tile slices.
6. **See-through.** A tall thing in front of the active character fades to 40%.

## Phase 2A–2D combat playtest

`?map=iso` runs the generated terrain from `src/world/isoTestLevel.ts` through `LevelScene`. The projected
sprite, occlusion and scenery live in `src/world/isoView.ts`. The hidden Arcade body moves in world pixels.
Each fixed step resolves its displacement in short increments with the active member's rectangular footprint.
Walking straight into a stair or bridge entrance helps line up the feet, from a tile away so the path bends gently.
On stairs everyone walks at the speed they had on the ground as seen on screen (`stairPace`), so slower in the world.
Stairs next to each other at the same height are one wide flight. Swaps require room for the new body.

Move with WASD or arrows. Shift sprints, 1–4 swap, J or Space attacks, and E uses the active special.
On a controller use the left stick, LT, LB/RB, A and X respectively. B toggles the projected footprint,
dog states, HP and gold detour waypoints.

| Slot | Attacks | Special |
|---|---|---|
| 1 Marcus | Slash combo, sprint thrust, hold and release for spin, L or pad Y for guard and timed deflect | Three drones |
| 2 Kristian | Wrench | Scrap mini-gun, steer with movement |
| 3 Christian | Punch, punch, kick | Slow motion and free sprint |
| 4 Jonas | Hold attack for bouncing ice balls | Deep freeze |

G toggles dog gunfire for practicing blocks and deflections. It starts off. Aimed shots use world-space
height to reach the target. Unassisted shots stay level. Shots cross water, stop at raised terrain and trunks,
and test actor height before damage. Small ice balls ricochet. Drone zaps and freeze bursts check the line
from the emitter. Swapping ends sustained abilities and starts their cooldown.

- Walk up toward the first stairway for a K9 guard. Retreat along the path to draw it down.
- Walk down-right toward the river for a Bruiser and K9 pair. Stand back from the bridge to watch them cross.
- Esc opens pause and restart. The bare test map does not save progress.

Dogs use hidden Arcade bodies and projected sprites. Isometric A* checks the edge between cells, including
both ways around diagonal corners. Shortcuts sweep the dog footprint. The eye ray can pass over water and
low edges, but bites and melee need continuous ground. Bite clearance is checked again during the lunge.
The pack allows two simultaneous melee windups or lunges, with at least 0.25 seconds between starts.
Only on-screen dogs can begin a bite. Dogs back off during recovery when closer than 18 world pixels.
To test crowd pressure, lure the guard down, retreat to the near riverbank and wait for the pair to cross.
The existing Tiled maps retain their top-down rules.

## Phase 2E — Terrace Trail

Follow the dirt trail to the first flag for a checkpoint and a camera reveal. Two deliberate presses of
attack, interact or pause skip the reveal. At the last staircase, switch to Marcus, press F (pad B) by the
cyan terminal and stand still until the hack finishes. Cross the second flag and enter the gold diamond.
There are three treats, including one across the river, and one healing pickup. Checkpoints retain collected
items, solved puzzles, active member, health and elapsed time. Play Again resets the run. This test map
does not write campaign progress. Generated objects live in `src/world/isoRun.ts`.

## Next

Phase 3B terrain shadows are approved. Phase 3C includes the east-bank cabin exterior and playable interior.
Use `?map=iso&cabin=1` for the quiet review start or approach from the bridge in the regular game.
The proposed [Phase 3D living valley plan](isometric-phase-3d-plan.md) starts with a Safari baseline and covers water, grass, lighting, weather and the river reveal. The level editor and campaign ports follow the isometric art kit.

## Isometric art direction

Phase 3A selected [Image 2](art/iso-valley.png). See the [Phase 3B playable crossing plan](isometric-phase-3b.md) for asset dimensions, layering and review.
