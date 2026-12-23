// What a description can say beyond the picture and its foot: ground that is solid in more than one place, and where it shines.
// Each part reads and writes its own field. Places on the picture are in px from its top left corner.

import { LAMP_COLOURS, type LampColour } from '../world/lighting';

type No = (text: string) => void;
/** Ground nobody walks through, in tiles from the foot: x towards the lower right, y towards the lower left. From x, from y, to x, to y. */
export type Box = [number, number, number, number];
/** A light on the picture. */
export interface Glow {
  at: [number, number];
  colour: LampColour;
  reach: number; // px of the level it lights to either side
  bright: number; // per cent
  steady: boolean; // doesn't flicker
  always: boolean; // by day too
}
export const MOST = { solid: 8, lights: 4 } as const;
export const FAR = 4; // tiles from the foot
export const GLOW_RANGES = { reach: [16, 240], bright: [20, 200] } as const;
export const usualGlow = (at: [number, number]): Glow => ({ at, colour: 'amber', reach: 92, bright: 100, steady: false, always: false });

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const tenth = (n: number) => Math.round(n * 10) / 10 || 0;

function list<T>(data: unknown, name: string, most: number, no: No, read: (d: Record<string, unknown>, no: No) => T): T[] | undefined {
  if (data === undefined) return;
  if (!Array.isArray(data) || !data.length || data.length > most) return no(`"${name}" must be a list of 1 to ${most}. Leave it out when there are none.`), undefined;
  return data.map((d, i) => read((d && typeof d === 'object' ? d : {}) as Record<string, unknown>, (text) => no(`${name}, number ${i + 1}: ${text}`)));
}
/** A spot on the picture. */
function spot(v: unknown, [w, h]: readonly [number, number], no: No): [number, number] {
  const ok = Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) && v[0] >= 0 && v[1] >= 0 && v[0] < w && v[1] < h;
  if (!ok) no('"at" must be a point in the picture, in whole px from its top left corner.');
  return ok ? [v[0], v[1]] : [0, 0];
}
function only(d: Record<string, unknown>, known: readonly string[], no: No) { for (const k of Object.keys(d)) if (!known.includes(k)) no(`"${k.slice(0, 30)}" is not something it has.`); }
function within(v: unknown, name: string, [lo, hi]: readonly [number, number], usual: number, no: No) {
  if (v === undefined) return usual;
  if (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi) return no(`"${name}" must be a whole number from ${lo} to ${hi}.`), usual;
  return v as number;
}
function yes(v: unknown, name: string, no: No) { if (v !== undefined && typeof v !== 'boolean') no(`"${name}" must be true or false.`); return v === true; }

// ---------- solid ground ----------

export function readSolid(data: unknown, no: No): Box[] | undefined {
  return list(data, 'solid', MOST.solid, no, (d, no) => {
    const v = d as unknown as Box, ok = Array.isArray(v) && v.length === 4 && v.every((n) => isNumber(n) && Math.abs(n) <= FAR) && v[2] - v[0] >= 0.0999 && v[3] - v[1] >= 0.0999;
    if (!ok) no(`it must be four numbers from -${FAR} to ${FAR}: from x, from y, to x, to y, each "to" larger than its "from".`);
    return ok ? (v.map(tenth) as Box) : [0, 0, 1, 1];
  });
}
/** How far they go in all, both ways. */
export const extent = (all: readonly Box[]): [number, number] => {
  const [a, b, c, d] = around(all);
  return [tenth(c - a), tenth(d - b)];
};
export const around = (all: readonly Box[]): Box => (all.length ? [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...all.map((b) => b[i]))) as Box : [0, 0, 0, 0]);
/** The ground it stands on, as shapes. */
export const boxesOf = ({ blocks: [a, b], solid }: { blocks: readonly [number, number]; solid?: readonly Box[] }): readonly Box[] => solid ?? (a && b ? [[-a / 2, -b / 2, a / 2, b / 2]] : []);
/** The two fields that say so. One shape round the foot needs no list. */
export function solidFields(all: readonly Box[]): { blocks: [number, number]; solid?: Box[] } {
  const [b] = all;
  if (!b) return { blocks: [0, 0], solid: undefined };
  const plain = all.length === 1 && Math.abs(b[0] + b[2]) < 0.05 && Math.abs(b[1] + b[3]) < 0.05;
  return { blocks: extent(all), solid: plain ? undefined : all.map((x) => x.map(tenth) as Box) };
}

// ---------- light ----------

export function readLights(data: unknown, frame: readonly [number, number], no: No): Glow[] | undefined {
  return list(data, 'lights', MOST.lights, no, (d, no) => {
    only(d, ['at', 'colour', 'reach', 'bright', 'steady', 'always'], no);
    const u = usualGlow([0, 0]), colour = d.colour ?? u.colour;
    if (typeof colour !== 'string' || !Object.hasOwn(LAMP_COLOURS, colour)) no(`"colour" must be one of: ${Object.keys(LAMP_COLOURS).join(', ')}.`);
    return { at: spot(d.at, frame, no), colour: colour as LampColour, reach: within(d.reach, 'reach', GLOW_RANGES.reach, u.reach, no), bright: within(d.bright, 'bright', GLOW_RANGES.bright, u.bright, no), steady: yes(d.steady, 'steady', no), always: yes(d.always, 'always', no) };
  });
}
/** Only what is not as usual. */
function unlike<T extends { at: [number, number] }>(v: T, usual: T): Partial<T> { return Object.fromEntries(Object.entries(v).filter(([k, x]) => k === 'at' || x !== usual[k as keyof T])) as Partial<T>; }
export const writeLights = (all: readonly Glow[]) => all.map((g) => unlike(g, usualGlow(g.at)));
