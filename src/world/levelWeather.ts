// A level's weather: what falls from the sky, and the wind. The game (valleyWeather.ts, LevelScene) and the level editor
// (editor/weatherPreview.ts) both read it from here. No Phaser.

import { MAX_HEIGHT } from './iso';
import { WEATHER, type WindParams } from '../nature/weather';

export const RAINS = ['natural', 'clear', 'cloudy', 'drizzle', 'heavy', 'blizzard'] as const;
/** `natural`: showers come and go by themselves, every minute and a half. The others last. On a level with snow, it snows. `blizzard`: as hard as it can, in a storm, and one hardly sees. */
export type Rain = (typeof RAINS)[number];
export const WINDS = ['still', 'breeze', 'windy', 'storm'] as const;
export type Wind = (typeof WINDS)[number];

export const PUDDLES = ['rain', 'always', 'none'] as const;
/** `rain`: they fill when it rains and dry up after. `always`: they lie there in dry weather too. Only the Painterly Twilight look has them. */
export type Puddles = (typeof PUDDLES)[number];

export const LEAVES = ['none', 'some', 'many'] as const;
/** How many leaves come off the trees and blow away. The harder the wind, the more. Only the Painterly Twilight look has them. */
export type Leaves = (typeof LEAVES)[number];

export interface LevelWeather {
  rain: Rain;
  puddles: Puddles;
  leaves: Leaves;
  wind: Wind;
  blows: 'right' | 'left';
  /** How much snow lies in the whole level, 0 to 100, and the height it starts at, in steps: 0 for everywhere. Only the Painterly Twilight look has them. */
  snow: number;
  line: number;
  /** How much of it the wind piles up beside what stands there, 0 to 100, on the side it blows towards. */
  drift: number;
  /** The game begins without it. It builds up to `snow` while it snows, and melts slowly when it doesn't. */
  builds: boolean;
  /** Ponds and rivers are frozen, where nothing else was painted on them. */
  ice: boolean;
}
/** What a level has when its file doesn't say. */
export const DEFAULT_SKY: Readonly<LevelWeather> = { rain: 'natural', puddles: 'rain', leaves: 'some', wind: 'breeze', blows: 'right', snow: 0, line: 0, drift: 40, builds: false, ice: false };

/** Reads the `weather` key of a level file. Anything missing or odd becomes the default. */
export function readWeather(data: unknown): LevelWeather {
  const w = (data && typeof data === 'object' ? data : {}) as Partial<LevelWeather>;
  const whole = (n: unknown, most: number) => (typeof n === 'number' && n > 0 ? Math.min(most, Math.round(n)) : 0);
  return {
    rain: RAINS.includes(w.rain as Rain) ? w.rain! : DEFAULT_SKY.rain,
    puddles: PUDDLES.includes(w.puddles as Puddles) ? w.puddles! : DEFAULT_SKY.puddles,
    leaves: LEAVES.includes(w.leaves as Leaves) ? w.leaves! : DEFAULT_SKY.leaves,
    wind: WINDS.includes(w.wind as Wind) ? w.wind! : DEFAULT_SKY.wind,
    blows: w.blows === 'left' ? 'left' : 'right',
    snow: whole(w.snow, 100),
    line: whole(w.line, MAX_HEIGHT),
    drift: w.drift === undefined ? DEFAULT_SKY.drift : whole(w.drift, 100),
    builds: w.builds === true,
    ice: w.ice === true,
  };
}

/** Only what differs from the usual, or undefined. */
export function writeWeather(w: LevelWeather): Partial<LevelWeather> | undefined {
  const changed = (Object.keys(DEFAULT_SKY) as (keyof LevelWeather)[]).filter((k) => w[k] !== DEFAULT_SKY[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, w[k]])) : undefined;
}

const LIKE = { still: WEATHER.calm, breeze: WEATHER.sunny, windy: WEATHER.breezy, storm: WEATHER.storm } satisfies Record<Wind, WindParams>;
/** The wind as everything that sways reads it. */
export function windOf({ rain, wind, blows }: LevelWeather): WindParams {
  const { windBase, windGust, gustEvery, windDir, windVeer, windHold, windRush } = LIKE[rain === 'blizzard' ? 'storm' : wind];
  return { windBase, windGust, gustEvery, windDir: blows === 'left' ? 180 - windDir : windDir, windVeer, windHold, windRush };
}

/** How much falls in weather that lasts. Undefined when it comes and goes. */
export const steadyRain = (r: Rain) => ({ natural: undefined, clear: 0, cloudy: 0, drizzle: 0.25, heavy: 1, blizzard: 1 })[r];
/** How grey the sky is in weather that lasts. */
export const steadyCloud = (r: Rain) => (r === 'cloudy' ? 0.85 : steadyRain(r) ?? 0);
/** How many times as many leaves as in the first levels, whose trees were bigger on the screen. */
export const leavesIn = ({ leaves }: Pick<LevelWeather, 'leaves'>) => ({ none: 0, some: 2, many: 7 })[leaves];
/** How far rivers have risen, 0 to 1, from what the rain has left. Drizzle hardly moves them, and they are the first to fall again. */
export const swollen = (left: number) => Math.max(0, (left - 0.4) / 0.6);
/** How full the puddles are, from what the rain has left in them. */
export const puddlesIn = ({ puddles }: Pick<LevelWeather, 'puddles'>, left: number) => (puddles === 'none' ? 0 : puddles === 'always' ? Math.max(0.8, left) : left);
