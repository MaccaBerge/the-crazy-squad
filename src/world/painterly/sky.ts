// The light of a Painterly Twilight level at any hour: five skies, Dawn, Daylight, Golden evening, Painterly Twilight and
// Moonlit night, and everything between them. The art was painted in the light of Painterly Twilight, so there it is left as it is. The sun and the moon are the game's own (valleyClock.ts). From Phases 5F to 5H. No Phaser.

import { phaseAt, type LevelLight } from '../lighting';
import { shadowAt } from '../valleyClock';
import data from './presets.json';

export interface Style {
  slope: number;
  open: number; // how far the light opens up dark colours, 0 to 1: the art is painted at dusk, and by day its shade is bright too
  gain: number[]; // what the ground's colours are multiplied by
  lift: number[]; // and what is added
  stand: number[]; // the same two for all that stands on it: plants, houses, people
  raise: number[];
  sun: number[]; // the bright edge that the sun or the moon gives what stands
  dark: number; // how much light lamps and windows give, 0 to 1, and how clear the stars are
  rim: number[];
  warm: number[];
  pool: number;
  edge: number;
  tint: number[]; // the colour of a light shaft
  rays: number;
  flies: number;
  fog: number;
}
export interface Preset { name: string; hour: number; shadows: number; /** Only holds the light on its way from one sky to the next; nobody picks it. */ between?: boolean; style: Style }
const STOPS = data.presets as Preset[];
/** The skies one can pick, in the order of the day. */
export const PRESETS = STOPS.filter((p) => !p.between);
/** The sky the art was painted in. */
export const TWILIGHT = PRESETS.find((p) => p.name === 'Painterly Twilight')!;
export const NIGHT = PRESETS[PRESETS.length - 1];

/** What a puddle shows of the sky at each stop: straight overhead, and the pale clouds in it. Squad 64 colours. */
const DAY = [[34, 139, 170], [185, 250, 254]], DEEP = [[8, 42, 78], [66, 93, 191]];
const SKIES = [DEEP, [[102, 81, 116], [237, 152, 114]], DAY, DAY, DAY, [[139, 62, 71], [252, 152, 49]], [[12, 73, 114], [76, 182, 207]], DEEP];

const mix = (a: Style, b: Style, k: number) => Object.fromEntries((Object.keys(a) as (keyof Style)[]).map((key) => {
  const from = a[key], to = b[key];
  return [key, Array.isArray(from) ? from.map((v, i) => v + ((to as number[])[i] - v) * k) : from + ((to as number) - from) * k];
})) as unknown as Style;

/** The approved sky at an hour, eased from one preset to the next, and round midnight. */
export function sample(hour: number): { style: Style; shadows: number; skies: number[][] } {
  const h = ((hour % 24) + 24) % 24, last = STOPS.length - 1;
  const i = h < STOPS[0].hour ? last : STOPS.filter((p) => h >= p.hour).length - 1, a = STOPS[i], b = STOPS[(i + 1) % STOPS.length];
  const span = (b.hour - a.hour + 24) % 24, u = ((h - a.hour + 24) % 24) / span, k = u * u * (3 - 2 * u);
  return { style: mix(a.style, b.style, k), shadows: a.shadows + (b.shadows - a.shadows) * k, skies: SKIES[i].map((c, n) => c.map((v, j) => v + (SKIES[(i + 1) % STOPS.length][n][j] - v) * k)) };
}
/** The hour of a phase of the sky clock: phaseAt, the other way. */
export function hourAt(phase: number): number {
  const p = ((phase % 4) + 4) % 4, stops = [5, 12, 19, 24, 29], i = Math.min(3, Math.floor(p));
  return (stops[i] + (stops[i + 1] - stops[i]) * (p - i)) % 24;
}

/** How dark it is at a phase of the clock, 0 to 1. */
export const darkAt = (phase: number) => sample(hourAt(phase)).style.dark;

export interface Air { open: number; gain: number[]; lift: number[]; stand: number[]; raise: number[]; sunlit: number[]; dark: number; tint: number[]; shade: number; rays: number; fog: number; flies: number; slope: number; /** Overhead, and its clouds, for what water mirrors. */ skies: number[][]; /** How much of the sky clouds cover, 0 to 1. */ cover: number; sun: ReturnType<typeof shadowAt> }

/** All the shader wants to know about the hour, with the level's own dials on it. Dials as usual change nothing. */
export function airAt(l: LevelLight, phase: number, cloud = 0): Air {
  const { style, shadows, skies } = sample(hourAt(phase)), sun = shadowAt(phase), pc = (n: number) => n / 100, open = 1 - 0.85 * cloud;
  const warm = pc(l.warmth), bright = pc(l.brightness), grey = (c: number[]) => { const m = (c[0] + c[1] + c[2]) / 3; return c.map((v) => v + (m - v) * 0.5 * cloud); };
  const tone = [1 + 0.16 * warm, 1 + 0.02 * warm, 1 - 0.16 * warm].map((v) => v * (1 + (bright > 0 ? 0.6 : 0.55) * bright));
  return {
    open: Math.max(0, Math.min(1.2, style.open * (1 - 0.6 * cloud) + (bright > 0 ? 0.25 * bright : 0))), stand: grey(style.stand).map((v, i) => v * tone[i] * (1 - 0.12 * cloud)), raise: style.raise.map((v) => v * (1 + bright)), sunlit: style.sun.map((v) => v * pc(l.beams) * open), dark: style.dark,
    gain: grey(style.gain).map((v, i) => v * tone[i] * (1 - 0.12 * cloud)), lift: style.lift.map((v) => v * (1 + bright)), tint: style.tint,
    shade: Math.min(1.4, sun.strength * pc(shadows) * pc(l.shadows) * 1.55 * open), rays: style.rays * Math.min(1, sun.strength * 5) * pc(l.beams) * open,
    fog: l.mist === 'none' ? 0 : style.fog * pc(l.haze) * (l.mist === 'thick' ? 1.9 : 1), flies: style.flies * pc(l.motes) * (1 - cloud * 0.5), slope: 1.52 * Math.sin(sun.angle) / Math.sin(0.9), skies: skies.map((c) => c.map((v, i) => v * tone[i] * (1 - 0.15 * cloud))), cover: cloud, sun,
  };
}

/** What a new Painterly level starts in: the approved Painterly Twilight, standing still. */
export const PAINTERLY_LIGHT = (usual: LevelLight, hour = TWILIGHT.hour): LevelLight => ({ ...usual, time: hour, moves: false, warmth: 0, brightness: 0, haze: 100, shadows: 100, beams: 100, motes: 100, mist: 'natural' });
export const presetNow = (l: LevelLight) => PRESETS.find((p) => Math.abs(p.hour - l.time) < 0.02);
export const phaseOf = phaseAt;
