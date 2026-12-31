# Painterly Twilight in the editor and the game

The one living document for this work. It holds the rules, what is done, what is left, and the art that is missing. Source: `CRAZY-SQUAD-EDITOR.md` (Phases 5B to 5J) from Marcus and Codex, and Marcus' brief of 2026-12-23.

## The rules

- **Only Phase 5I art, Codex's water of 2026-12-25 ([below](#water)), and what is approved into the [art library](art-library.md),** in a Painterly Twilight level, in the **Squad 64** palette. People and dogs are drawn in **Squad 96**: the same 64 and 32 more (Marcus, 2026-12-28). **Phase 5J** is the picture to match.
- Ground is 32 × 16 px diamonds, characters and dogs keep their 32 × 32 px sprites, one art pixel is one world pixel, never smoothed.
- Valley, Summer and the first Twilight look stay as they are, for the levels built with them. Nothing of theirs is drawn in a Painterly level.
- Missing art is flagged, in the editor and in the list below. It is never replaced by older art, and no new art is made without Marcus' word.
- Never trade picture quality for speed without saying so.

## Roadmap

| Phase | Already there | To adapt | Missing |
|---|---|---|---|
| 1 Architecture | level files with formats, undo, updates to the apps | a look of its own (`painterly`), format 12 | one art registry for editor and game |
| 2 Terrain | brush, fill, undo, eyedropper | paint materials on tile corners | the 10,368 finished diamonds, water beside them |
| 3 Vegetation | placing, moving, sorting, fading, dogs' paths | several blockers a plant, real heights for sight and shots | the 36 plants, stones and details |
| 4 Nature brush | an older Plants brush | clumps, room beside paths | preview before applying, layers, locks, protected ground |
| 5 Height, water, structures | heights 0 to 7, stairs, bridges, falls, ripples, reflections | draw them with the 5I crossing sheet | shores for bends, see the list below |
| 6 Lighting | hour, mood, lamps, mist | presets, light on the ground and on all that stands on it | local effects that can be placed |
| 7 Moving world | sky clock, sun and moon, wind, weather | the same clock and wind drive the new look | shadows that follow cliffs, the Squad 64 colour pass |
| 8 Checks | Way button, findings that lead to the spot | more findings | views for depth, blockers, height and dogs' routes |
| 9 Demo level | the 5J river pass as a fixture | | the level itself |
| 10 Speed | plants out of view cost nothing | | measurements at 16, 32, 48 and 64 tiles |

## Status

Everything below was checked in the real editor and the real game in a headless browser, on 2026-12-23. "By hand" means driven with a mouse or keys by a script and looked at, not played by a person.

| Phase | State | Checked by |
|---|---|---|
| 1 Architecture | done | old levels are written exactly as before; format 12 is read back the same; tests |
| 2 Terrain | done | six materials painted, filled, erased and undone by hand; the picture is laid beside 5J |
| 3 Vegetation | done | plants placed by hand with rings and previews, nudged, undone; all 36 are inside their sheets and dogs' routes go round trunks, by test |
| 4 Nature brush | done | preview, plant, grow again, lock, protect, undo; tests that no way is closed |
| 5 Height, water, structures | done with the art there is | rivers all ways, falls of 1 and 2 steps, stairs and bridges both ways; see the missing art |
| 6 Lighting | done, and the light reaches everything since 2026-12-24 (below) | five skies side by side in the game, placed air moved and tuned in the editor |
| 7 Moving world | done | time passes and stops, plants sway and spring back, shadows turn with the sun |
| 8 Checks | done | faults made on purpose are found and shown |
| 9 Demo level | done | Twilight Crossing walked start to exit by a script with all four (health loss off), five dogs beaten, no errors |
| 10 Speed | measured in computer time | the editor holds 60 a second on a MacBook M1 (below); **not checked:** the game there, Safari and the in-app browser |

## How it fits together

- `src/world/painterly/pack.ts` is the only list of the art. Editor and game both read it.
- `src/world/painterly/stage.ts` draws land, water, plants, light and air with WebGL. The editor gives it a canvas of its own (`painterlyPicture.ts`), the game lets it draw between Phaser's sprites (`painterlyView.ts`), so the two can't drift apart.
- The Squad 64 colours are laid over the finished picture (`src/fx/squad64.ts`), before the menus and signs. **People and dogs are left out of it** and keep the colours they are drawn in: the 64 have no olive and few browns, so uniforms turned purple and fur pink. Whoever is drawn makes the picture a touch see-through there (`ALIVE` in `glsl.ts`), which is how the last step knows them. Someone who is mostly see-through, as when they blink after a hit, does go to the 64: the ground that shows through is still in its raw, greener colours. The light on them is one tint for the whole figure, so they stay flat and crisp. Taking the nearest of the 96 was tried too, and made faces green at night. There is no dither: its mesh came and went over the ground whenever the light or the weather changed. The ground changes colour in broad patches instead.
- The level file has format 12: `look: "painterly"`, `soil` (a digit per tile corner), `groves` (planted areas), and `keep` (protected ground). Older levels keep their format.
- The clock, weather and wind are the game's own (`valleyClock.ts`, `levelWeather.ts`, `wind.ts`). Nothing runs twice: a Painterly level never starts the older looks' light and shadows.

## Day and night

Until 2026-12-24 the hour only fell on the ground, as Phase 5 had it, so plants, houses and the squad looked the same at noon and at midnight. Marcus asked for a clear difference and a more immersive day.

