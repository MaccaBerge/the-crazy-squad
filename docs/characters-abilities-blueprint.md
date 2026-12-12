# Characters and abilities blueprint

How Marcus, Kristian, Christian and Jonas become playable characters, and how their abilities work. Abilities come from each person's real-life skills. This builds on the [players, input and camera blueprint](players-input-camera-blueprint.md) (one character on the map, swapping with a cooldown, intents) and the collision blueprint (hitboxes, the damage pipeline).

---

## 1. Principles

1. **Characters are data plus a few shared systems.** A character is a definition (stats, body size, sprite, abilities) run by shared code. Adding a fifth character means one new definition file.
2. **Abilities are built from small effects.** Most abilities are a list of building blocks with timing, like "after 0.15 s, spawn a hitbox here" or "dash 48 px". Custom code is the exception.
3. **Dogs use the same system.** A bulldog's charge is an ability like any other. One system means one set of bugs, and every new effect is available to both sides.
4. **One place changes stats.** Speed, damage and cooldowns are changed only through a stat modifier layer, so bonuses stack predictably. Temtem: Swarm's team credits this for keeping 250+ abilities manageable.
5. **Every ability is readable.** It has a clear wind-up, a visible effect and a sound, for both the player and anyone watching.

---

## 2. What a character is

```ts
// src/characters/types.ts
type CharacterDef = {
  id: 'marcus' | 'kristian' | 'christian' | 'jonas';
  name: string;
  sprite: string;                 // texture / animation prefix, see the art blueprint
  body: { w: number; h: number }; // feet hitbox (collision blueprint)
  hurtbox: { w: number; h: number };
  stats: { maxHp: number; speed: number; accel: number; decel: number };
  mover: 'walker' | 'swimmer' | 'flyer';  // terrain rules (world blueprint)
  attack: AbilityId;              // basic attack
  abilities: [AbilityId, AbilityId];
  passive?: PassiveId;            // always-on trait
  verb?: WorldVerb;               // how this character interacts with puzzles
};
```

Each character has:

| Slot | What it is | Input |
|---|---|---|
| **Basic attack** | Short cooldown, always useful | `attack` |
| **Ability 1** | The character's signature move | `ability1` |
| **Ability 2** | A second tool, often defensive or for getting around | `ability2` |
| **Passive** | Always on, like "+20% speed on paths" or "takes less knockback" | (none) |
| **World verb** | A way to interact with the level, used by puzzles: `push`, `squeeze` (fits through small gaps), `swim`, `hack`, `climb`… | `interact`, or automatic |

The **world verb** is what makes "only Jonas can do this" puzzles work. It ties into the world blueprint: `swim` is the `swimmer` mover kind, `squeeze` is a smaller body plus `SmallGap` tiles, and `push` makes `Pushable` entities movable.

---

## 3. The four of you: locked abilities

Locked on 2026-12-12 from Christian's game design document and Marcus' choices. Each friend has **a basic attack, one signature ability (E) and one puzzle action**. Variety comes from swapping, not from many keys. The numbers are starting values, to be tuned in play (the T panel). Personal traits, the always-on stats from real life, come later.

| | Marcus | Kristian | Christian | Jonas |
|---|---|---|---|---|
| Role | Control | Bruiser | Fast fighter | Ranged |
| Basic attack | Energy blade | Wrench swing | Punch, punch, kick | Ice ball (bandy stick) |
| Ability (E) | Drone buddy | Scrap mini-gun | Slow-mo | Deep freeze |
| Puzzle action | `hack` | `repair` | `speed` | `freeze` |
| Swap to him when… | a pack surrounds you | a big dog needs breaking | you need to get away or reach something in time | dogs must be kept at a distance |

### Marcus: the hacker
- **Basic: energy blade** (Christian's call, in Marcus' blue). Slash, backslash, then a wide heavy slash that knocks dogs back (10, 10 and 16 damage).
- **E: drone buddy.** He launches three small drones that fly on their own for 8 s. Each one picks a different dog when there are enough, and they share when there aren't. Each drone hunts dogs up to about 110 px from him, drifts over to them, and zaps one every 0.6 s (6 damage each). When the ability ends, they fly off screen. With nothing to hunt it loiters near him, and it gives up on a dog more than 150 px from him. Cooldown 14 s.
- **Puzzle: `hack`.** Opens terminals, electronic doors, cameras and security systems. In episode 3 he hacks the shield control terminal. Later on, hacking enemy drones fits the same verb.

