// Light and air that stand in one place of a Painterly Twilight level: light shafts, moonlight, the shade of leaves, mist,
// fireflies and deep air. Placed and set in the level editor. From Phases 5F and 5J. No Phaser.

export const AIR = {
  'air-beam': { name: 'Light shaft', zone: 0, radius: 50, power: 100, count: 0 },
  'air-moon': { name: 'Moonlight', zone: 1, radius: 70, power: 100, count: 0 },
  'air-canopy': { name: 'Canopy shade', zone: 2, radius: 60, power: 80, count: 0 },
  'air-mist': { name: 'Ground mist', zone: 3, radius: 70, power: 100, count: 0 },
  'air-depth': { name: 'Deep air', zone: 4, radius: 120, power: 80, count: 0 },
  'air-flies': { name: 'Fireflies', zone: -1, radius: 48, power: 100, count: 8 },
} as const;
export type AirKind = keyof typeof AIR;
export const AIR_KINDS = Object.keys(AIR) as AirKind[];
export const isAir = (k: unknown): k is AirKind => typeof k === 'string' && Object.hasOwn(AIR, k);

export interface AirLook {
  name: string; // what the builder calls it; empty: its kind
  on: boolean;
  radius: number; // px of the level, to either side
  power: number; // per cent
  seed: number; // another number, another shape
  count: number; // fireflies only
}
export const AIR_RANGES = { radius: [12, 150], power: [0, 200], seed: [0, 999], count: [1, 40] } as const;

const within = (n: unknown, [lo, hi]: readonly [number, number], usual: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : usual);
export const usualAir = (kind: AirKind): AirLook => ({ name: '', on: true, radius: AIR[kind].radius, power: AIR[kind].power, seed: 0, count: AIR[kind].count });
export function readAir(kind: AirKind, data: unknown): AirLook {
  const a = (data && typeof data === 'object' ? data : {}) as Partial<AirLook>, usual = usualAir(kind);
  return {
    name: typeof a.name === 'string' ? a.name.slice(0, 40) : '', on: a.on !== false,
    radius: within(a.radius, AIR_RANGES.radius, usual.radius), power: within(a.power, AIR_RANGES.power, usual.power), seed: within(a.seed, AIR_RANGES.seed, 0),
    count: kind === 'air-flies' ? within(a.count, AIR_RANGES.count, usual.count) : 0,
  };
}
/** Only what is not as usual, or undefined. */
export function writeAir(kind: AirKind, data: unknown): Partial<AirLook> | undefined {
  const a = readAir(kind, data), usual = usualAir(kind), changed = (Object.keys(usual) as (keyof AirLook)[]).filter((k) => a[k] !== usual[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, a[k]])) : undefined;
}

/** Where it is on screen, in projected px, with its settings. */
export interface AirSpot extends AirLook { kind: AirKind; x: number; y: number; z: number }

/** The fireflies of a spot at a moment: where each is and how bright, 0 to 1. `share`: how many the hour brings. */
export function fliesAt(a: AirSpot, t: number, share: number): { x: number; y: number; f: number }[] {
  const out: { x: number; y: number; f: number }[] = [];
  if (!a.on || a.kind !== 'air-flies') return out;
  for (let n = 0; n < a.count; n++) {
    const i = n * 5 + a.seed * 7, wide = a.radius / 48, f = Math.min(1, share * a.power / 100) * (0.5 + 0.5 * Math.cos(2 * t + i * 7.3)) ** 2;
    if (f < 0.12) continue;
    out.push({ x: Math.round(a.x + wide * (39 * Math.sin(i * 17) + 9 * Math.cos(i + t * 0.74))), y: Math.round(a.y + wide * 17 * Math.sin(i * 3.3) + 5 * Math.sin(i * 4 + t * 0.86)), f });
  }
  return out;
}