- **Everything takes the light of the hour:** plants, houses, props, leaves, the squad and dogs. The art was painted in the light of Painterly Twilight, so at 20:30 it is left exactly as it was painted (`stand` in `presets.json` is 1, 1, 1 there). Every other hour is told from that.
- **Five skies to pick:** Dawn 06:30, Day 13:00, Evening 18:30 (golden, new), Twilight 20:30, Night 23:00. Stops marked `between` hold the day from morning to afternoon, and the night until 04:00.
- **By day dark colours open up** (`open`) instead of only getting multiplied, or trees painted at dusk would stay dark. Squad 64 has no greens, so day is a bright teal, not green.
- **The sun and the moon catch the edge** that is turned to them (`sun`).
- **The squad and dogs take less of it** and are never lost in the dark. In the game Phaser draws them, so they are tinted (`tintOn` in `moment.ts`); in the editor the shader does the same sum. Change both.
- **Lamps light what stands near them,** and what stands in front of a lamp stays darker. Close to a lamp its own colour takes over, so lamplight is amber and not white.
- **Windows, flames and lamps glow in the dark,** when they are painted in the bright yellows and oranges of Squad 64: on buildings, and on props named for their light. Those with no light of their own in the library get one where the picture shows it (`findGlows` in `glow.ts`). A light set by hand in the art library always goes first. "Lamps are lit: Never" turns all of it off.
- **Stars** show in the river and in puddles on a dry night.
- **Cost,** headless and without a graphics card, 960 × 540: day the same as before (40 ms a frame), night 50 against 42 with the same lamps, and 4 to 5 more for each lamp in view, until lamps were sorted by where they reach (next point).
- **Every lamp in view is lit** (Marcus, 2026-12-24; before, only the 16 nearest the middle). The ground is divided in cells of 32 × 16 px that lie still in the level, and a pixel only looks at the lamps that reach its cell (`lampMap.ts`), so no lamp goes on or off as the view moves. Where more than 48 meet in one cell the weakest are left out. Checks warns of that, and from 400 lamps in 650 × 450 px.

## Edges that face away

Land that drops away up the screen, to the north or the west, has its wall on the far side. The ground looks the same at every height, so five heights in one view could look like one flat field (Marcus, 2026-12-24).

- **Every such edge has a thin light rim on top and shade on the lower ground behind it,** at every hour, in the editor and the game. The rim is the ground's own colour, lighter. The shade has two steps.
- **The shade doesn't follow the sun.** The game's sun throws shadows towards the viewer, where a hidden edge gets none. Turned round it doesn't help either: a shadow has to be longer than 2 to show past the ledge, and the longest of the day is 1.8.
- **Tried and left out:** a colour for each height, which looked like another kind of ground.
- **Stairs climb north or west only, so a hidden edge never has any.** It always stops the squad, which is why it has to show.
- **Water behind a bank gets the shade too.** Cliffs, stairs and bridges keep their look.
- **Cost,** headless and without a graphics card, 960 × 540: 1 to 16% more time a frame, 7% on average. On a Mac (2026-12-25, MacBook with M1, 128 × 128 tiles, flat and hilly, two runs each) 60 frames a second at every zoom, as before. One run froze once for 0.2 s at 4×; it didn't come back in three more, and the cause is unknown. The game itself is not measured there. Only ground near such an edge looks for it.

## Fish

Marcus, 2026-12-28: "Maybe we should add some fish as well?" The rest here is Claude's choice.

- **Five kinds,** drawn by ChatGPT after Marcus' "ChatGPT should probably generate some different kinds of fish", in the art library as `fish-…`. `FISH` in `fish.ts` holds the ways of each:

  | Kind | Where | How it swims |
  |---|---|---|
  | Minnow | lakes and rivers | in shoals of three to seven |
  | Perch | still water only | two or three together, slowly, often at rest |
  | Trout | mostly rivers | alone, holds its place in the current, leaps |
  | Char | mostly lakes | alone or two together, leaps |
  | Pike | still water only, one at a time | lies nearly still, and shoots at minnows that come near every 12 to 30 s. They get away |

- **How many:** one for every eight tiles of water near the view, 16 at most, up to seven of them larger than minnows (a shoal may go over by a few). They come by themselves in every Painterly level, in all four kinds of water; nothing is placed or saved.
- **In a river** they face the current that `flow.ts` finds, and hold their place. In lakes they wander and turn before the bank.
- **They shoot off** from the squad (1.9 tiles, further when someone runs), from dogs and from ice that hits the water. Most of the larger ones then go down into the deep, and others come up elsewhere.
- **Now and then one leaps,** every 18 to 45 s if a trout or a char is in view: a splash and a ring where it leaves the water and where it falls back, and its reflection. A small ring every 5 to 10 s is now where a fish really is.
- **One picture for all ways.** Each kind has a picture from above and one from the side. The one from above is laid along a spine that bends, in strips of about 5 px, so a fish turns any way and beats its tail without more art; a leap uses the one from the side. All kinds are on one texture, and the graphics card turns the strips. Painting each fish px by px, as the first ones were, would have taken a few hundred rectangles for one fish.
- **They look sunk** because the picture from above gets a little of the water's blue when the texture is made. Seen through more than now, the light lines on the water turned purple.
- **Under the ice.** Water that Jonas has frozen over still counts as water to them. Each strip of a fish that is at or beside the ice is drawn under it, and none leap or make rings there.
- **Not built:** fish in the editor's own view and the older looks, catching them, a setting for how many, and swimming under bridges. The splash borrows the sound of a step on wet ground.
- **Cost,** headless, no graphics card, 960 × 540 beside a lake with 16 fish: 0.12 ms a frame at 40 × 40 and 0.14 ms at 512 × 512 (0.2 and 0.3 ms in 95 of 100 frames), against 0.2 ms for the first fish, which were painted px by px. 29 and 30 frames a second with fish against 31 and 27 without, which is within what runs of the same code differ by. Not measured on a Mac.

## Water

Marcus wants realistic water in the same palette, and to compare ways of making it (2026-12-25). There are four, and **View > Water** in the editor picks one, for the game on that computer too (`waterWay` in `river.ts`, or `?water=pure`, `clear`, `puddle` or `codex`). Levels don't store which. When he has chosen, the others can go.

### Pure water (what shows unless another is picked)

Marcus found the clear water "a bit messy" at night and asked for "clear and pure" water, with the clear one kept to go back to (2026-12-26). The same day he sent a video of a forest lake in another game as the look he wants: "clear and reflective while still being calm and romantic (nasjonalromantisk)". Pure water shares depth, ripples and mirror with clear water, and has its own colours in `glsl.ts` (`pure`).

