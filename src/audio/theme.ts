// The hidden theme: five notes (layers/theme.ogg) that turn up in the music now and then while nothing happens, always the
// same and never explained. Here is when, and where in each piece they fit. No Phaser.

import type { Track } from '../world/levelSound';

/** How long a bar is in seconds, the bars whose chord is the home of the theme, and how far it is moved to that key (from E, in half notes). */
interface Fit { bar: number; on: readonly number[]; move: number }
const bars = (tempo: number, beats: number) => (60 / tempo) * beats;
export const FITS: Partial<Record<Track, Fit>> = {
  valley: { bar: bars(80, 4), on: [2, 10, 16, 20, 26], move: -5 },
  woods: { bar: bars(66, 4), on: [0, 6, 7, 14, 22], move: 0 },
  night: { bar: bars(58, 4), on: [0, 4, 14, 18], move: -5 },
  snow: { bar: bars(92, 3), on: [12, 18, 36], move: -5 },
  sneak: { bar: bars(104, 4), on: [0, 4, 18, 24], move: -4 },
};
/** Seconds until the next place it fits. `at`: how far into the piece, `whole`: how long that is. */
export function untilFit({ bar, on }: Fit, at: number, whole: number): number {
  return Math.min(...on.map((n) => (((n * bar - at) % whole) + whole) % whole));
}

const FIRST = 50, REST = [120, 200] as const; // s of calm before it, and between two
/** Says when it is time: only calm seconds count, so a fight never swallows it. */
export class Whisper {
  private left = FIRST;
  constructor(private readonly random = Math.random) {}
  step(dt: number, calm: boolean): boolean {
    if (!calm || (this.left -= dt) > 0) return false;
    this.left = REST[0] + this.random() * (REST[1] - REST[0]);
    return true;
  }
}
