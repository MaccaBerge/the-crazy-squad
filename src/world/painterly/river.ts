// Water in a Painterly Twilight level: how deep it is at every corner of a tile, and the picture for that. Codex drew one for each
// way four corners can be deep, shallow or bank (art/codex/twilight-water), and art/packWater.mjs lays them out. No Phaser.

import { isHole, tileAt, type IsoGrid } from '../iso';
import { PASS } from './pack';

export const wet = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return !t || !!t.water || t.ground === 'bridge' || isHole(t); }; // a river runs on past the edge of the map, and of the ground

/** Four ways to draw water, for Marcus to compare: pure water in one clean colour, clear water with a bed one sees, as the puddles are drawn, or with Codex's tiles. */
export type WaterWay = 'pure' | 'clear' | 'puddle' | 'codex';
const WAY = 'crazy-squad/water-kind';
let way: WaterWay | undefined;
export const waterWay = (): WaterWay => (way ??= read());
function read(): WaterWay { try { const is = new URLSearchParams(location.search).get('water') ?? localStorage.getItem(WAY); return is === 'codex' || is === 'puddle' || is === 'clear' ? is : 'pure'; } catch { return 'pure'; } }
/** Whether what lands on the water makes ripples (waves.ts). */
export const rippling = () => waterWay() === 'pure' || waterWay() === 'clear';
export function setWaterWay(to: WaterWay) { way = to; try { localStorage.setItem(WAY, to); } catch { /* it lasts until the page closes */ } }

/** At a corner: water that no bank is near, water beside one, or a corner of dry land. */
export const DEEP = 0, SHALLOW = 1, BANK = 2;
/** How deep the water is at the north, east, south and west corner of a tile. */
export function depthsAt(g: IsoGrid, x: number, y: number): readonly [number, number, number, number] {
  let dry = 0; // the 5 × 5 tiles round it, a bit each
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (!wet(g, x + i - 2, y + j - 2)) dry |= 1 << (j * 5 + i);
  // A corner touches 2 × 2 of them, and has 4 × 4 round it.
  const corner = (i: number, j: number) => { const k = j * 5 + i; return dry & (0b1100011 << (k + 6)) ? BANK : dry & (0b1111_01111_01111_01111 << k) ? SHALLOW : DEEP; };
  return dry ? [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)] : [DEEP, DEEP, DEEP, DEEP];
}

/** Where the picture for a tile is in the sheet. `shore`: some of the ground shows in it. `plain`: the same at every corner. `joined`: put together from other tiles. */
export function waterAt(g: IsoGrid, x: number, y: number): { sx: number; sy: number; shore: boolean; plain: boolean; joined: boolean } {
  const [n, e, s, w] = depthsAt(g, x, y), bank = [n, e, s, w].map((d) => d === BANK);
  // Where a river is one tile wide both corners of a side are bank, and still the water runs on there.
  const through = (a: number, b: number, dx: number, dy: number) => bank[a] && bank[b] && wet(g, x + dx, y + dy);
  const row = (through(0, 3, -1, 0) ? 1 : 0) | (through(1, 2, 1, 0) ? 2 : 0) | (through(0, 1, 0, -1) ? 4 : 0) | (through(3, 2, 0, 1) ? 8 : 0);
  return { sx: PASS.size * (n + 3 * e + 9 * s + 27 * w), sy: (PASS.size / 2) * row, shore: bank.includes(true), plain: n === e && e === s && s === w, joined: row > 0 || !bank.includes(false) };
}
