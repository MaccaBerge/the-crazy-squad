// What rises, flies and drips from something out of the asset library: smoke, sparks, fireflies and drops of water. Worked out
// from the time alone, so the game and the level editor show the same without remembering anything. No Phaser.

import type { Effect } from '../../library/extras';
import { usualAir } from './air';
import { glowAt, nearest } from './moment';
import type { Flora } from './pack';
import type { Dot } from './stage';
import { turned } from './turn';

/** An effect as it stands in a level, in projected px. `ground`: how far below it the foot of the picture is. */
export interface Placed extends Effect { x: number; y: number; z: number; ground: number; seed: number }
/** The effects on something whose foot is at (x, y) on screen, on ground of height z. What makes them differ goes by the foot, so one that is dragged on the picture goes on as it was. */
export const effectsOn = (a: Flora, at: { x: number; y: number; z: number }, flip = false, turn = 0): Placed[] => (a.card?.effects ?? []).map((e, i) => {
  const side = e.at[0] - a.anchor[0], [along, down] = turned([flip ? -side : side, e.at[1] - a.anchor[1]], turn), x = Math.round(at.x + along), y = Math.round(at.y + down);
  return { ...e, x, y, z: at.z, ground: Math.max(0, Math.round(-down)), seed: Math.abs(Math.round(at.x) * 7 + Math.round(at.y) * 13 + i * 31) % 997 };
});

const wrap = (n: number) => n - Math.floor(n);
const SMOKE = [nearest(0x9b81a9), nearest(0x7882bb)], EMBER = [nearest(0xfeee80), nearest(0xfc9831), nearest(0xcb4d28)], WATER = nearest(0x9fdcf0);
/** How far any of them gets from where it starts, in px. */
export const REACH = 110;

/** What there is to draw of it now. `wind`: how hard it blows to the right, -1 to 1. `flies`: how many fireflies the hour brings, 0 to 1. */
export function effectDots(e: Placed, t: number, wind: number, flies: number): Dot[] {
  const blown = wind * (1 + 2.5 * wind * wind), out: Dot[] = [], many = (n: number) => Math.max(1, Math.round((n * e.amount) / 100));
  // Each of them starts over at its own time, a little differently every time round.
  const each = (n: number, last: number, draw: (age: number, luck: number, i: number) => void) => { for (let i = 0; i < n; i++) { const turn = t / (last * (0.85 + (i % 4) * 0.1)) + i * 0.618 + e.seed * 0.137; draw(wrap(turn), wrap(Math.sin(i * 12.9 + Math.floor(turn) * 78.2 + e.seed) * 437.5), i); } };
  if (e.kind === 'smoke') each(many(9), 3.6, (age, luck, i) => {
    const size = 2 + Math.round(age * 4), x = e.x + (luck - 0.5) * 4 + Math.sin(age * 5 + i) * 2 + blown * 26 * age * age;
    out.push({ x: Math.round(x - size / 2), y: Math.round(e.y - age * 36 - size), w: size + 1, h: size, c: SMOKE[i % 2], a: 0.34 * Math.min(1, age * 6) * (1 - age) });
  });
  if (e.kind === 'sparks') each(many(7), 1.3, (age, luck, i) => {
    if (luck < 0.25) return; // they come in fits
    out.push({ x: Math.round(e.x + (luck - 0.6) * 18 * age + Math.sin(age * 9 + i * 2) * 2 + blown * 20 * age * age), y: Math.round(e.y - (14 + luck * 20) * age), w: 1, h: age < 0.3 && i % 3 === 0 ? 2 : 1, c: EMBER[Math.min(2, Math.floor(age * 3))], a: Math.min(1, 2.4 * (1 - age)) });
  });
  if (e.kind === 'drips') each(many(2), 1.7, (age, luck) => {
    const fall = Math.sqrt(e.ground / 150) / 1.7, hang = 0.35, x = Math.round(e.x + (luck - 0.5) * Math.min(6, e.amount / 30));
    if (age < hang) return void out.push({ x, y: e.y, w: 1, h: 1, c: WATER, a: age / hang });
    const down = (age - hang) / Math.max(0.01, fall);
    if (down < 1) return void out.push({ x, y: Math.round(e.y + e.ground * down * down), w: 1, h: 2, c: WATER, a: 0.9 });
    const after = (age - hang - fall) / 0.14; // it breaks on the ground
    if (after < 1) for (const s of [-1, 1]) out.push({ x: x + Math.round(s * (1 + after * 3)), y: Math.round(e.y + e.ground - 3 * after * (1 - after) * 4), w: 1, h: 1, c: WATER, a: 0.8 * (1 - after) });
  });
  if (e.kind === 'flies' && flies > 0) out.push(...glowAt({ ...usualAir('air-flies'), kind: 'air-flies', x: e.x, y: e.y, z: e.z, radius: 26, power: 100, seed: e.seed, count: many(5) }, t, flies));
  return out;
}