- **A deep, clean blue** that lightens evenly to the shore. In lakes and ponds the round stones of the river show only faintly, in the shallows.
- **Rivers run** (`flow.ts`, 2026-12-28). Marcus sent two videos of another developer's river as the look he wants, and perhaps for larger pools too: round stones on the bed, paler water at the banks, sunlight on the bed, and short white streaks and sparks that ride on the current.
  - **Which way** (`flowOf`, 2026-12-30): the water is followed from where it comes in to where it goes out. It comes in at the edge of the level, at the far end of a slim arm (a spring), under falls and out of lakes with a way out. It leaves over the edge where that is lowest, or gathers where the lowest water is widest. Nobody draws it, and nobody can turn it round yet.
  - **River, pool or lake is one rule:** as much water has to pass everywhere. So each cut from bank to bank has a speed, the water that comes divided by how wide it is there. A pool slows the river, a lake spends it some tiles from the mouth and gathers it again at the way out, a narrow place gives white water, an island parts it, and what lies aside is a bay and still. Before, whatever was seven tiles wide was a lake and the current stopped dead there. Marcus asked for work on how it tells river, lake and pond apart and on how they meet; what he had seen he didn't say.
  - **How it is drawn:** the ways are one small picture with a px for each tile. The shader turns the current one of sixteen fixed ways and blends two where a river bends, so nothing stretches or jumps as time goes. The stones are drawn once, into the noise picture that was there already.
  - **It costs** 46 to 55 ms to find the ways at 512 × 512 with 80,000 tiles of water, spread out at about 2 ms a frame, and only when water is changed. Until it is done, rivers run as they did. In the game, 960 × 540 without a graphics card and with a wide river across the view: 29 frames a second, 32 before. Not measured on a Mac.
- **Every water knows what it is** (`waters.ts`, 2026-12-28). Marcus saw a small pond move like a river in still weather, and wants each water to look by its place, height, size and more. The goal: one look at a water tells what kind it is, two are never quite the same, and the builder sets nothing. The best way was to work it out once from the land, when water is changed, and hand the shader four numbers for each tile. A setting for each water would be work for the builder, and working it out in the shader would cost every frame.
  - **River or not** (`springs`): an arm of water has to be longer than it is wide to bring water, and the less it has to come from and to go to, the more so. With nowhere to come from or go to, it runs only when it is ten times as long as wide. Of 264 ponds and lakes inside 240 random levels none runs.
  - **How fast:** steeper and narrower is faster. A steep river has white water also when it is dry, and a flat, broad one is lazy. Small streams swell more in rain than broad rivers.
  - **How open:** by size and height, less where the land round it stands higher. The wind ruffles a lake and hardly touches a sheltered pond. In still weather a pond is a mirror.
  - **How deep:** size, cliffs beside it and rocky banks. A deep one darkens close to the shore, a shallow one shows its stones.
  - **How cold:** high up and on rock it is a clear, pale blue, in the woods a dark tarn.
  - **A character of its own:** depth and colour vary a little with where in the level it lies. Everybody who opens the level sees the same, and it stays while someone paints. Size and depth change little by little where a river meets a lake.
  - **It sounds like it too:** a pond only laps, a river is heard by how fast it runs (`runs` in `levelSound.ts`).
  - **It costs** 189 to 262 ms for 80,000 tiles of lakes at 512 × 512 and 308 to 454 ms for 62,000 tiles of rivers, spread out over frames and only when water is changed (92 to 136 and 188 to 208 before it followed the water). In the game, 960 × 540 without a graphics card, about 5% fewer frames a second than before that: 21 and 22 against 23 and 23 in clear weather, where more of the water runs. Not measured on a Mac.
- **The sky is in it.** Marcus: "The water should reflect the sky, or at least adapt its color to the weather." It takes the colour overhead at that hour (`skies` in `sky.ts`) and shows clouds that drift with the wind: white by day, rose and gold at dawn and in the evening, stars on a clear night. `uCover`, how much of the sky clouds cover, evens it out and makes it paler. It was grey at first, and Marcus showed it beside a puddle: murky against clean blue. So under clouds it leans on the same sky colour as the puddles. It follows showers as they come and go.
- **Waterfalls belong to the river** (2026-12-28). Marcus wanted them to "fit with the style" and look "less flat and boring": they were one picture of stripes on every tile. The shader now draws them: threads and folds that stretch as the water gathers speed, a glassy edge where it rolls over, ragged sides that show the cliff, and foam at the foot that breaks up as the river takes it. Each piece knows its sides, its foot and how much falls above it (`phase` in `slabs.ts`), so a fall of any width and height is one body of water. Where they land is the fourth number of the picture in `flow.ts`. A view full of falls costs about 5% of the frames a second without a graphics card. Not measured on a Mac.
- **Rivers follow the weather** (2026-12-28). Marcus wants the river "weather aware like other parts of the game". Rain raises it (`swollen` in `levelWeather.ts`, from what the rain has left, as the puddles): it runs up to twice as fast, tears up in white water, hides its stones, falls heavier and sounds half as loud again. A shower that comes by itself has it at its highest as the rain ends, and it sinks over the next half minute or more. Drizzle hardly moves it. A strong wind drives dark patches with thin pale strokes over rivers and lakes alike and breaks up what they mirror; in a breeze they lie as calm as before. `stage.ts` counts how long the river has run (`uRiver`), so it never jumps as its speed changes. No cost that could be measured, in dry weather or in heavy rain, without a graphics card.
- **It isn't held to the 64 colours.** Its shades lie between them, because steps showed as patches and hard bands. Everything else still goes to the nearest of the 64. The shader leaves a mark in the lowest bits of the colour (`LEFT`), and `squad64` lets what has it through, in the game and the editor alike.
- **Reflections are the main thing:** whole trees in their own colours and light, a little darker than what stands on the shore. They were dark shapes at first, and Marcus saw "just shadows, not reflections". Each px is a mean of nine that leans on its middle, so leaves and bark can be made out but the dots that plants are painted with don't speckle the water.
- **The water is never brighter than the land around it.** Otherwise whatever it mirrors looks like a shadow. Lamps and moonlight brighten the water and its reflections alike. Rows sway by at most 1 px.
- **A few long, thin lines of light** that drift slowly and stay faint.
- **Rain** makes the reflections fainter, with the puddles' small rings.
- **Kept:** thin rings, floating leaves, lamps, lit windows and fireflies in the water, and a third as many drifting lights.
- **Cost,** headless and without a graphics card, 960 × 540: 25 frames a second in the game against 23 for clear water and 33 for the puddles', and in the editor at 512 × 512 between 23 and 30 against 23 to 26 and 28 to 33. Not measured on a Mac.

