// The light of what comes from the asset library: where it stands in the level, and the glow round it. No Phaser.

import type { Glow } from '../../library/extras';
import { LAMP_COLOURS, type Lamp } from '../lighting';
import type { Flora, FloraId } from './pack';
import { turned } from './turn';
import { nearest } from './moment';
import type { Dot, PoolOfLight } from './stage';

/** A light as it is on the picture, on something whose foot is at (x, y) on screen, on ground of height z. */
export function lampOn(a: Flora, g: Glow, at: { x: number; y: number; z: number }, flip = false, turn = 0): Lamp {
  const side = g.at[0] - a.anchor[0], [along, down] = turned([flip ? -side : side, g.at[1] - a.anchor[1]], turn), up = -down;
  return { x: at.x + along, y: at.y + Math.max(0, -up), z: at.z, kind: 'lantern', own: { height: Math.max(4, up), reach: g.reach, bright: g.bright / 100, steady: g.steady, always: g.always, ...LAMP_COLOURS[g.colour] } };
}
export const lampsOn = (a: Flora, at: { x: number; y: number; z: number }, flip = false, turn = 0): Lamp[] => glowsOf(a).map((g) => lampOn(a, g, at, flip, turn));

// ---------- what is painted as if it shines ----------

const SHINES = /\b(lamps?|lanterns?|lights?|floodlight|torch|candles?|(camp)?fire|brazier|beacon|furnace|cauldron)\b/i;
/** Its painted windows, flames and lamps shine when it gets dark: buildings, and things that are named for their light. */
export const shines = (a: Flora) => !!a.card && !a.wind && (!!a.card.lights || a.card.group === 'building' || (a.card.group === 'prop' && SHINES.test([a.card.id.replace(/-/g, ' '), a.card.name, ...a.card.words].join(' '))));
/** A colour of lit glass and fire. The shader has the same rule (glsl.ts). */
const bright = (r: number, g: number, b: number) => r > 247 && g > 140 && r - b > 107;

const found = new Map<FloraId, Glow[]>();
const NEAR = 4, LEAST = 6, MOST = 2; // px between two that belong together; the smallest window; lights on one picture
/** Reads off its picture where it shines, for those nobody has given a light by hand. `px`: rgba, `w` wide, with the picture at its left. */
export function findGlows(a: Flora, px: ArrayLike<number>, w: number) {
  const on: [number, number][] = [], groups: [number, number][][] = [];
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = (y * w + x) * 4; if (px[i + 3] > 200 && bright(px[i], px[i + 1], px[i + 2])) on.push([x, y]); }
  while (on.length) {
    const group = [on.pop()!];
    for (const [x, y] of group) for (let i = on.length - 1; i >= 0; i--) if (Math.abs(on[i][0] - x) <= NEAR && Math.abs(on[i][1] - y) <= NEAR) group.push(...on.splice(i, 1));
    if (group.length >= LEAST) groups.push(group);
  }
  const middle = (g: [number, number][], k: 0 | 1) => Math.round(g.reduce((n, p) => n + p[k], 0) / g.length), house = a.card?.group === 'building';
  found.set(a.id, groups.sort((p, q) => q.length - p.length).slice(0, MOST).map((g): Glow => ({ at: [middle(g, 0), middle(g, 1)], colour: 'amber', reach: Math.min(96, Math.round(40 + 7 * Math.sqrt(g.length))), bright: house ? 70 : 90, steady: house, always: false })));
}
/** Its lights: those set by hand, or else those its picture shows. */
export const glowsOf = (a: Flora): readonly Glow[] => a.card?.lights ?? found.get(a.id) ?? [];

/** The glow in the air right round it: two soft discs, in rows so they never lie over themselves. */
export function haloOf(l: Lamp, pool: PoolOfLight): Dot[] {
  if (!l.own || pool.power < 0.02) return [];
  const c = nearest(l.own.air), x = Math.round(l.x), y = Math.round(l.y - l.own.height), out: Dot[] = [], most = Math.max(3, Math.min(14, Math.round(l.own.reach / 9)));
  for (const [r, a] of [[most, 0.13], [Math.max(2, Math.round(most * 0.5)), 0.2]]) for (let j = -r; j <= r; j++) {
    const half = Math.floor(Math.sqrt((r + 0.5) ** 2 - j * j));
    out.push({ x: x - half, y: y + j, w: 2 * half + 1, h: 1, c, a: Math.min(0.5, a * pool.power) });
  }
  return out;
}
