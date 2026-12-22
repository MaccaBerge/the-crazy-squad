# Phase 3D.0 — First performance pass

**Status** — Native Safari measured in the foreground. Phase 3D.1 remains on hold pending sustained frame pacing.

## What changed

The little contact shadows under the plants were separate geometric ellipses interleaved with sprites in depth order. They repeatedly broke up Phaser's sprite batches. Three reusable ellipse textures now preserve the positions, layer order, colour, opacity and dimensions at art density. Rasterized edges can differ slightly from the former geometry, especially at debug zoom. The contact textures stay outside the scenery tint pass just as the geometry did.

The terrain-aware moving shadows still use the same per-pixel projection and sun clock. Flat diamonds use 64×32 storage and cliff faces and stairs retain 64×64. Transparent frame margins are excluded from the coarse bounds and unchanged texture pages need no upload. The initial in-app test favoured Canvas uploads. Native Safari showed a larger Canvas cost. WebGL now uploads RGBA bytes directly, with a Canvas fallback. Cliff pages hold 16 tiles instead of 64 to avoid sending as much empty space. The inner loop uses numeric projection without allocating a point per pixel. A regression test compares the masks against the previous projection across five angles, three elevation offsets, flat ground, cliffs and both stair slopes.

Plants in a wind cell share the same moving gust centres for one frame. Each plant still samples wind at its own coordinates. No change to render resolution, art assets, vegetation count, weather cadence or combat rules.

## Evidence

Production builds, in-app WebGL, 1440×900 CSS viewport, DPR 1, 960×600 backing buffer, default zoom. These are game frame intervals. Renderer timings include CPU submission and possible browser stalls. GPU execution, actual display presentation, memory and allocation counts were unavailable.

The strongest comparison uses a single build at the bridge with golden hour held. Only the plant shadow representation alternates. Both representations are present in comparison mode, with one hidden. Each row uses two seconds of warmup and five seconds of samples.

| Pass | Plant shadows | FPS | p95 ms | p99 ms | Worst ms | Phaser WebGL draws/frame |
|---|---|---:|---:|---:|---:|---:|
| 1 | Original | 32.5 | 31.6 | 40.6 | 502.5 | 147 |
| 1 | Batched | 60.0 | 17.0 | 17.7 | 17.8 | 24 |
| 2 | Original | 36.0 | 29.9 | 31.1 | 31.4 | 147 |
| 2 | Batched | 60.0 | 17.7 | 18.0 | 20.5 | 24 |
| 3 | Original | 36.3 | 30.1 | 31.0 | 32.3 | 147 |
| 3 | Batched | 60.0 | 18.8 | 23.6 | 27.5 | 24 |

The third optimized pass missed the proposed 18 ms p95 threshold. The original first pass had a large outlier. The draw count dropped by 84% in every pair. In separate initial isolation samples, skipping projected shadow uploads or removing those projections alone did not restore 60 FPS.

### Longer bridge samples

Same viewpoint, ten seconds of warmup followed by 60 seconds per row. Each optimized row uses all approved effects. The clock was held at golden hour to keep the light angle fixed.

| Build | FPS | p95 ms | p99 ms | Worst ms | Frames over 33.33 ms | Mean shadow / weather ms |
|---|---:|---:|---:|---:|---:|---:|
| Before | 38.2 | 28.2 | 39.7 | 71.0 | 63 | 3.39 / 0.79 |
| Optimized 1 | 60.0 | 17.0 | 17.6 | 20.7 | 0 | 2.52 / 0.19 |
| Optimized 2 | 57.3 | 20.7 | 36.6 | 203.0 | 43 | 3.46 / 0.33 |
| Optimized 3 | 60.0 | 17.6 | 17.7 | 33.3 | 0 | 2.36 / 0.21 |

The second optimized window included a browser-control timeout. The cause of the hitch is unresolved. There is no basis yet to guarantee sustained 60 FPS or spare GPU time.

Five-second stationary spot checks before and after were 37.8 → 60.0 FPS at the falls, 37.2 → 60.0 at the terrace, 38.3 → 60.0 at the night cabin and 38.3 → 60.0 on the regular map. Separate gameplay checks covered stair movement, cabin entry and return, bridge combat and abilities. These short checks do not replace three sustained passes per route or the five-minute memory test in the [plan](isometric-phase-3d-plan.md).

## Native Safari at the golden-hour bridge

WebGL, 1440×900 viewport at device pixel ratio 2, 822×514 game buffer, 60 Hz cadence. The bridge test spawns without dogs. Hidden time is excluded. These are individual observations, with browser and machine load uncontrolled.