### Clear water

He asked for "clear, clean water, with a magical feel, reflections and realistic ripples" that adapts to the weather, and where leaves and other things can land.

- **Ripples are real waves** (`waves.ts`). The graphics card keeps a sheet with a number for each 2 px of the water in view: how high it stands. Thirty times a second every number follows its neighbours. So rings cross each other, slow down where it is shallow and turn back from the shore, without a rule for any of it. Only pieces of 8 × 8 tiles with water in them and near the view are moved, and nothing is ever read back.
- **It must look painted, not simulated.** Marcus' verdict on the first version was "nice work", but "too much like a simulation"; he picked a picture of it on a still evening as the look he wants (2026-12-25). So however hard the water is hit, a ring stays a thin faint line that soon fades, waves have no bright crests or dark sides, and colours lie in flat patches. Check new things against a still evening.
- **What makes them** (`ripples.ts`): the foot of a waterfall, fish, leaves, and ice that is shot into the water. Anything new calls `land`.
- **The bed shows through:** sand and stones, drawn by the shader. Red goes first, so it turns turquoise and then deep blue. Waves bend the bed and what is mirrored, and gather sunlight on the bed in a slow net.
- **It mirrors** the sky, what stands near, stars, lamps, lit windows, fireflies and leaves in the air.
- **The magic is quiet:** at night the water glows where it is moved, and at any hour a few small lights drift in it. Nothing jumps or flickers.
- **Weather:** rain draws small rings, as on the puddles, and dulls the reflections, wind draws a few thin strokes where a gust passes, clouds take the net of sunlight away, and the sky's colour is that of the hour.
- **Leaves float** (`leaves.ts`): they drift before the wind, are pushed away by what lands beside them, come to rest at the shore and go under after 22 s.
- **Not there yet:** rivers flow only in pure water, cliffs and bridges are not mirrored, and nobody wades in it. Without half-float textures there are no real ripples, and rain has the puddles' rings.
- **Cost,** headless and without a graphics card, 960 × 540 over the most water of a River valley, against the puddles' water, still and moving: 41 and 40 frames a second against 43 and 44 at 40 × 40, 25 and 31 against 35 and 42 at 512 × 512, where water fills the view. The script's share is about 0.2 ms a frame. The calmer version draws as fast as that first one did: 27 against 27 frames a second in the game in clear weather, 21 against 21 in heavy rain, and 39 and 26 for the puddles' water. The sheet rests when nothing has hit it for 8 s. Not measured on a Mac.

### As the puddles are

- **Lakes and rivers go through the puddles' part of the shader** (`glsl.ts`): the sky with its clouds, everything that stands near upside down, rings, stars and lamps.
- **`shores.ts` says how far each spot is from the shore,** softened so that shores bend instead of following the tiles. The numbers lie in the puddles' map: no puddle comes near a river, so they never meet. Water one tile wide keeps nearly its whole tile.
- **Close to the shore the bed shows through,** the ground painted under the water. Further out it turns turquoise and then deep blue.
- **What moves is slow:** a swell that drifts and bends the reflections, more in wind, and a small wave along the shore. No glints, which looked restless on puddles.
- **It doesn't flow** down a river yet. Cliffs and bridges are not mirrored.
- **Cost,** headless and without a graphics card, 960 × 540 over the most water of a River valley, two runs each, against Codex's tiles: 45 to 48 frames a second and 45 to 48 at 40 × 40, 38 to 48 and 38 to 46 at 512 × 512. The shores of a square of land take 2 to 3 ms, once, when it comes into view or its land changes. Not measured on a Mac.

### With Codex's tiles

They took the place of Phase 5I's river, which was hard to tell from grass.

- **The art** is in `art/codex/twilight-water/`: 81 tiles, one for each way the four corners of a tile can be deep, shallow or bank. `node art/packWater.mjs` packs it into `public/assets/iso/painterly/water.png`.
- **Depth comes by itself.** A corner that touches land is bank, the next ones out are shallow, the rest are deep (`river.ts`). So water has to be four tiles wide to be deep in the middle. Nothing is stored in the level, and every older level gets it.
- **The level's own ground runs up to the stone edge.** The moss Codex painted on the bank is left out by its mask, because it is lighter than our grass and doesn't fit trails or rock.
- **Water one tile wide is put together** from Codex's straight banks, moved closer. The corner tiles have no picture for it.
- **Flecks and ripples come and go in slow patches** (`glsl.ts`). They are Codex's pixels. Every tile has the same ones, so all at once they showed as a grid.
- **It doesn't flow.** The art is one still picture. Reflections, rings, stars and lamplight are as before, but no longer on the stone edge.
- **Cost,** headless and without a graphics card, 960 × 540 over the most water of a River valley, two runs each: 48 to 49 frames a second before and 47 to 48 now at 40 × 40, 45 to 47 before and 45 to 46 now at 512 × 512. Not measured on a Mac.

## Rain and puddles

- **The rain follows the weather.** A drizzle has few, short, slow drops and small puddles. Rain has long drops at three depths and full puddles. Wind slants the drops, and strong wind drives them in sheets. Drops near a lamp catch its light.
- **Puddles start in the lowest spots and spread from there** (`puddles.ts`). In changing weather they fill during a shower and shrink for longer than the ground stays wet.
- **Water mirrors** the sky of the hour with drifting clouds, plants, the squad and dogs, and lamps as a long smear. Wind breaks the picture up. Rivers mirror lamps too. In dry weather a few thin lines of light grow and fade on a puddle; in rain there are none, because they looked restless (Marcus, 2026-12-23).
- **Every falling drop has a spot of the level it falls to**, and ends there in a small splash (`streaks` in `rain.ts`, all looks). The rain passes by with the ground when the squad walks, and doesn't lie over the screen like a filter (Marcus, 2026-12-24). How many drops there are goes by how much of the level is in view, so the rain is as thick at every zoom. Snow does the same.
- **The ground answers:** rings on water, a small leap on the ground. Feet in a puddle make rings and spray. Rings start each row elsewhere, so they never stand in a grid.
- Cliffs and bridges are not mirrored. Puddles are for the eye only: nobody slows down or slips.

