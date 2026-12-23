// The weather of the whole level: what falls from the sky, and the wind.

import type { Level } from '../world/levelFile';
import { PUDDLES, RAINS, WINDS, type LevelWeather, type Puddles, type Rain, type Wind } from '../world/levelWeather';
import { hasSnow } from '../world/snow';
import type { LevelDoc } from './document';
import { seg } from './widgets';

const RAIN: Record<Rain, [name: string, onSnow: string, about: string]> = {
  natural: ['Changing', 'Changing', 'Showers come and go every minute and a half.'],
  clear: ['Clear', 'Clear', 'It stays dry.'],
  cloudy: ['Cloudy', 'Cloudy', 'Grey and dry. Sunbeams nearly disappear.'],
  drizzle: ['Drizzle', 'Light snow', 'It never stops.'],
  heavy: ['Rain', 'Snowfall', 'It never stops.'],
};
const WIND: Record<Wind, [string, string]> = {
  still: ['Still', 'Hardly a leaf moves.'],
  breeze: ['Breeze', 'Trees and grass sway a little.'],
  windy: ['Windy', 'Gusts run through the trees.'],
  storm: ['Storm', 'Hard gusts, close together.'],
};
const PUDDLE: Record<Puddles, [string, string]> = {
  rain: ['In rain', 'They fill in the rain and dry up after it.'],
  always: ['Always', 'They lie there in dry weather too.'],
  none: ['Never', 'The ground only gets wet.'],
};

export function weatherPanel({ weather, grid, look }: Level): string {
  const snowy = hasSnow(grid) ? 1 : 0;
  return `<section><h3>Falls from the sky</h3><div class="seg wrap" role="group" aria-label="Weather">${RAINS.map((r) => `<button data-act="rain" data-v="${r}" aria-pressed="${r === weather.rain}">${RAIN[r][snowy]}</button>`).join('')}</div>
      <p>${RAIN[weather.rain][2]}${snowy ? ' It snows here instead of raining, because snow lies in the level.' : ''}</p></section>
    ${look === 'painterly' ? `<section><h3>Puddles</h3>${seg('puddles', weather.puddles, PUDDLES.map((p) => [p, PUDDLE[p][0]]), 'Puddles')}<p>${PUDDLE[weather.puddles][1]}</p></section>` : ''}
    <section><h3>Wind</h3>${seg('wind', weather.wind, WINDS.map((w) => [w, WIND[w][0]]), 'Wind')}<p>${WIND[weather.wind][1]}</p>
      <h3>Blows towards</h3>${seg('blows', weather.blows, [['left', 'Left'], ['right', 'Right']], 'Blows towards')}</section>`;
}

export function weatherAct(doc: LevelDoc, what: string, v: string) {
  if (what === 'rain' || what === 'puddles' || what === 'wind' || what === 'blows') doc.edit((l) => { Object.assign(l.weather, { [what]: v } as Partial<LevelWeather>); });
}
