import { expect, test } from 'vitest';
import { completeLevel, loadSave, loadSettings, newSave, validate, writeSave, writeSettings } from './storage';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

test('a written save loads back; no save loads as undefined', () => {
  const s = mem();
  expect(loadSave(s)).toBeUndefined();
  writeSave(newSave('test'), s);
  expect(loadSave(s)).toEqual(newSave('test'));
});

test('a broken save falls back to the backup', () => {
  const s = mem();
  writeSave(newSave('test'), s);
  writeSave({ ...newSave('test'), playTime: 5 }, s);
  s.m.set('crazy-squad/save', '{not json');
  expect(loadSave(s)?.playTime).toBe(0);
});

test('validation drops unknown levels and rejects other versions', () => {
  expect(validate({ ...newSave('test'), unlocked: ['test', 'deleted'], completed: { deleted: { bestTime: 1, collectibles: [] } } }))
    .toEqual(newSave('test'));
  expect(validate({ version: 2 })).toBeUndefined();
  expect(validate(null)).toBeUndefined();
});

test('blocked storage: nothing loads, writes report failure, settings use defaults', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  expect(loadSave(blocked)).toBeUndefined();
  expect(writeSave(newSave('test'), blocked)).toBe(false);
  expect(loadSettings(blocked).shake).toBe('full');
  expect(writeSettings({ version: 1, shake: 'off', music: 7, sfx: 8 }, blocked)).toBe(false);
});

test('settings round-trip, and junk falls back to defaults', () => {
  const s = mem();
  writeSettings({ version: 1, shake: 'reduced', music: 3, sfx: 0 }, s);
  expect(loadSettings(s)).toEqual({ version: 1, shake: 'reduced', music: 3, sfx: 0 });
  s.m.set('crazy-squad/settings', '{"version":1,"shake":"loud"}');
  expect(loadSettings(s).shake).toBe('full');
  s.m.set('crazy-squad/settings', '{"version":1,"shake":"off","music":11,"sfx":2.5}'); // old saves had no volumes; junk ones fall back
  expect(loadSettings(s)).toEqual({ version: 1, shake: 'off', music: 7, sfx: 8 });
});

test('completing a level keeps the best time and unlocks the next one once', () => {
  const save = newSave('a');
  expect(completeLevel(save, 'a', 90, 'b')).toBe(90);
  expect(completeLevel(save, 'a', 120, 'b')).toBe(90);
  expect(completeLevel(save, 'a', 60)).toBe(60);
  expect(save.unlocked).toEqual(['a', 'b']);
  expect(save.completed.a.bestTime).toBe(60);
});

test('a broken save is never copied over a good backup', () => {
  const s = mem();
  writeSave(newSave('test'), s);
  writeSave({ ...newSave('test'), playTime: 7 }, s); // backup = the first save
  s.m.set('crazy-squad/save', '{not json');
  writeSave({ ...newSave('test'), playTime: 9 }, s);
  expect(JSON.parse(s.m.get('crazy-squad/save.bak')!).playTime).toBe(0);
});

test('finished runs add to play time', () => {
  const save = newSave('a');
  completeLevel(save, 'a', 30);
  completeLevel(save, 'a', 45);
  expect(save.playTime).toBe(75);
});

test('an old save gets the level after each completed one unlocked (levels added later)', () => {
  const old = { version: 1, completed: { backyard: { bestTime: 40, collectibles: [] } }, unlocked: ['backyard'], story: {}, playTime: 40 };
  expect(validate(old)?.unlocked).toEqual(['backyard', 'logging-yard']);
});

test('collectibles found add up over finished runs, each once', () => {
  const save = newSave('a');
  completeLevel(save, 'a', 90, undefined, ['3', '7']);
  completeLevel(save, 'a', 80, undefined, ['7', '9']);
  completeLevel(save, 'a', 85);
  expect(save.completed.a.collectibles).toEqual(['3', '7', '9']);
});