## Snow

Marcus, 2026-12-31: "I want an updated snow feature, with a lot of different ways to control it", and "add the snow procedurally like you did in the old version, so chatgpt dont have to generate anything new". All of it is made by code.

- **Three ways to say how much** (Land, Snow): a slider for the whole level, the height it starts at, and a brush for a dusting, snow or deep snow, or for a spot that always stays bare. What is painted wins over the rest. `cover.ts` has the numbers, for the shader and for feet.
- **Where it settles:** high land turns white first, the ground under trees last, and steep land and cliff faces hardly at all. Cliffs get a cap with an uneven lower edge. Blades of grass catch the first flakes. The edges are broad and ragged, never a grid.
- **On trees, rocks, houses and props** (`coat.ts`): worked out once from the pictures themselves, one number for each px that says how early it turns white. So any amount of snow is one look-up, no picture is made twice, and new art gets snow without anyone doing anything.
- **It follows the light.** Snow gives back all colours, so it takes less of the hour's tint than the ground does.
- **Where snow lies it snows instead of raining,** and nothing gets wet. With a snow line it rains in the valley and snows on the mountain, by where the squad stands.
- **Footprints** (`tracks.ts`): the squad and the dogs leave them, and a furrow in deep snow. They stay, and fresh snow fills them in a little over a minute. Jonas' deep freeze lays new snow.
- **Drifts:** the wind piles snow up on the side it blows towards, beside whatever stands on the ground and stops it, and covers the side it comes from on trees and rocks. A slider says how much, and it blows the way the leaves do. Drifts are drawn as soft spots into the same small picture as the shade of the crowns, so the ground reads them with a look-up it already made.
- **It melts round lamps and fires,** at any hour, by how far they shine. Lamps that the level has turned off melt nothing.
- **It can build up while it snows** (off unless chosen): the game begins without it, all of it lies there after 75 s of hard snowfall, and it takes nearly seven minutes to melt. Rain takes it in one. The editor always shows all of it.
- **A blizzard** (Weather, Blizzard) is a storm where one sees clearly only near the squad. The rest is a thick white that moves with the wind. Where no snow lies it is a rain storm.
- **Bridges and stairs keep their lines** (`builtSnow` in `glsl.ts`, `BUILT` in `slabs.ts`): rails carry a line of snow on top, planks show through it, a deck ends in bare wood above the water, and on stairs it lies on the treads only.
- **Deep snow slows everyone,** squad and dogs, by up to 42 % (`WADE` in `tracks.ts`), and only where nobody has trodden. So the first one makes a path, and going back along it is quick. "Deep" on the brush is as slow as it gets; from the slider it starts at about 70 %.
- **Jonas is stronger in deep snow:** his deep freeze reaches twice as far, and what his ice balls hit stays slow for twice as long (`ICE` in `shots.ts`).
- **Dogs follow footprints.** One that comes across the squad's trail, awake and not after anyone, walks along it to where it is freshest, and one that lost sight of the squad goes on by it. Bare ground, ice and new snow end a trail. The last 300 to 600 prints count.
- **Ice** (`ice.ts`): a switch freezes all ponds and rivers, and the brush paints firm ice, thin ice or open water on them. Thin ice is dark and full of cracks. It carries someone for 0.9 s in all and never mends, so one crosses it by walking on. When it breaks, the squad climbs out where they last stood safely, with 15 less health, and a dog on it is out of the fight. Only a dog that is after someone wears the ice down: a calm patrol steps carefully. Jonas' deep freeze closes the hole again, with firm ice. Waterfalls keep running, and fish keep to open water. How a tile is frozen is kept in `IsoTile.snow`, as no water has snow.
- A level only gets snow when its builder chooses it, so it is not in "Bring this level up to date".
- **Cost,** headless and without a graphics card, 1280 × 720, ms a frame (standing / walking): at 40 × 40 it was 32 / 44 before, 34 / 45 now without snow and 34 / 49 in snowfall. At 512 × 512 it was 51 / 52, 52 / 54 and 54 / 54. The script's share is the same with and without snow. Pulling the slider takes 2 ms a picture at 40 × 40 and 5 at 512 × 512, and painting snow is as fast as painting ground. Not measured on a Mac.

## Leaves in the wind

- **The old system is back** (Marcus, 2026-12-24): leaves come off the crowns, swing down and drift with the wind, as in the first levels (`src/nature/leafFall.ts`). `leaves.ts` does it for this look, in the editor and the game.
- **Who sheds:** an old oak most, then birches, then bushes. Needles hardly fall. Trees and bushes from the art library shed by their size, unless their name or words say pine, spruce, dead and the like, or they don't sway.
- **They land on what is really there:** the ground below a cliff, or water, where they make a ring. They go behind and in front of things, and lie under whoever walks. After about five seconds they are gone.
- **None, some or many** is set for the whole level, in Weather. Strong wind brings more and carries them further.
- **A leaf has the colour of the tree it fell from** (Marcus, 2026-12-24), taken from the very spot in the picture where it came off. That goes for the art library too. Bark is told apart by being the colour of the trunk.
- "Some" is the usual: Claude's choice, not confirmed. No new art: a leaf is a few pixels drawn by code.
- **Cost in the editor,** headless, Twilight Crossing: 1.6 ms a frame without leaves, 1.6 with 35 of them, 2.2 with 134. There are never more than 200.

## Birds

Marcus, 2026-12-28: "add birds into the game, and bird sounds corresponding to birds nearby. Exactly how that interaction happens is up to you!" The rest here is Claude's choice.

