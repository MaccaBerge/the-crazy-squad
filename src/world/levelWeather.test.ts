import { expect, test } from 'vitest';
import { WEATHER } from '../nature/weather';
import { prevailing } from '../nature/wind';
import { DEFAULT_SKY, leavesIn, puddlesIn, RAINS, readWeather, steadyCloud, steadyRain, WINDS, windOf, writeWeather } from './levelWeather';
import { rainfall } from './rain';

test('the usual weather is left out of the file, odd weather falls back', () => {
  expect(writeWeather(readWeather(undefined))).toBeUndefined();
  expect(readWeather({ rain: 'frogs', wind: 3, blows: 'up' })).toEqual(DEFAULT_SKY);
  expect(writeWeather({ rain: 'heavy', puddles: 'rain', leaves: 'some', wind: 'breeze', blows: 'left', snow: 0, line: 0, drift: 40, builds: false, ice: false })).toEqual({ rain: 'heavy', blows: 'left' });
});

test('weather that lasts falls as hard as the editor shows it, at any moment', () => {
  for (const r of RAINS) if (steadyRain(r) !== undefined) for (const t of [0, 35, 80]) expect(rainfall(t, r)).toBe(steadyRain(r));
  expect(rainfall(35, 'natural')).toBe(rainfall(35, null));
  expect([steadyCloud('clear'), steadyCloud('natural')]).toEqual([0, 0]);
  expect(steadyCloud('cloudy')).toBeGreaterThan(steadyCloud('drizzle'));
});

test('the usual wind is the one isometric levels always had, and it can blow the other way', () => {
  const { windBase, windGust, gustEvery, windDir, windVeer, windHold, windRush } = WEATHER.sunny;
  expect(windOf(DEFAULT_SKY)).toEqual({ windBase, windGust, gustEvery, windDir, windVeer, windHold, windRush });
  for (const wind of WINDS) for (const t of [0, 20, 60]) {
    expect(Math.cos(prevailing(t, windOf({ ...DEFAULT_SKY, wind })))).toBeGreaterThan(0);
    expect(Math.cos(prevailing(t, windOf({ ...DEFAULT_SKY, wind, blows: 'left' })))).toBeLessThan(0);
  }
});

test('puddles follow the rain, always lie there, or never do', () => {
  expect(readWeather({ puddles: 'lakes' }).puddles).toBe('rain');
  expect(writeWeather({ ...DEFAULT_SKY, puddles: 'always' })).toEqual({ puddles: 'always' });
  expect([puddlesIn({ puddles: 'rain' }, 0.3), puddlesIn({ puddles: 'none' }, 1)]).toEqual([0.3, 0]);
  expect(puddlesIn({ puddles: 'always' }, 0)).toBeGreaterThan(0.5);
});

test('a level can have no leaves in the wind, some or many', () => {
  expect(readWeather({ leaves: 'all' }).leaves).toBe('some');
  expect(writeWeather({ ...DEFAULT_SKY, leaves: 'many' })).toEqual({ leaves: 'many' });
  expect(leavesIn({ leaves: 'none' })).toBe(0);
  expect(leavesIn({ leaves: 'many' })).toBeGreaterThan(leavesIn({ leaves: 'some' }));
});
