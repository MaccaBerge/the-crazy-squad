// Gusts one can see: thin, pale lines that race before the wind in a storm. Worked out from the time and the place alone, so
// they belong to the level and not to the screen, and there are as many of them at every zoom. No Phaser.

import type { WindVec } from '../../nature/wind';
import { TILE } from '../constants';
import { nearest } from './moment';
import type { View } from './stage';

export const GUST = nearest(0xc2e3f4); // the colour of rain

const W = 120, H = 48; // px of the level that have one line at a time
const LAST = 0.9, SPEED = 330, LONG = 84, PIECE = 6; // s; px/s; px of a line, and of each of its pieces
const FROM = 0.45; // wind that is hard enough. Less than a storm hardly ever is
const CLEAR = 0.85, SHARE = 0.75; // how clear a line is at most; how many of the places have one, each time round
const luck = (a: number, b: number, c: number) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };

/** `level`: how many tiles it is across and down. There is no wind beside it. `pen`: a piece of a line, one px high. */
export function gustLines(level: { w: number; h: number }, v: View, t: number, wind: (x: number, y: number) => WindVec, pen: (x: number, y: number, w: number, a: number) => void) {
  const far = SPEED * LAST + LONG;
  for (let j = Math.floor((v.y - 30) / H); j <= (v.y + v.h + 30) / H; j++) for (let i = Math.floor((v.x - far) / W); i <= (v.x + v.w + far) / W; i++) {
    const turn = t / LAST + luck(i, j, 0), n = Math.floor(turn), age = turn - n;
    if (luck(i, j, n + 1) > SHARE) continue;
    const x0 = (i + luck(i, j, n + 2)) * W, y0 = (j + luck(i, j, n + 3)) * H, blows = wind(x0, y0), hard = Math.min(1, (Math.hypot(blows.x, blows.y) - FROM) / (1 - FROM));
    if (hard <= 0) continue;
    const way = Math.sign(blows.x) || 1, head = x0 + way * SPEED * LAST * age, down = Math.max(-0.3, Math.min(0.3, blows.y / (Math.abs(blows.x) + 0.01))) * way, seen = CLEAR * hard * Math.sin(Math.PI * age);
    for (let k = 0; k < LONG; k += PIECE) {
      const x = head - way * k, y = y0 + (x - x0) * down + 3 * Math.sin(x / 31 + i);
      const wx = y + x / 2, wy = y - x / 2; // on the ground
      if (wx < 0 || wy < 0 || wx > level.w * TILE || wy > level.h * TILE) continue;
      if (x > v.x - PIECE && x < v.x + v.w && y >= v.y && y < v.y + v.h) pen(Math.round(x), Math.round(y), PIECE, seen * (1 - k / LONG));
    }
  }
}