- **Four kinds** (`birds.ts`): robin, blackbird and crow by day, the blackbird a little longer into the evening, and one owl when it gets dark. At most nine are near the view. They come by themselves in every Painterly level; nothing is placed or saved.
- **They sit** on the tops of trees, bushes, stones and houses, and on open ground, where they hop and peck. What they sit on carries them as the wind moves it, and breaking it sends them up.
- **Each sings from where it is,** one at a time, and sometimes another of its kind answers. The far-off birdsong is turned down by up to 65 % while they are near.
- **They warn of dogs.** As a dog or an ambush comes near (`hush` in `src/audio/mood.ts`, from 17 tiles; dogs see 9) they fall silent, one cries out, and they fly off away from it, not all at the same moment. They come back one by one when it is calm. In places with dogs all round there are therefore no birds.
- **The squad** only makes a bird move to another place: from 2.6 tiles on the ground, 1.1 in a tree, and nearly twice that when running. Nobody cries out, so it can't be mistaken for a warning.
- **Rain and storm** keep them away.
- **The pictures** come from the art library: `bird-robin`, `bird-blackbird`, `bird-crow` and `bird-owl`, eight poses of one size side by side in the order of `POSE`. Marcus made them with ChatGPT on 2026-12-28. A new drawing with the same id takes over by itself.
- **Not built:** birds in the editor's own view, the older looks, a setting for how many, their reflection in water, and birds on water.
- **Cost,** headless, no graphics card, walking for 8 s with 7 birds on average: at most 0.1 ms in 95 of 100 frames and 1.4 ms at worst, the same at 40 × 40 and 512 × 512 (143,000 things). Not measured on a Mac.

## Storms

Marcus and Christian, 2026-12-26: "When there's a storm the wind should really get the world going." Before, a tree's top moved 2 px at most in any wind.

- **The wind itself** (`storm` in `src/nature/weather.ts`, all looks): it holds, so nothing leans back against it (`windHold`), and its waves and gusts run 2.4 times as fast (`windRush`).
- **Plants bend as far as the wind says** (`leanOf` in `poses.ts`). A tree leans about 10 px in a storm and 25 or more in a gust, and shakes. Grass lies nearly flat. A breeze looks as it did. The stage cuts what is taller than 26 px in three pieces that lean, so every row still moves by whole px. The shadow and the mirror image bend too.
- **Leaves are torn off and fly past,** and those on the ground are lifted again. "None" is still none. Smoke and sparks lie down, and rain falls flatter.
- **Gusts show as thin, pale lines** that race over the level (`gusts.ts`), only in a storm. They belong to a place in the level, not to the screen.
- **Gusts are heard** in the game: the sound of the wind rises and falls with them.
- The editor paints the level 20 times a second in a storm instead of 10, or it looks jerky.
- Claude's choices, not confirmed: how far things bend, and the lines. Not built: thunder and lightning, and wind that pushes the squad.
- **Speed:** bending as it is drawn was chosen over more drawn poses, which would have made the sheet of pictures several times larger. That sheet now has one picture of each plant instead of seven. Script work a frame without a graphics card, median and slowest 5 in 100, one or two runs: in the game at 512 × 512, storm and heavy rain, 3.3 / 4.4 before and 4.0 / 5.4 after; in a breeze 2.8 / 3.5 before and 2.5 / 3.2 after. The editor at 512 × 512 in thick forest at 1×: 58 pictures a second before, 56 after. Not measured on a Mac.

## Choices Claude made

Marcus has not confirmed these.

- New levels are Painterly Twilight, at 20:30, with time still and a clear sky.
- A Painterly level can't be switched to an older look. An older level gets "Make a Painterly Twilight copy", which leaves the original as it is and tells what it left out.
- Painting ground on water makes it land when the stroke starts on water. Water can give its banks wet ground.
- One thing stands on a tile. Small plants make room for bigger things.
- Growing an area again leaves plants that are locked. A plant moved or flipped by hand no longer belongs to its area.
- The nature brush keeps clear of the start, exits, checkpoints, stairs, bridges, dogs and puzzles, and leaves out trees that would close a way.
- Both rails of a bridge are drawn. In 5J only one shows.
- How bright and dark each hour is, the golden evening, and that painted windows shine by themselves.
- Where puddles lie, how large they get and the colours of the sky in them. All of it is drawn by code, in Squad 64 colours, with no new art.
- No tall grass or cabins in this look until there is art for them.

## Missing art, for Codex

Same rules as Phase 5I: Squad 64 colours, 32 × 16 diamonds, one step is 16 px high. Nothing here is replaced by older environment art. "Now" is what a level shows until then; Checks in the editor counts the turned pieces.

| Needed | Now |
|---|---|
| Water that flows: a few pictures in a row of the water tiles, for rivers | still water with slow flecks |
| Water one tile wide: straight, bends, ends, crossings, a pond of one tile | Codex's straight banks, moved closer by code |
| Two or three more pictures of plain deep and plain shallow water | the same one, mirrored on half the tiles |
| Falls facing east; a lip on top and a foot below | the south fall, mirrored; code-drawn mist |
| Stairs climbing north | the west stairs, mirrored |
| A bridge running north to south, and bridge ends | the 5I bridge, mirrored |
| Cabin and other buildings, with insides | can't be placed |
| Tall grass | can't be painted |
| Lantern, campfire | shared art, in Squad 64 colours |
| Terminal, machine, valve, gate | shared code-drawn shapes |
| Cracked wall, rubble, treat chest | shared code-drawn shapes on 5I cliffs |
| Treats, power-ups, checkpoint flag, exit marker | shared art |

## Speed

Milliseconds of work on the processor for one frame, median and slowest 5 in 100, headless Chromium. The time on a graphics card is not in it. 60 frames a second leaves 16.7 ms.

**The game**

| Level | Rules | Drawing |
|---|---|---|
| 16 × 16 | 0.8 / 1.2 | 0.8 / 1.4 |
| 32 × 32 | 1.1 / 1.5 | 1.3 / 2.1 |
| 48 × 48 | 1.0 / 1.7 | 1.3 / 2.4 |
| 64 × 64 | 1.0 / 1.7 | 1.2 / 2.6 |
| Twilight Crossing, 40 × 40 | 1.1 / 1.6 | 1.1 / 1.7 |
| 128 × 128, 6850 plants (2026-12-24, both columns together) | 3.2 / 6.2 | the same run at 64 × 64: 2.5 / 5.4 |
| Twilight Clearing, the older look | 8.1 / 11 | 9.1 / 15 |

**The editor**, at 1440 × 900, before and after the browser stopped copying the picture (it now lies behind the tools)

