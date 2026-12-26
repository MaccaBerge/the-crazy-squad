// Weather presets, one per level (nature blueprint §2): the wind, and the light the whole level is seen in.

/**
 * Wind settings. `windBase` and `windGust` are 0–1 shares of full strength, `windDir` is degrees (0 = blowing right,
 * 90 = down), and `windVeer` is how many degrees the wind wanders either way of it: light air wanders most.
 */
export interface WindParams {
  windBase: number;
  windGust: number;
  gustEvery: number; // seconds between gusts
  windDir: number;
  windVeer: number;
  /** How much of `windBase` blows all the time, 0–1. The rest comes and goes in waves. */
  windHold: number;
  /** How many times as fast as a light breeze its waves roll and its gusts run. */
  windRush: number;
  /** While the wind turns: the winds that blow at the same time, and how much of each. Together 1. */
  mix?: readonly { wind: WindParams; share: number }[];
}

/**
 * A weather preset: its wind, plus `light`, a colour the whole level is multiplied by (0xffffff leaves the art as drawn),
 * `fog`, how thick the drifting fog banks are (0 = none, 1 = thick) and their colour, and `sun`, how long trees' cast
 * shadows are per pixel of height (0 = a short oval at the foot instead), falling toward `sunDir` degrees (0 = right).
 */
export interface Weather extends WindParams {
  light: number;
  fog: number;
  fogColor: number;
  sun: number;
  sunDir: number;
}

const LIGHT = { windHold: 0.4, windRush: 1 }; // it comes and goes, and gusts pass slowly
const CLEAR = { ...LIGHT, fog: 0, fogColor: 0xffffff, sun: 0, sunDir: 0 }; // no fog, short shadows

export const WEATHER = {
  calm: { ...CLEAR, windBase: 0.05, windGust: 0, gustEvery: 10, windDir: 0, windVeer: 70, light: 0xffffff },
  sunny: { ...CLEAR, windBase: 0.2, windGust: 0.25, gustEvery: 9, windDir: 0, windVeer: 45, light: 0xfff0d8 }, // warm
  golden: { ...CLEAR, windBase: 0.3, windGust: 0.35, gustEvery: 7, windDir: 0, windVeer: 40, light: 0xffe2ac }, // late-afternoon sun, a warm golden grade
  // Misty morning (Fawndell reference): a peach-pink light, low lavender fog banks drifting by, and a low sun that
  // throws long soft shadows down and to the right.
  haze: { ...LIGHT, windBase: 0.15, windGust: 0.15, gustEvery: 10, windDir: 0, windVeer: 50, light: 0xffe4dc, fog: 0.7, fogColor: 0xf4d6ec, sun: 0.6, sunDir: 32 },
  breezy: { ...CLEAR, windBase: 0.4, windGust: 0.4, gustEvery: 6, windDir: 0, windVeer: 35, light: 0xfdfcf6 },
  overcast: { ...CLEAR, windBase: 0.35, windGust: 0.4, gustEvery: 6, windDir: 20, windVeer: 35, light: 0xc6cede }, // a little darker, cool
  storm: { ...CLEAR, windBase: 0.85, windGust: 0.7, gustEvery: 2, windDir: 10, windVeer: 20, windHold: 0.7, windRush: 2.4, light: 0x8590b2 }, // dark, cool
} satisfies Record<string, Weather>;

export type WeatherName = keyof typeof WEATHER;
export const DEFAULT_WEATHER: WeatherName = 'sunny';

export const isWeather = (name: unknown): name is WeatherName => typeof name === 'string' && name in WEATHER;

/** The colour k (0..1) of the way from light `a` to light `b`, per channel: how the light fades when the weather turns. */
export function mixLight(a: number, b: number, k: number) {
  const ch = (c: number, shift: number) => (c >> shift) & 255;
  const mix = (shift: number) => Math.round(ch(a, shift) + (ch(b, shift) - ch(a, shift)) * k) << shift;
  return mix(16) | mix(8) | mix(0);
}