### Kristian: the mechanic
- **Basic: wrench swing.** Already in the game: slow, wide and heavy, with big knockback.
- **E: scrap mini-gun.** He builds a mini-gun from scrap and fires for 4 s: 10 shots a second, 3 damage each, with a little spread. He walks at half speed while firing. Cooldown 15 s.
- **Puzzle: `repair`.** Fixes broken machines, bridges, lifts and power units. In episode 3 he repairs the damaged power unit.

### Christian: the speedster
- **Basic: punch, punch, kick.** Already in the game.
- **E: slow-mo.** Already in the game. He runs so fast that the world slows around him (dogs, shots and hazards, never teammates), with free sprint while it lasts. Cooldown 15 s.
- **Puzzle: `speed`.** Timed switches, hazards he must outrun, and gaps only a sprint reaches. In episode 3 he hits the timed relay.

### Jonas: the bandy player
- **Basic: ice ball.** He shoots an ice ball with his bandy stick, replacing the old white ball: 15 damage (combat blueprint §3), and it slows the dog hit by 40% for 1.5 s.
- **E: deep freeze.** A big ice ball that bursts on impact and freezes every dog within about 24 px solid for 3 s. Frozen dogs can't move or attack. Cooldown 12 s.
- **Puzzle: `freeze`.** Freezes water into paths, cools overheating machines and jams moving parts. In episode 3 he freezes the cooling mechanism.

### Rules that hold for all four
1. **Abilities matter in fights and in puzzles.** Every episode has a few moments where only one of you gets past, and episode 3 has one puzzle that needs all four (Marcus hacks, Christian reaches the relay, Jonas freezes, Kristian repairs).
2. **No reskins.** Each friend should feel different in rhythm as well as in look: Marcus hangs back, Kristian is slow and heavy, Christian is fast and close, Jonas keeps his distance.
3. **The same verbs return in the final fight** (episode 5): Christian outruns spears, Jonas fires ice, Kristian holds the mini-gun, Marcus hacks Shadow's drones. They still fail there, on purpose: Shadow can't be beaten by force.
4. **Ice, speed, tech and the mini-gun each get their own effect look** (VFX language), so you can tell at a glance whose power you're seeing.

## 4. Abilities

### Definition

```ts
// src/abilities/types.ts
type AbilityDef = {
  id: string;
  cooldown: number;          // seconds
  charges?: number;          // several uses before the cooldown, default 1
  windup: number;            // seconds before the effect (telegraph)
  active: number;            // seconds the effect lasts (hitbox open, dash moving)
  recovery: number;          // seconds after, where you're committed
  movement: 'free' | 'slowed' | 'locked';  // can you walk while using it?
  effects: TimedEffect[];    // what happens, and when
  custom?: (ctx: AbilityContext) => void; // escape hatch for truly unique abilities
};
type TimedEffect = { at: number; effect: Effect }; // `at` = seconds after start
```

### Phases

Every ability runs through the same small state machine (`src/abilities/runner.ts`, pure and unit-tested):

```
ready ─(pressed)─► windup ─► active ─► recovery ─► (cooldown) ─► ready
```

- **Windup** is the telegraph. It matters most for dogs, but players benefit too, because heavy attacks *feel* heavy with a short windup.
- **Hitboxes only exist during `active`.** This is the standard rule that damage only comes from the active frames of the animation, never during the windup.
- **Buffered presses** (input blueprint) fire as soon as the ability is ready.
- **Getting hit** cancels the windup if the ability is `interruptible`, so dogs can be interrupted and players can be punished.

### Effect building blocks

`src/abilities/effects/` holds reusable effects. Most abilities need nothing else:

