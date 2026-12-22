# The Crazy Squad — Valley reference notes

These are design options for review. The approved [Norwegian valley](art/iso-valley.png), 64×32 terrain art, four lighting studies and terrain-aware shadows remain the baseline. No implementation or performance targets are implied. Times below are elapsed within the supplied recordings. The clock in each heading identifies the file.

## What the clips show and how it could translate

### December 20 · 21.MP4 — Fawndell, Gower Games

**00:02–00:15** The camera travels up a winding river through bands of pink mist and long tree shadows. The cascade becomes a staircase of rock shelves, pools and smaller falls before the coast comes into view. Dark clustered pines make the bright broken edges of the cliffs legible. One continuous ribbon of water gives the eye a route even as the scale changes.

**For our valley** Use the existing checkpoint reveal to show where the river comes from. Start at the timber bridge, follow foam upstream, pause at a mossy spillway and finish on a recognizable destination. Frame the view with darker spruce groups, reserve pale rock for lit lips and keep mist low in the hollows. Return to normal gameplay zoom before combat. Keep the route readable with mist disabled.

### December 21 · 15-20-03 — SpriteCook, pond demonstration

**00:10–00:21** The comparison builds a pond in six passes. The deep centre and bright shallow rim establish shape. Reflected sky lightens the near side. Compressed tree silhouettes break up that bright patch. Damp shore marks, a darker far bank and occasional moving surface details finish it. The still shape already reads as water before the movement starts.

**For our valley** Review a frozen frame of the upper pond first. Preserve emerald shallows over visible stones and a dark strip beneath overhanging grass. Place short intermittent glints near exposed edges. Keep busy white marks for the falls. A pond can mirror a tree clearly while a rapid breaks it into fragments.

### December 21 · 15-25-48 — NOSTRA, rainfall

**00:14–00:30** The creator describes a fixed mesh with individually animated streaks in three depth bands. Long, fast drops pass close to the camera. Distant ones are shorter and slower. Wind sets the slant and intensity changes the number visible.

**00:31–00:46** Drops kick up tiny flecks on land and spread into rings on the river. Wetness builds after the shower starts and lingers as it clears. The example describes about 15 seconds of drying.

**For our valley** Start with a passing shower at the bridge. Use our wind direction for the drops and trees. Darken exposed dirt and timber gradually. Let the road stay damp when sunlight returns. Keep splashes off roofs and out of the cabin. Reserve the highest contrast for dog attack cues.

### December 21 · 15-27-20 — NOSTRA, sunlight through trees

**00:15–00:41** Object heights form a map of blockers. The example samples toward the sun in 32 steps, so openings in the canopy determine where shafts appear. Light follows the shadow clock and pools on the ground.

**00:42–00:59** Wind moves cloud gaps. Dust is most visible where a shaft outshines the surrounding haze. Most motes are tiny, with a few larger and faster ones nearby.

**For our valley** Keep the approved shadow direction. Make the space between two spruce crowns decide where a beam lands. Let a passing cloud soften the shaft, its ground highlight and the dust together. Check the same gap at dawn, noon and golden hour. Our current shafts rotate at placed positions in `src/world/valleyLight.ts` and `valleyWeather.ts`. The reference's step count is an example, not a target.

### December 21 · 15-30-27 — NOSTRA, local light

**00:10–00:33** A normal-map illustration is followed by a view of the window lights in isolation and the lit building. **00:35–00:54** The corridor shows light bounded by walls, followed by a flickering campfire. **00:58–01:04** Warm windows read clearly against the dim exterior. These observations use the on-screen breakdown because much of the recorded narration is silent.

**For our valley** Give each cabin window a small warm footprint on the ground outside its own wall. Stop light at the building corner. Make the hearth, rug and facing side of the player brighten together. Keep the far side of the room cool. The room art already includes painted light, so avoid doubling its brightest areas. Start with a painted spill shape before considering a general lighting system.

### December 21 · 15-32-59 — NOSTRA, interactive meadow

**00:10–00:29** Grass is placed ahead of time with a repeatable seed and grouped into visible bands. **00:29–00:48** Wind and actors both affect it. A short trail of displacement rocks back toward rest. The blade tips move farther than the roots, in whole art pixels. **00:49–01:05** Tufts in front compress and those behind stay behind the actor's feet.

**For our valley** Prototype a strip of tall grass beside the path. A sprint should leave a longer wake than a walk. A pursuing dog should make a separate, lower disturbance. A sword sweep could briefly part a wider arc. Keep body silhouettes and bite warnings readable. Reuse the force and spring behaviour in `src/nature/grass.ts` and `forces.ts` where practical. The iso meadow currently groups decorative tufts in `src/world/valleyNature.ts`. Account for elevation so a dog below a cliff cannot disturb grass above it.

### December 21 · 15-35-02 — NOSTRA, reflections

**00:05–00:29** Objects and characters are drawn upside down relative to individual bases into a separate image. Water bounds and distance limit the reflection. Wave motion displaces rows by integer pixels. **00:30–00:39** Leaves, fish and rain each disturb the surface.

**For our valley** Start with one spruce and one moving squad member at the upper pond. Mirror against the receiving water height, allowing for the bank's elevation. Clip to the connected pool and hide reflections behind the bridge deck, rocks and banks. Keep the upper pond separate from the lower river. Use the same ripple effect for a leaf, a rain impact and a missed ice ball, with different size and timing. Reflections stay tied to the viewer as sun shadows rotate.

## Suggested review order

1. **Pond and bridge.** Establish still-water depth, then add one moving reflection and one ripple. Review from both banks and across the waterfall height change.
2. **Meadow chase.** Run from the spruce to the stairs with a dog behind. Check motion, recovery and combat readability at normal zoom.
3. **Canopy and cabin.** Watch a cloud pass over the stairs, then visit the cabin at night. Look for light leaking through stone or timber.
4. **Passing shower.** Combine wind, selective light, wetness and water impacts. Check the moment after the rain stops.
5. **Scenic reveal.** Use the river to connect these places in a short camera move. Keep a skip option.

For the later Safari review, retain the current scene as a comparison and isolate effects individually. The recordings demonstrate visual goals and describe techniques in another engine. They provide no timing evidence for our Phaser build.
