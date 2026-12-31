// Weather that turns: from what it was to what was chosen, bit by bit, so nothing jumps. The level editor uses it for the
// picture, and the game for changes made while it runs. No Phaser.

import type { WindParams } from '../nature/weather';
import { puddlesIn, steadyCloud, steadyRain, swollen, windOf, type LevelWeather } from './levelWeather';
import { fullPuddles } from './rain';

/** s it takes for the sky, the wet ground, the puddles and the wind to turn. */
export const TURN = { sky: 2.5, wet: 3.5, puddles: 5, wind: 2.5 };
/** The most that rain or cloud changes in a second when the weather is changed in the game. Showers that come by themselves are slower. */
export const RUSH = 1 / TURN.sky;

const smooth = (k: number) => k * k * (3 - 2 * k);
export const toward = (now: number, to: number, by: number) => (now < to ? Math.min(to, now + by) : Math.max(to, now - by));

/** A number that takes `seconds` to become another. Changed again on the way, it goes on from where it is. */
export function turning(seconds: number) {
  let from: number | undefined, to = 0, at = 0, now = 0;
  return (next: number, dt: number) => {
    if (from === undefined || next !== to) (from = now), (to = next), (at = 0);
    at = Math.min(1, at + dt / seconds);
    return (now = at < 1 ? from + (to - from) * smooth(at) : to);
  };
}

const sameWind = (a: WindParams, b: WindParams) => a.windBase === b.windBase && a.windGust === b.windGust && a.gustEvery === b.gustEvery && a.windDir === b.windDir && a.windVeer === b.windVeer && a.windHold === b.windHold && a.windRush === b.windRush;
/** The old wind dies down while the new one rises. Turning the direction round instead would sweep every plant through all of it. */
export class TurningWind {
  private at = 1;
  private was: { wind: WindParams; share: number }[] = [];
  constructor(private to: WindParams) {}
  get done() { return this.at >= 1; }
  /** How much there is of each wind. The one that rises comes last. */
  private get shares() {
    const k = smooth(this.at), own = this.was.find((m) => sameWind(m.wind, this.to))?.share ?? 0;
    return [...this.was.filter((m) => !sameWind(m.wind, this.to)).map(({ wind, share }) => ({ wind, share: share * (1 - k) })), { wind: this.to, share: own + (1 - own) * k }];
  }
  get now(): WindParams { return { ...this.to, mix: this.done ? undefined : this.shares }; }
  turn(to: WindParams) { if (!sameWind(to, this.to)) (this.was = this.done ? [{ wind: this.to, share: 1 }] : this.shares), (this.to = to), (this.at = 0); }
  step(dt: number): WindParams { this.at = Math.min(1, this.at + dt / TURN.wind); return this.now; }
}

/** What the weather is like at one moment. All but the wind from 0 to 1. */
export interface Sky { rain: number; cloud: number; wet: number; pool: number; /** How far rivers have risen. */ swell: number; /** How much of a blizzard it is. */ fury: number; wind: WindParams }
/** Weather that has settled. What comes and goes is left out. */
export function skyOf(w: LevelWeather): Sky {
  const rain = steadyRain(w.rain) ?? 0;
  return { rain, cloud: steadyCloud(w.rain), wet: rain ? 1 : 0, pool: puddlesIn(w, fullPuddles(rain)), swell: swollen(fullPuddles(rain)), fury: w.rain === 'blizzard' ? 1 : 0, wind: windOf(w) };
}

export class TurningSky {
  now: Sky;
  private readonly rain = turning(TURN.sky);
  private readonly cloud = turning(TURN.sky);
  private readonly wet = turning(TURN.wet);
  private readonly pool = turning(TURN.puddles);
  private readonly swell = turning(TURN.puddles);
  private readonly fury = turning(TURN.sky);
  private readonly wind: TurningWind;

  constructor(w: LevelWeather) { (this.wind = new TurningWind(windOf(w))), (this.now = skyOf(w)), this.step(w, Infinity); }

  /** `dt`: Infinity settles it at once, for another level or a moment nobody saw. */
  step(w: LevelWeather, dt: number): Sky {
    const to = skyOf(w);
    this.wind.turn(to.wind);
    return (this.now = { rain: this.rain(to.rain, dt), cloud: this.cloud(to.cloud, dt), wet: this.wet(to.wet, dt), pool: this.pool(to.pool, dt), swell: this.swell(to.swell, dt), fury: this.fury(to.fury, dt), wind: this.wind.step(dt) });
  }
}