| Effect | Does |
|---|---|
| `hitbox` | Shape, offset (rotated to facing), damage, knockback, duration. Goes through the collision blueprint's hit pipeline. |
| `projectile` | Type, speed, count, spread, pierce or bounce. Uses the projectile pools. |
| `dash` | Distance, duration and optional invulnerability. Moves the body through physics, so walls still stop it. |
| `area` | Circle or cone around the user: damage, push, pull, or apply a status |
| `status` | Apply a status to self or targets (below) |
| `heal` / `shield` | Restore HP, or add a temporary shield |
| `spawn` | Place an entity: turret, decoy, trap, treat. Uses the entity registry. |
| `sound` / `vfx` / `shake` | Feedback only, which never changes gameplay |

A new ability is usually just a new list of these. A new **effect** is written only when nothing combines into what's needed, and every ability can then use it.

### Status effects

Shared by players and dogs: `stunned`, `slowed`, `burning`, `scared` (flees), `shielded`, `invulnerable`, `distracted` (dogs chase a treat).
- Each status has a duration and a **stacking rule**. The default is to refresh the duration and not stack the strength.
- Statuses change stats only through the stat modifier layer (next section).
- Shown with small icons over the target and in the HUD.

### Stats and modifiers

`src/abilities/stats.ts`: each character or dog has base stats. **Modifiers** (from passives, statuses or later upgrades) add or multiply, and are applied in one fixed order: base → additive → multiplicative → clamp. Nothing else writes stats directly, which keeps "why is Marcus so fast right now?" answerable.

---

## 5. Swapping and abilities

These rules follow the players blueprint:
- **Off-stage characters' cooldowns keep recharging.**
- **Statuses on a character pause while they're off stage**, so a stun doesn't run out while you're away. Using swapping to dodge a stun is fine, because the swap cooldown limits it.
- **Optional, later:** a **tag-in move**, where each character does a small effect when swapped in, like Kristian landing with a shove. It's a classic tag-team idea that rewards well-timed swaps. Leave it out until basic swapping feels good.

---

## 6. Code layout

```
src/
  characters/
    types.ts            CharacterDef
    marcus.ts  kristian.ts  christian.ts  jonas.ts    one definition each
    index.ts            all four, in swap order
  abilities/
    types.ts            AbilityDef, Effect, status types
    runner.ts           phase state machine, cooldowns, charges (tested)
    stats.ts            base stats + modifier stacking (tested)
    effects/            hitbox.ts, projectile.ts, dash.ts, area.ts, status.ts, spawn.ts …
    defs/               one file per ability, e.g. tackle.ts, airHorn.ts
```

---

## 7. Build order

1. **With the four placeholder characters:** `CharacterDef` for all four with stats and body sizes only, and different placeholder colours and speeds so swapping is visibly different.
2. **With the first dog:** the ability runner, the `hitbox` and `dash` effects, one basic attack per character, statuses `stunned` and `invulnerable`, and the stat layer.
3. **After the skills table is filled in:** signature abilities, passives and world verbs, one character at a time, each tested in a small test map.
4. **Later:** charges, tag-in moves, upgrades between levels.

---

## Sources

- [How the devs designed a scalable ability system for Temtem: Swarm (80.lv)](https://80.lv/articles/how-devs-designed-a-scalable-ability-system-for-temtem-swarm): shared base for cooldowns and activation, a single stat modifier layer
- [Building a data-driven ability and combat system (DEV Community)](https://dev.to/beefedai/building-a-data-driven-ability-combat-system-5217): abilities made from cost, cooldown, targeting and effect parts, plus lifecycle hooks
- [Unity Gameplay Ability System port](https://github.com/LLMUnityGameDevelopment/UnityGameplayAbilitySystem) and [Hyper ability system docs](https://gamesbyhyper.com/docs/combat/ability-system/): cooldowns, charges and designer-friendly ability data
- [Godot ability system pattern (skills.sh)](https://www.skills.sh/jame581/godotprompter/ability-system): abilities as data owned by a component, with signals for start, failure and cooldown
- [Enemy attacks and telegraphing (Game Developer)](https://gamedeveloper.com/design/enemy-attacks-and-telegraphing): telegraph vs windup
- [Building a better single-player and co-op experience (Cellar Door Games)](https://cellardoorgames.com/making-a-better-single-player-and-multiplayer-experience): cooldowns recharging while swapped out
