// How things stand for the squad, as the sound tells it: whether the wood holds its breath, and which layers of the music
// play. It only reads the game. No Phaser. Design: "Sound" in docs/level-editor-blueprint.md.

/** What the ears need to know, in tiles. Infinity: none. */
export interface Danger {
  hunted: number; // the nearest dog that is after the squad
  prowling: number; // the nearest one that isn't, or that has lost them
  waiting: number; // the nearest place where a group will come in
}

const FIGHT = 16; // a dog hunting from further off than this isn't a fight yet
type Near = readonly [far: number, near: number]; // tiles: begins at the first, full at the second
/** A dog sees 9 tiles. The animals notice it long before it notices the squad, the music a little before. */
const ANIMALS: Record<'prowling' | 'waiting', Near> = { prowling: [17, 11], waiting: [12, 5] };
const MUSIC: Near = [15, 9]; // only for dogs that are there: an ambush is told by the silence alone
const AFTER = 3; // s a fight goes on in the music once nobody hunts any more: they may be right behind
const ease = (now: number, to: number, dt: number, up: number, down: number) => now + (to - now) * (1 - Math.exp(-dt / (to > now ? up : down)));

/** All from 0 to 1. */
export class Mood {
  hush = 0; // how quiet the birds and crickets have gone
  tense = 0;
  fight = 0;
  private since = Infinity; // s since a dog hunted

  step(dt: number, d: Danger) {
    this.since = d.hunted <= FIGHT ? 0 : this.since + dt;
    const close = (tiles: number, [far, near]: Near) => Math.max(0, Math.min(1, (far - tiles) / (far - near)));
    const fight = this.since < AFTER ? 1 : 0, tense = Math.max(fight, close(d.prowling, MUSIC)), still = Math.max(fight, close(d.prowling, ANIMALS.prowling), close(d.waiting, ANIMALS.waiting));
    this.hush = ease(this.hush, still, dt, 0.6, 7); // animals fall silent at once, and take their time before they trust it again
    this.tense = ease(this.tense, tense, dt, 1.2, 3);
    this.fight = ease(this.fight, fight, dt, 0.25, 2.2);
  }
}
