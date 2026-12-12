# Marcus' energy blade: moves, blocks and animations (plan)

Plan from 2026-12-12, for review before any PixelLab generation. Marcus fights with a blue energy blade (Christian's call). Today the blade is only a line drawn in code over his walk sprite. This plan makes it a real fighting style: **three attacks, three ways to block shots**, and new animations where he actually holds and swings the blade.

---

## 1. The moves

All on the keys Marcus already has. **L** (gamepad **Y**) is free today; it becomes **guard**.

### Attacks

| Move | Input | What it does | Numbers (start values) |
|---|---|---|---|
| **Combo** | Tap J | Slash, backslash, then a wide heavy slash that knocks dogs back. This is the combo that's in the game today. | 10 / 10 / 16 damage, 22–24 px reach |
| **Dash thrust** | J while sprinting | He lunges about 28 px forward, blade first. It hits every dog in the line and goes through them. It's good for breaking out of a ring of dogs. | 14 damage, 0.5 s recovery, uses a bit of stamina |
| **Spin slash** | Hold J for 0.4 s, then let go | A full 360° spin that hits every dog around him and pushes them all back. The blade glows brighter while it charges, so you can see it's ready. | 18 damage, big knockback, about 0.6 s total |

### Blocks (shots)

| Block | Input | What it does |
|---|---|---|
| **Guard** | Hold L | Blade held up in front. Shots from the front (about 120°) **break on the blade** with a spark. A dog's bite from the front only knocks him back a little, without damage. He walks slowly, and each block costs some stamina; with stamina empty, the guard drops. |
| **Deflect** | Tap L just before a shot lands (0.15 s window) | The shot **flies back** at the dog that fired it, or the nearest dog if it's gone, and hurts it. A flash, a short freeze and a bright ping sound make it feel earned. A deflected bite staggers the dog. |
| **Spin deflect** | Shots hitting him mid spin slash | The spin knocks away shots from every side, in random directions. It rewards using the spin while dogs are shooting. |

**Shots must exist first.** There are no dog projectiles in the game yet. The blocks need at least one shooting enemy, so this plan includes a simple one: **Long Shot's laser bolt** (enemy roster: dachshund with a sniper rifle and a red laser warning). It's a slow, bright red bolt. The rifle is a code sprite, as decided for all dog weapons. Until Long Shot's art exists, a placeholder shooter (dev spawn key) is enough to test with.

---

## 2. How the blade is drawn: two routes

**A. Blade in the sprite (recommended, and what you asked for).**
1. First make a PixelLab **character state** of Marcus holding the blade: "holding a glowing blue energy sword in his right hand", 8 directions.
2. Then animate each move from that state with custom animations, locked to a palette (his own colours plus 3–4 blues), so the colours don't drift.

The code adds what pixels can't do well at 32 px: the glow (a soft blue halo on the blade's pixels), the swing trail, hit sparks, and the ignite flash when the blade appears. It looks the most like a real character with a sword. The risk is that at 32 px the blade can bend, shift or vanish between frames. A cheap test comes first (section 4), and bad frames can be fixed by hand or re-rolled.

**B. Blade drawn in code.** PixelLab animates Marcus empty-handed (the same as the dogs and their weapons), and code draws the blade in his hand each frame. This gives perfect control and no drift, but it needs his hand position for every frame and every direction (about 200 points to mark), and the blade never looks "drawn into" the sprite.

**Start with A; switch to B for any move where A's blade keeps breaking.**

---

## 3. Animation list

5 directions are drawn: south, south-east, east, north-east and north. West-facing directions are flips, like all existing sprites. 32×32 canvas.

| Animation | Frames | Notes | Generations (5 dirs) |
|---|---|---|---|
| `saber-state` (rotations holding the blade) | 1 per dir | The base for all the rest | 10 (one charge, all 8 dirs) |
| `slash` | 6 | Combo step 1, right to left | ~5 |
| `backslash` | 6 | Combo step 2, left to right | ~5 |
| `heavy-slash` | 8 | Combo step 3, big overhead to wide | ~5 |
| `thrust` | 6 | Lunge with the blade straight out | ~5 |
| `spin` | 8 | One full turn, blade held out | ~5 |
| `guard` | 4 | Raise the blade in front, hold the last frame | ~5 |
| `deflect` | 4 | A quick wrist flick from the guard pose | ~5 |
| `charge` (optional) | 4 | Crouch with the blade low, loops while J is held | ~5 |

**Cost: about 50–55 generations** for the full set, and up to about 100 if half of it needs a re-roll. You have 1,437 left this cycle (it refills 2026-12-17). The mode for each animation is v3 or pixminimax custom actions with `direction_prompts`, because the motion has to read differently from each side. Both cost 1 generation per direction at this size.

Idle, walk and run stay as they are, without the blade. The blade **ignites** at the start of a move (a flash and a hum) and switches off about a second after the last one. A blade that's always on would mean redoing all the walk and run animations.

---

## 4. Order of work

Every PixelLab step waits for your OK first.

1. **Test (2–3 generations):** make the `saber-state`. Then try **one** animation, `slash`, facing **south** only. Look at it in the game together. Decide route A or B.
2. **Combo set:** `slash`, `backslash` and `heavy-slash` in all 5 directions, wired into the existing combo, with the code glow and trail. Play it.
3. **Shots:** add dog projectiles, plus a placeholder shooter (later Long Shot), so there's something to block.
4. **Guard and deflect:** `guard` and `deflect` animations, the L key, stamina cost, the deflect window and the return shot.
5. **Dash thrust and spin slash:** `thrust`, `spin` (and `charge`), sprint+J and hold-J input, and the spin deflect.
6. **Tune** damage, timings and the deflect window in play, with the T panel.

Code-side, each move is a `Swing` with an `anim` (the pattern Christian's punches use), so steps 2 and 5 are mostly data. Guard and deflect are new code: a guard state on the character, and blocking in the projectile hit check.

---

## 5. Open questions

1. **Route A or B** for the blade: the plan says A, decided after the step 1 test.
2. **Guard on L / Y:** the abilities blueprint gives everyone one ability plus a puzzle action. Guard is part of Marcus' weapon, not a second ability, but only Marcus would use L for now. Is that okay, or should guard be "hold J" instead (and the spin slash something else)?
3. **Should the others block too** (Kristian with the wrench, for example), or is blocking shots Marcus' thing? Keeping it his makes him the one you swap to when dogs are shooting.
4. **Blade sounds:** ignite, hum, swing, block and deflect are listed as sounds but need files. PixelLab sound effects need Tier 2, so they'd come from elsewhere.