| Stage | Seconds | FPS | p95 ms | p99 ms | Worst ms | Over 33.33 ms | Mean shadows incl. upload ms | Mean upload ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original contacts | 5 | 16.2 | 68 | 72 | 72 | 82 | 17.49 | 2.35 |
| Batched contacts | 5 | 37.2 | 32 | 50 | 78 | 5 | 16.19 | 2.79 |
| Numeric projection, Canvas upload | 10 | 58.8 | 18 | 33 | 86 | 5 | 4.99 | 2.87 |
| Same, diagnostic uploads frozen | 10 | 60.0 | 18 | 18 | 25 | 0 | 2.31 | 0 |
| Numeric projection, Canvas upload | 10 | 59.7 | 18 | 22 | 36 | 2 | 4.81 | 2.67 |
| Direct upload, large cliff pages | 60 | 58.9 | 18 | 25 | 136 | 17 | 3.54 | 1.12 |
| Smaller cliff pages, idle | 60 | 60.0 | 17 | 18 | 56 | 1 | 3.12 | 0.78 |
| Smaller cliff pages, movement and ability input | 60 | 59.1 | 18 | 25 | 152 | 14 | 3.00 | 0.79 |
| Smaller cliff pages, idle after moving | 60 | 59.8 | 17 | 18 | 50 | 4 | 2.93 | 0.77 |

Only the first two rows isolate the contact change in the same build. Draw submissions fell from 147 to 24. The frozen-upload diagnostic cannot pass a visual quality check.

All three final bridge windows met the 18 ms p95 and 33.3 ms p99 limits. The longest intervals split into 6 + 50, 8 + 144 and 8 + 42 ms (measured work + gap). The largest delays occurred outside the instrumented game tick. The data cannot separate GPU backpressure, scheduling, input automation and other work between ticks. Reserve the budget for new effects until movement is repeatably smooth. A Safari visual check at golden hour showed canopy shade, directional character shadows, grass detail, shafts of light and waterfall effects at the original resolution. The mask tests cover projection, not final screen compositing.

### Regular map follow-up

At the same display size, `?map=iso&time=golden-hour&perf=long` keeps normal dog spawns. The first window included Y, 2 and E inputs. There was no independent confirmation of combat engagement or clock phase. The second window had no further automated gameplay input.

| 60 s window | FPS | p95 ms | p99 ms | Worst ms | Over 33.33 ms | Worst work + gap ms |
|---|---:|---:|---:|---:|---:|---:|
| With input | 59.5 | 18 | 22 | 113 | 7 | 6 + 107 |
| Without further input | 60.0 | 17 | 18 | 52 | 2 | 6 + 46 |

The next diagnostic is a Safari Web Inspector Timelines capture during movement to correlate the gaps with main-thread activity, rendering and garbage collection. A sustained combat run and remaining route checks are still open.

## Repeating the test

Run `npm run build` then `npm run preview`. Use the printed origin with `/?map=iso&river=bridge&time=golden-hour&perf=compare`. Keep the game visible and still for about 45 seconds. The six rows alternate original and batched contact shadows, then return to the optimized version. The comparison changes only contact rendering. Remove the perf parameter for normal play.

- `perf=quick` reports repeated five-second windows. `perf=long` reports 60 seconds after ten seconds of warmup.
- `perf=isolate` temporarily freezes shadow uploads and disables dynamic shadows in separate diagnostic windows. Temporary visual artifacts are expected during that test.
- The header identifies the renderer, viewport, device pixel ratio and buffer. Timings are milliseconds. Shadow time includes upload time. Update time includes shadows and weather. Pages counts uploaded texture pages, whose sizes vary. Calls counts Phaser WebGL indexed and instanced submissions only. Canvas draw counts are unavailable. For the longest interval, worstWork measures the preceding prestep through postrender and worstGap measures time from there to the next prestep. The latter includes browser scheduling and any uninstrumented work. Neither identifies GPU time.
- Record actual Safari results at normal size first, then compare matching backing dimensions. If both versions are slow, inspect frame pacing, device power state, renderer and GPU load before changing any art settings. Repeat the worst route under combat, collect memory and long-frame traces, and compare cold loads and restarts before signing off.

## 3D.1 water comparison

In-app WebGL, 1280×720 at DPR 2 with an 852×480 buffer, `?map=iso&river=falls&time=midday&perf=quick`. One five-second sample each with water animation active. Before and after both averaged 60.0 FPS and 24 draw submissions per frame. The p95 / p99 intervals were 18.0 / 22.1 ms before and 17.3 / 17.7 ms after. These short checks cannot establish a speed improvement or resolve Safari stalls. The crossing sheet grew from 28 to 36 frames (+128 KiB raw RGBA). The bank sheet has unchanged dimensions.