| Level | Standing still, before | after | Painting | Nature brush |
|---|---|---|---|---|
| 16 × 16 | 47 / 55 | 0.9 / 1.2 | 1.0 / 3.0 | 1.2 / 2.8 |
| 32 × 32 | 104 / 113 | 1.4 / 2.0 | 2.9 / 17 | 3.6 / 18 |
| 48 × 48 | 137 / 153 | 2.2 / 2.7 | 4.8 / 31 | 5.8 / 28 |
| 64 × 64 | 147 / 188 | 2.4 / 3.7 | 6.4 / 40 | 8.1 / 37 |

**Gigantic levels** (2026-12-24, after work was made to follow what is in view; game figures are standing / slowest 5 in 100 and walking the same way)

| Level | Game, dry | Game, heavy rain, storm wind, many leaves |
|---|---|---|
| 64 × 64 | 3.2 / 4.4, 2.9 / 4.1 | 4.5 / 5.9, 4.0 / 5.2 |
| 128 × 128 | 3.0 / 3.6, 3.0 / 4.1 | 4.3 / 5.6, 4.5 / 6.3 |
| 512 × 512, 109,718 things | 3.4 / 4.2, 3.5 / 4.5 | 5.2 / 7.0, 5.1 / 7.5 |

| Editor | Moving the view | Painting | Nature brush |
|---|---|---|---|
| 64 × 64 | 3.9 / 7.9 | 0.4 / 6.3 | 0.5 / 6.0 |
| 512 × 512, 109,718 things | 5.2 / 20 | 3.3 / 20 | 3.3 / 28 |

A 512 × 512 level opens in about a second and a half and takes about a tenth of a second to save, a moment after the last stroke. Seen whole, its squares take some seconds to fill in, with 40 to 55 ms a frame here meanwhile. Most of that is copying the picture back without a graphics card.

The "before" in the table above is worse here than on a Mac, because this machine draws without a graphics card. On the biggest levels one frame in twenty takes about two frames' time while painting. Opening Checks on 64 × 64 takes about a tenth of a second, once.

What makes it quick: the land lies on the graphics card in squares of 32 × 32 tiles and a square is sent again only when it changes, only what is in view is drawn, drops and fireflies are worked out from the time instead of kept in lists, and shadows are part of the same pass as the light.

**Moving about in the editor, on a Mac** (2026-12-24, `npm run speed` in `desktop/`, MacBook with M1 and 8 GB, window 1440 × 870 at two px a point, 60 frames a second at most, one run each). Milliseconds while the view moves: work on the processor and on the graphics card, median.

| Level and zoom | Before, processor | Before, graphics card | After, processor | After, graphics card |
|---|---|---|---|---|
| 128 × 128, 0.3× | 3.8, slowest 40.4 | 0.2 | 0.5 | 2.0 |
| 128 × 128, 0.5× | 4.0 | 4.7 | 0.5 | 2.0 |
| 128 × 128, 6× | 0.5 | 1.4 | 0.3 | 0.4 |
| 512 × 512, 0.3× | 4.1 | 0.2 | 0.6 | 2.2 |
| 512 × 512, 0.5× | 4.3 | 5.5 | 0.5 | 2.5 |
| 512 × 512, 6× | 0.7 | 1.4 | 0.4 | 0.4 |

Before, the smallest zoom held 47 frames a second just after opening, with one frame of 116 ms, and an earlier run stood still for 0.7 to 0.9 seconds there. After, every zoom on both levels held 60 and no frame took over 18 ms. At 0.3× the old picture was laid on by the browser, which the script can't time, so the two graphics card figures there can't be compared. Close up both versions held 60, so what felt slow there was the way swipes and arrow keys moved, not the drawing.

**Heights in View, on a Mac** (2026-12-25, the same MacBook, on battery, `npm run speed -- --sizes=512 --over=height`, hills everywhere, 115,521 things; one run before, two after that agree). Frames a second. Every colour, line and number used to be drawn again for every picture. Now they are drawn once, in squares that are kept.

| | Before | After |
|---|---|---|
| Moving at 0.3× | 1 | 60 |
| Moving at 0.5× | 14 | 60 |
| Moving at 1× | 59 | 60 |
| Moving at 2× and closer | 60 | 60 |
| Zooming out and in | 16 | 60 |
| The whole level, the first second and a half after Fit | not measured | 42 |
| Moving there | not measured | 59 to 60 |

The processor draws the squares, not the graphics card: with thousands of small shapes sent to the card, the editor once stood still for most of a second, in one run of three.

**Building in the editor, on a Mac** (2026-12-25, the same MacBook, on battery, `npx electron review/mac.mjs way land copy random` in `desktop/`, one run before and one after). These went through the whole level in a frame or a stroke, and now look only at what is near or in view. Thick forest, but Highlands for the first two at 512.

| | 128 before | 128 after | 512 before | 512 after |
|---|---|---|---|---|
| Where the squad can walk, moving at 0.3×, a second | 2 | 60 | 0 | 60 |
| What blocks, moving at 0.5×, a second | 60 | 60 | 1 | 59 |
| 24 × 24 copied tiles in the hand, ms for each tile moved | 615 | 17 to 23 | 11,600 | 20 to 69 |
| 100 things duplicated, ms | 318 | 56 | 5,391 | 123 |
| Everything chosen, ms a picture | 125 to 202 | 17 to 35 | 2,199 to 2,820 | 13 to 25 |
| Painting water, 5 wide, 0.5× and 2×, a second | 31 and 36 | 59 and 57 | 2 and 4 | 27 and 34 |
| Four random landscapes, s | 1.2 | 1.1 | 7.8 | 6.3 |

Left then at 512 × 512: strokes at 27 to 56 a second, a stop of about 0.1 s when it saved, and 13 a second in the first second after a hilly level opened. The same day a stroke began to say which land it touched, and saving went a little at a time. One run of `open land` on the same Mac, on battery, thick forest unless it says more:

| 512 × 512 | Before | After |
|---|---|---|
| Painting water, 5 wide, 0.5× and 2×, a second | 27 and 34 | 59 and 58 |
| Painting a trail, 0.5× and 2×, a second | 36 to 41 | 58 and 60 |
| Pulling land up, 0.5× and 2×, a second | not noted | 60 and 58 |
| Longest stop after a stroke, saving and Checks too, ms | about 100 | 41 |
| Moving just after a hilly level opened, 0.5×, a second | 13 | 60 |

