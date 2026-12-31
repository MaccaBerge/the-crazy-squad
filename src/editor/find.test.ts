import { expect, test } from 'vitest';
import { LOOKS } from '../world/levelFile';
import { entries, find, SUGGESTED, WORDS } from './find';
import { homeOf, offered, PLACEABLE, TOOLS, toolOf, toolsFor } from './tools';

const names = (q: string, look: (typeof LOOKS)[number] = 'painterly', indoors = false) => find(q, entries(look, indoors)).map((e) => e.name);

test('general words find every kind, in one and in many', () => {
  expect(names('tree').slice(0, 4)).toEqual(['Spruce', 'Windswept pine', 'Silver birch', 'Old oak']);
  expect(names('trees')).toEqual(names('tree'));
  expect(names('dogs')).toEqual(expect.arrayContaining(['K9 cop', 'Bruiser', 'Heavy gunner', 'Long shot', 'Mad bomber']));
  expect(names('berries')).toEqual(expect.arrayContaining(['Blueberry', 'Berry bush']));
  expect(names('secret')).toEqual(expect.arrayContaining(['Hidden path', 'Cracked wall', 'Treat chest', 'Cat treat']));
  expect(names('tree', 'valley')).toEqual(expect.arrayContaining(['Spruce', 'Birch']));
});

test('its own name comes first, and every word has to fit', () => {
  expect(names('spruce')[0]).toBe('Spruce');
  expect(names('dead tree')).not.toContain('Old oak');
  expect(names('dead tree')).toContain('Stump');
  expect([names('xyz'), names('  ')]).toEqual([[], []]);
});

test('the names tools had before lead to where they are now', () => {
  const to = (q: string) => find(q, entries('painterly', false))[0].to;
  expect(to('weather').settings ?? to('rain').settings).toBe('weather');
  expect(to('music').settings).toBe('sound');
  expect(to('bigger').settings).toBe('size');
  expect(to('copy').mode).toBe('select');
  expect(to('checks').checks).toBe(true);
  expect(to('heights').over).toBe('height');
  expect(to('hitbox').over).toBe('feet');
  expect(to('keyboard').editor).toBe('keys');
  expect(to('invite').editor).toBe('people');
  expect(to('github').editor).toBe('mac');
  expect(to('release notes').editor).toBe('news');
  expect(to('version').editor).toBe('news');
  expect(to('approve').share).toBe(true);
});

test('only what can be used here is found', () => {
  expect(names('snow')).toContain('Snow');
  expect(names('christmas', 'painterly', true)).not.toContain('Snow');
  expect(names('tree', 'painterly', true)).not.toContain('Spruce');
  expect(names('bed', 'painterly', true)[0]).toBe('Bed');
  expect(names('bed')).not.toContain('Bed');
  for (const look of LOOKS) for (const inside of [false, true]) for (const e of entries(look, inside)) if (e.to.mode) expect(toolsFor(inside).map((t) => t.id), e.name).toContain(toolOf(e.to.mode));
});

test('everything that can be placed has words and a home', () => {
  for (const k of PLACEABLE) expect([k, WORDS[k].trim().length > 0, TOOLS.some((t) => t.id === toolOf(homeOf(k)))]).toEqual([k, true, true]);
  const all = [...entries('painterly', false), ...entries('painterly', true)].map((e) => e.name);
  for (const s of SUGGESTED) expect(all).toContain(s);
  expect(PLACEABLE.filter((k) => offered(k, false, 'painterly')).length).toBeGreaterThan(40);
});
