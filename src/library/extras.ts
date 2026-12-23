// What a description can say beyond the picture and its foot: ground that is solid in more than one place, where it shines, what
// rises from it, what it sounds like and how it stands in the sun and the wind.
// Each part reads and writes its own field. Places on the picture are in px from its top left corner.

import { LAMP_COLOURS, type LampColour } from '../world/lighting';
import { MATERIALS, type Material } from '../world/painterly/materials';
import { LOOPS, VOICE_RANGES, type Loop, type Voice } from '../world/levelSound';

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
/** Something that rises, flies or drips from a spot on the picture. */
export interface Effect { kind: EffectKind; at: [number, number]; amount: number } // per cent
export const EFFECTS = ['smoke', 'sparks', 'flies', 'drips'] as const;
export type EffectKind = (typeof EFFECTS)[number];
/** What is heard near it. */
export interface Hum extends Voice { loop: Loop }
/** Its shadow. Without this it has the usual one for what it is. */
export interface Cast { size: number; turn: number } // per cent of the usual length, and degrees away from the sun's own way
/** How the Nature brush plants it. `often`: per cent of what else grows there. `apart`: tiles between two of them at least. */
export interface Growth { on: Material[]; often: number; apart: number }
export const GROWTH = { often: [10, 500], apart: [0, 12] } as const;
export const usualGrowth = (): Growth => ({ on: ['forest-grass', 'deep-floor'], often: 100, apart: 0 });
export const MOST = { solid: 8, lights: 4, effects: 6 } as const;
export const AMOUNT = [20, 300] as const, SHADOW = { size: [0, 200], turn: [-90, 90] } as const, BEND = [25, 250] as const;
export const HEARD = 6; // tiles, as a campfire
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

// ---------- what rises from it, and what is heard ----------

export function readEffects(data: unknown, frame: readonly [number, number], no: No): Effect[] | undefined {
  return list(data, 'effects', MOST.effects, no, (d, no) => {
    only(d, ['kind', 'at', 'amount'], no);
    if (!EFFECTS.includes(d.kind as EffectKind)) no(`"kind" must be one of: ${EFFECTS.join(', ')}.`);
    return { kind: d.kind as EffectKind, at: spot(d.at, frame, no), amount: within(d.amount, 'amount', AMOUNT, 100, no) };
  });
}
export const writeEffects = (all: readonly Effect[]) => all.map(({ kind, at, amount }) => ({ kind, at, ...(amount === 100 ? {} : { amount }) }));

const inside = (data: unknown, name: string, known: readonly string[], no: No): Record<string, unknown> | undefined => {
  if (data === undefined) return;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return no(`"${name}" must be { ... } with ${known.map((k) => `"${k}"`).join(', ')}.`), undefined;
  only(data as Record<string, unknown>, known, (text) => no(`${name}: ${text}`));
  return data as Record<string, unknown>;
};
export function readHum(data: unknown, no: No): Hum | undefined {
  const d = inside(data, 'sound', ['loop', 'reach', 'loud'], no);
  if (!d) return;
  if (!LOOPS.includes(d.loop as Loop)) no(`sound: "loop" must be one of: ${LOOPS.join(', ')}.`);
  return { loop: d.loop as Loop, reach: within(d.reach, 'reach', VOICE_RANGES.reach, HEARD, no), loud: within(d.loud, 'loud', VOICE_RANGES.loud, 100, no) };
}
export const writeHum = ({ loop, reach, loud }: Hum) => ({ loop, ...(reach === HEARD ? {} : { reach }), ...(loud === 100 ? {} : { loud }) });

// ---------- sun and wind ----------

export function readCast(data: unknown, no: No): Cast | undefined {
  const d = inside(data, 'shadow', ['size', 'turn'], no);
  return d && { size: within(d.size, 'size', SHADOW.size, 100, no), turn: within(d.turn, 'turn', SHADOW.turn, 0, no) };
}
export const writeCast = ({ size, turn }: Cast) => ({ size, ...(turn ? { turn } : {}) });
export const readBend = (data: unknown, no: No): number | undefined => (data === undefined || data === 100 ? undefined : within(data, 'bend', BEND, 100, no));

// ---------- the Nature brush ----------

export function readGrowth(data: unknown, no: No): Growth | undefined {
  const d = inside(data, 'grows', ['on', 'often', 'apart'], no);
  if (!d) return;
  const { on } = d;
  if (!Array.isArray(on) || !on.length || !on.every((m) => MATERIALS.includes(m))) no(`grows: "on" must be a list with some of: ${MATERIALS.join(', ')}.`);
  return { on: MATERIALS.filter((m) => Array.isArray(on) && on.includes(m)), often: within(d.often, 'often', GROWTH.often, 100, no), apart: within(d.apart, 'apart', GROWTH.apart, 0, no) };
}
export const writeGrowth = ({ on, often, apart }: Growth) => ({ on, ...(often === 100 ? {} : { often }), ...(apart ? { apart } : {}) });