128 and 256 hold 58 to 60 in the same strokes.

**A wide eraser hovering** (2026-12-26, 1440 × 870 at one px a point, 0.5×, thick forest of 512 × 512, on a computer without a graphics card and with the level behind it not drawn, so compare the numbers and don't read them as a Mac's). Ms the script works for a picture, median, and pictures a second. 128 × 128 gave about the same.

| Eraser | Before | After |
|---|---|---|
| Things, 8 tiles | 9.5 ms, 50 | 1.2 ms, 57 |
| Things, 50 tiles | 6.3 ms, 37 | 2.9 ms, 60 |
| Things, 100 tiles | 10.9 ms, 12 | 4.8 ms, 59 |
| Ground, 50 tiles | 27.6 ms, 18 | 3.5 ms, 60 |
| Ground, 100 tiles | 352 ms, 2 | 8.2 ms, 43 |

Thousands of rings and tiles were one path each time. Rings are small pictures now, kept for each plot of the level (`src/editor/plots.ts`), and tiles in a row are one shape. On a Mac: `npx electron review/mac.mjs erase` in `desktop/`.

**Rubbing, marked areas and a new size** (2026-12-27, without a graphics card, so only the script's ms a frame count: median / 95th percentile). On a Mac: `npx electron review/mac.mjs erase mark size` in `desktop/`.

| | Before | After |
|---|---|---|
| Rubbing 100 wide, 128 × 128, 1× | 14.1 / 29.4 | 7.3 / 22.4 |
| Rubbing 100 wide, 512 × 512, 1× | 46.4 / 65.2 | 14.9 / 53.6 |
| Letting go of it, 512 × 512 | 128 to 157 | 16 to 20 |
| Marking an area, 128 × 128 | | 9 to 11 |
| Marking an area, 512 × 512, 143,522 things | | 12 to 23 |
| Pulling the frame at 480 × 480, 125,782 things | | 2.8 out, 18.5 in |

Left, once each: erasing nearly all of 512 × 512 takes 0.15 s and undoing it 0.14 s, and new land at 480 × 480 stops for up to 0.19 s while it comes.

On a MacBook on battery, 1440 × 870 at two px a point, the screen shows 60 at most. Frames a second (worst frame in ms), from one run:

| | 128 × 128, 8,539 things | 512 × 512, 143,522 things |
|---|---|---|
| Pointing with the eraser, 8 to 100 wide | 59 to 60 (35) | 58 to 60 (50) |
| Rubbing 100 wide, 0.5× / 1× | 60 / 60 (19) | 58 / 55 (67) |
| Drawing round an area, 0.5× and 1× | 60 (19) | 60 (19) |
| Drawing round an area, all of it in view | 52 (183, once) | 52 (35) |
| Moving an area | 60 (19) | 57 to 60 (35) |
| Pointing at patches | 54 to 60 (167, once) | 59 to 60 (31) |

Pulling the level's size is 60 at 64, 256 and 480 (125,782 things). At 480 the longest single stop is 77 ms for "Make it", 78 ms for undo and 86 ms while new land comes. At 512, erasing an area stops for at most 51 ms and undoing it for 69 ms.

**Trails, without a graphics card** (2026-12-27, `trail` in `desktop/review/short.mjs` with `DRY=1` in the cloud, so it times the script and says nothing about the feel). Dense forest at 0.5x and 2x.

| | 64 | 128 | 512 (143,522 things) |
|---|---|---|---|
| Work for a frame while drawing, ms (half of the frames) | 1 to 9 | 1 to 17 | 1 to 15 |
| From letting go until the forest shows, ms | 108 to 143 | 100 to 148 | 152 to 165 |
| "Make the trail", longest stop, ms | 85 | 28 | 92 |
| Undo, longest stop, ms | 73 | 40 | 74 |

Painting ground costs the same 15 ms a frame at 128 and 2x. A trail across all of 512 x 512, corner to corner, takes about 0.35 s to work out. Not measured on a Mac.

With banks, water and softer edges (2026-12-28, measured the same way): the forest shows after 90 to 183 ms, "Make the trail" stops for at most 46, 27 and 90 ms, undo for 50, 43 and 56. At 512 the first picture of a trail that changes the land stopped once for 136 ms.

**Many lamps at night, on a Mac** (2026-12-24, the same MacBook, `npm run speed -- --lamps=60,240,480`, one run). "Lamps" is how many there are to 650 × 450 px, as Checks counts. The game's window showed 480 × 279 px, so a little less than half as many. Milliseconds while the squad walks, in a level without plants or dogs, median and slowest 5 in 100.

| Lamps | Frames a second | Processor | Graphics card |
|---|---|---|---|
| 60 | 60 | 3.2 / 4.3 | 3.8 / 7.0 |
| 60, before (16 of them lit) | 60 | 3.7 / 5.4 | 3.8 / 6.7 |
| 240 | 60 | 3.8 / 4.8 | 5.6 / 11.4 |
| 480 | 60 | 9.0 / 9.8 | 7.4 / 11.8 |

The editor held 60 as well while it moved, apart from the very first reading (59).

**Rain in the editor** (2026-12-24, Twilight Crossing, 1440 × 900 at two px a point, drawn without a graphics card, so compare the numbers and don't read them as a Mac's)

| | Before | After |
|---|---|---|
| The level, whole view, dry / rain | 142 / 172 ms | 87 / 111 ms |
| Work on the processor for one step with drops falling | 9.7 ms | 2.9 ms |
| How often the drops move | 10 times a second | every frame |
| How often the level is drawn while the pointer moves over it | every frame | 10 times a second |

The drops have a canvas of their own (`src/editor/weatherPreview.ts`). The level behind them moves on ten times a second, as it does in dry weather. The ground's shader skips what can't be seen: rings on dry ground, the frayed rim far from a puddle, and places for lights and air that are empty. The picture is the same, px for px.

## Left to do

- Play Twilight Crossing by hand, and look at the frame rate of the game in Safari, the in-app browser and the Mac app. The editor's was measured in the Mac app's engine, see above.
- Measure a night on a Mac with many lamps, plants, dogs and rain together. Lamps alone are measured, see above.
