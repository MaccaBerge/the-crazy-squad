import { expect, test } from 'vitest';
import { newLevel, readLevel, toIsoLevel, writeLevel } from './levelFile';
import { readVoice, Soundscape, writeVoice, type Air, type Source } from './levelSound';

const noon: Air = { night: 0, rain: 0, wind: 'still', snowy: false };
const grass = () => newLevel('t', 32).grid;
const fire = (more: Partial<Source> = {}): Source => ({ loop: 'fire', x: 10, y: 10, reach: 6, loud: 100, ...more });

test('a level without sound settings writes nothing about sound, and keeps its old format', () => {
  const file = writeLevel(newLevel('t'));
  expect(file.format).toBe(1);
  expect(file).not.toHaveProperty('sound');
  expect(readLevel(file).sound).toEqual({ music: 'none', nature: true });
});

test('music, quiet nature and placed sounds survive the file, and ask for a newer editor', () => {
  const l = newLevel('t');
  l.sound = { music: 'hunt', nature: false };
  l.things.push({ kind: 'sound-fire', x: 1, y: 1, voice: { reach: 12, loud: 100 } }, { kind: 'sound-wind', x: 2, y: 1 });
  const file = writeLevel(l), back = readLevel(JSON.parse(JSON.stringify(file)));
  expect(file.format).toBe(7);
  expect(back.sound).toEqual(l.sound);
  expect(back.things.slice(1)).toEqual([{ kind: 'sound-fire', x: 1, y: 1, voice: { reach: 12 } }, { kind: 'sound-wind', x: 2, y: 1 }]);
  expect(toIsoLevel(back).sounds).toEqual([{ loop: 'fire', x: 1.5, y: 1.5, reach: 12, loud: 100 }, { loop: 'wind', x: 2.5, y: 1.5, reach: 9, loud: 100 }]);
  for (const change of [(k: typeof l) => { k.sound.music = 'valley'; }, (k: typeof l) => { k.sound.nature = false; }, (k: typeof l) => { k.things.push({ kind: 'sound-birds', x: 1, y: 1 }); }]) {
    const one = newLevel('t');
    change(one);
    expect(writeLevel(one).format).toBe(7);
  }
});

test('odd values in a file become the usual ones', () => {
  const file = { ...writeLevel(newLevel('t')), sound: { music: 'polka', nature: 'yes' } };
  expect(readLevel(file).sound).toEqual({ music: 'none', nature: true });
  expect(readVoice('sound-fire', { reach: 900, loud: NaN })).toEqual({ reach: 24, loud: 100 });
  expect(writeVoice('sound-fire', { reach: 6, loud: 100 })).toBeUndefined();
});

test('a placed sound fades with distance, sits on its own side, and stops at its reach', () => {
  const s = new Soundscape(grass(), [], [], [fire()]), at = (x: number, y: number) => s.heard({ x, y }, noon, false).fire;
  expect(at(10, 10)).toEqual({ loud: 1, pan: 0, clear: 1 });
  expect(at(8, 10).loud).toBeGreaterThan(at(6, 10).loud);
  expect(at(4, 10).loud).toBe(0);
  expect(at(7, 10).pan).toBeGreaterThan(0); // it lies to the right on screen
  expect(at(10, 7).pan).toBeLessThan(0);
  expect(at(7, 7).pan).toBeCloseTo(0); // straight down the screen
});

test('many of a kind are as loud as the nearest', () => {
  const s = new Soundscape(grass(), [], [], [fire(), fire({ x: 11 }), fire({ x: 9 })]);
  expect(s.heard({ x: 10, y: 10 }, noon, false).fire.loud).toBe(1);
});

test('nature follows the water, the hour and the weather', () => {
  const grid = grass();
  for (let y = 0; y < 32; y++) Object.assign(grid.tiles[y * 32 + 4], { ground: 'water', water: true });
  Object.assign(grid.tiles[20 * 32 + 25], { ground: 'water', water: true });
  const s = new Soundscape(grid, [], [{ x: 20, y: 5 }], []), here = (x: number, y: number, air: Partial<Air> = {}) => s.heard({ x, y }, { ...noon, ...air }, true);
  expect(here(5.5, 10).river.loud).toBeGreaterThan(0.5);
  expect(here(16, 10).river.loud).toBe(0);
  expect(here(5.5, 10, { swell: 1 }).river.loud).toBeCloseTo(1.5 * here(5.5, 10).river.loud); // after rain
  expect(here(5.5, 10, { runs: () => 0 }).river.loud).toBeLessThan(0.4 * here(5.5, 10).river.loud); // a pond only laps
  expect(here(6, 10).river.pan).toBeLessThan(0); // it lies to the left
  expect(here(4.5, 10.5).river.pan).toBeCloseTo(0); // on a bridge it is all around
  expect(here(8, 10).river.clear).toBeLessThan(here(6, 10).river.clear); // and dull from afar
  expect(here(26.5, 20.5).river.loud).toBeLessThan(0.2); // one tile of water is no river
  expect(here(20.5, 5.5).fire.loud).toBe(1);
  expect(here(16, 10)).toMatchObject({ birds: { loud: 1 }, crickets: { loud: 0 }, wind: { loud: 0 }, rain: { loud: 0 } });
  expect(here(16, 10, { night: 1 })).toMatchObject({ birds: { loud: 0 }, crickets: { loud: 1 } });
  expect(here(16, 10, { rain: 1, wind: 'storm' })).toMatchObject({ birds: { loud: 0 }, wind: { loud: 1.4 }, rain: { loud: 1 } });
  expect(here(16, 10, { wind: 'storm', gust: 1 }).wind.loud).toBeGreaterThan(1.3 * here(16, 10, { wind: 'storm', gust: 0.4 }).wind.loud); // gusts are heard
  expect(here(16, 10, { rain: 1, snowy: true })).toMatchObject({ birds: { loud: 0 }, rain: { loud: 0 } });
});

test('with nature sounds off, only placed sounds are heard', () => {
  const grid = grass();
  grid.tiles.forEach((t) => Object.assign(t, { ground: 'water', water: true }));
  const heard = new Soundscape(grid, [{ x: 10, y: 10 }], [{ x: 10, y: 10 }], [fire({ loop: 'crickets' })]).heard({ x: 10, y: 10 }, { night: 0, rain: 1, wind: 'storm', snowy: false }, false);
  expect(Object.entries(heard).filter(([, v]) => v.loud > 0).map(([k]) => k)).toEqual(['crickets']);
});
