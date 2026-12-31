import type { Vec } from '../movement';
// The dog's decision layer (dog AI blueprint §3): a small state machine with no Phaser in it, so it can be unit-tested.
// idle → alert ("!") → chase → windup → attack → recover, and when it loses sight: search the last seen spot → lost ("?") → idle.
// A dog that hears something, or a wary one that sees something, first goes to look: idle → suspect ("?") → alert or lost.

export const DOG_STATES = ['idle', 'suspect', 'alert', 'chase', 'windup', 'attack', 'recover', 'stagger', 'search', 'lost'] as const;
export type DogState = (typeof DOG_STATES)[number];

/** States where the dog is after the target and knows where it is: these get a spot in the pack's ring. */
export const HUNTING: ReadonlySet<DogState> = new Set(['alert', 'chase', 'windup', 'attack', 'recover', 'stagger']);

/** How one breed decides. Distances in px between feet, times in seconds. */
export type BrainDef = {
  sight: number; // notices the target within this, if no wall is in the way
  lose: number; // keeps tracking a target it can see within this (more than sight, so it doesn't flicker at the edge)
  reach: number; // starts an attack within this
  alert: number; // "!" pause before chasing: the player's moment to react, and the pack's moment to hear about it
  windup: number; // telegraph before the hit, at least 0.3 s
  attack: number; // the active part, where the hit can land
  recover: number; // standing open to hits afterwards
  stagger: number; // knocked off balance by a hard hit: its attack is cancelled
  search: number; // longest it heads for the last seen spot before giving up (the spot may be unreachable)
  lost: number; // "?" pause when the trail goes cold, before going back to idle
  wary?: boolean; // makes sure before it attacks: it has to see you for a moment (`surer`)
};

/** s a dog that noticed something stands and stares before it goes to look. */
export const STARE = 0.8;
/** s a wary dog has to see you before it is sure: right in front of it, and how much more at the end of its sight. */
const SURE = { near: 0.35, far: 1.25 }, DOUBT = 3; // and s until it has forgotten all of it
/** How sure it is after this step, from 0 to 1. */
export const surer = (sure: number, def: Pick<BrainDef, 'sight'>, dist: number | null, sees: boolean, dt: number) =>
  Math.max(0, Math.min(1, sure + (sees && dist !== null ? dt / (SURE.near + SURE.far * Math.min(1, dist / def.sight)) : -dt / DOUBT)));

export type Brain = { state: DogState; t: number; sure: number }; // t = seconds in the current state, sure = how sure a wary dog is that it is you, 0 to 1

/**
 * What the dog knows this step. `dist`: distance to the target, or null when there is none. `visible`: no wall between
 * them, and it looks that way. `told`: a packmate that can see the target warned it (blueprint §2). `arrived`: it reached
 * the last seen spot. `hears`: something loud is near. `trail`: it walks along footprints in the snow.
 */
export type Sense = { dist: number | null; visible: boolean; told: boolean; arrived: boolean; canBite?: boolean; hears?: boolean; trail?: boolean };

export const newBrain = (): Brain => ({ state: 'idle', t: 0, sure: 0 });

/** s after a stagger ends before the same dog can be staggered again, so mashing can't keep it stunned for good. */
export const STAGGER_GUARD = 1;

/**
 * Whether a hit staggers: it has to push (a hit with no knockback never does, even against 0 poise), at least as hard
 * as the dog's poise, and the dog can't still be guarded from its last stagger (`guard` s left).
 */
export function staggers(push: number, poise: number, guard: number) {
  return push > 0 && push >= poise && guard <= 0;
}

/**
 * The dog was hit (combat blueprint §6). A hit harder than its poise staggers it, cancelling any windup or attack.
 * Either way a dog that wasn't after you turns on you.
 */
export function hurt(b: Brain, staggered: boolean) {
  const next = staggered ? 'stagger' : HUNTING.has(b.state) && b.state !== 'alert' ? b.state : 'chase';
  if (next !== b.state || staggered) Object.assign(b, { state: next, t: 0 });
}

/** Advances the brain by dt. Returns the state it entered this step, if it changed, so the caller can start effects once. */
export function think(b: Brain, def: BrainDef, sense: Sense, dt: number): DogState | undefined {
  b.t += dt;
  const sees = sense.visible && sense.dist !== null && sense.dist <= def.sight;
  if (def.wary) b.sure = surer(b.sure, def, sense.dist, sees, dt);
  if (b.state === 'suspect' && (sees || sense.hears)) b.t = Math.min(b.t, STARE); // it keeps looking as long as there is something
  if (sense.trail && b.state === 'suspect') b.t = Math.min(b.t, STARE + 0.05); // and follows a trail as long as there is one
  if (sense.trail && b.state === 'search') b.t = 0;
  const next = decide(b, def, sense);
  if (next === b.state) return;
  b.state = next;
  b.t = 0;
  return next;
}

function decide({ state, t, sure }: Brain, def: BrainDef, { dist, visible, told, arrived, canBite = true, hears = false, trail = false }: Sense): DogState {
  const sees = (visible && dist !== null && dist <= def.sight) || told;
  const tracking = (visible && dist !== null && dist <= def.lose) || told;
  const noticed = told || (sees && (!def.wary || sure >= 1)) ? 'alert' : sees || hears || trail ? 'suspect' : undefined;
  switch (state) {
    case 'idle':
      return noticed ?? 'idle';
    case 'suspect': // staring, then on its way to where that was
      if (noticed === 'alert') return 'alert';
      return (arrived && t > STARE) || t >= STARE + def.search ? 'lost' : 'suspect';
    case 'alert':
      return t >= def.alert ? 'chase' : 'alert';
    case 'chase':
      if (!tracking) return 'search';
      return canBite && dist !== null && dist <= def.reach ? 'windup' : 'chase';
    case 'windup': // committed: the telegraph always plays out, so it can be read and dodged
      return t >= def.windup ? 'attack' : 'windup';
    case 'attack':
      return t >= def.attack ? 'recover' : 'attack';
    case 'recover':
      if (t < def.recover) return 'recover';
      return tracking ? 'chase' : 'search';
    case 'stagger':
      if (t < def.stagger) return 'stagger';
      return tracking ? 'chase' : 'search';
    case 'search': // heading for where it last saw you
      if (tracking) return 'chase';
      return arrived || t >= def.search ? 'lost' : 'search';
    case 'lost':
      if (noticed) return noticed;
      return t >= def.lost ? 'idle' : 'lost';
  }
}

/** The lunge keeps its original aim. Terrain clearance is sampled again each active step. */
export function biteHits(feet: Vec, aim: Vec, target: Vec, lunge: { reach: number; radius: number }, canBite: boolean) {
  const hx = feet.x + aim.x * lunge.reach, hy = feet.y + aim.y * lunge.reach;
  return canBite && Math.hypot(target.x - hx, target.y - hy) <= lunge.radius;
}
