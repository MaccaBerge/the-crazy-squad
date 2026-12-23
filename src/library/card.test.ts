import { describe, expect, it } from 'vitest';
import { cardText, isLib, readCard, toFlora, type Card } from './card';
import { solidFields } from './extras';
import { circles } from './shapes';

const oak = { format: 1, id: 'old-oak', name: 'Old oak', group: 'tree', frame: [96, 96], foot: [47, 87], blocks: [0.6, 0.6] };
const wrong = (more: object) => readCard({ ...oak, ...more }).wrong.join(' ');

describe('a description', () => {
  it('fills in what is as usual', () => {
    expect(readCard(oak)).toEqual({ wrong: [], card: { ...oak, frames: 1, speed: 8, cover: false, lies: false, on: 'land', sways: true, mirror: true, fades: true, words: [], rev: 0, retired: false } });
  });
  it('comes back the same from its file', () => {
    for (const more of [{}, { sways: false, cover: true, rev: 3, retired: true }, { group: 'plant', blocks: [0, 0], lies: true, on: 'water', words: ['lily'], made: { by: 'ChatGPT' } }, { group: 'prop', frames: 6, speed: 5, mirror: false }, { group: 'prop', sways: true }, { shows: [1, 2, 90, 95] }]) {
      const { card } = readCard({ ...oak, ...more });
      expect(readCard(JSON.parse(cardText(card!))).card).toEqual(card);
    }
  });
  it('says what is wrong, all at once', () => {
    expect(wrong({ id: 'Old Oak' })).toContain('small letters');
    expect(wrong({ group: 'house' })).toContain('one of');
    expect(wrong({ height: 3 })).toContain('"height"');
    expect(wrong({ foot: [96, 10] })).toContain('outside a picture');
    expect(wrong({ foot: [1.5, 10] })).toContain('whole');
    expect(wrong({ blocks: [1, 0] })).toContain('two numbers above 0');
    expect(wrong({ lies: true })).toContain('walks on it');
    expect(wrong({ blocks: [0, 0], cover: true })).toContain('solid');
    expect(wrong({ made: { by: 4 } })).toContain('"made"');
    expect(readCard({ format: 2 }).wrong.length).toBeGreaterThan(3);
    for (const odd of [null, [], 'oak', 4]) expect(readCard(odd).wrong).toHaveLength(1);
  });
  it('gives an id for levels that nothing else has', () => {
    expect(isLib('lib:old-oak')).toBe(true);
    for (const no of ['old-oak', 'lib:', 'lib:Old', 'lib:a--b', 'lib:../x', 4]) expect(isLib(no)).toBe(false);
  });
});

describe('what the game makes of it', () => {
  const as = (more: object, bounds = [10, 5, 80, 92]) => toFlora({ ...(readCard({ ...oak, ...more }).card as Card), shows: bounds });
  it('fills the ground it stands on with circles, none sticking out', () => {
    expect(circles([0, 0])).toEqual([]);
    expect(circles([0.6, 0.6])).toEqual([[0, 0]]);
    for (const [w, h] of [[1, 1], [2, 0.6], [0.9, 3], [4, 4]]) {
      const all = circles([w, h]);
      expect(Math.max(...all.map(([x]) => Math.abs(x))) + 5).toBeLessThanOrEqual(Math.max(5, w * 8) + 0.1);
      expect(Math.max(...all.map(([, y]) => Math.abs(y))) + 5).toBeLessThanOrEqual(Math.max(5, h * 8) + 0.1);
    }
    expect(circles([2, 0.6]).every(([, y]) => y === 0)).toBe(true);
  });
  it('knows what stands, what lies and what hides the squad', () => {
    expect(as({ cover: true })).toMatchObject({ id: 'lib:old-oak', layer: 'standing', height: 64, fade: true, canopy: true, wind: true });
    expect(as({ group: 'prop', blocks: [0, 0], lies: true })).toMatchObject({ layer: 'ground', height: 0, fade: false, canopy: false, wind: false });
    expect(as({ group: 'plant', blocks: [0, 0] }, [40, 78, 60, 90])).toMatchObject({ layer: 'ground', wind: true });
  });
});

describe('ground that is solid in more than one place, and light', () => {
  const tent = { solid: [[-2, -2, 2, -1.5], [-2, -1.5, -1.5, 2]] };
  it('reads them, and works out how far they go', () => {
    const { card } = readCard({ ...oak, group: 'prop', ...tent, lights: [{ at: [40, 20] }, { at: [1, 1], colour: 'blue', reach: 40, bright: 50, steady: true, always: true }] });
    expect(card).toMatchObject({ blocks: [4, 4], solid: tent.solid, lights: [{ at: [40, 20], colour: 'amber', reach: 92, bright: 100, steady: false, always: false }, { colour: 'blue', always: true }] });
    expect(readCard(JSON.parse(cardText(card!))).card).toEqual(card);
    const all = toFlora(card!).collision;
    expect(all.some(([x, y]) => x > 0 && y > 0)).toBe(false); // the open part
    expect(all.length).toBeGreaterThan(6);
  });
  it('says what is wrong with them', () => {
    expect(wrong({ solid: [] })).toContain('Leave it out');
    expect(wrong({ solid: [[0, 0, -1, 1]] })).toContain('solid, number 1');
    expect(wrong({ solid: [[0, 0, 9, 1]] })).toContain('from -4 to 4');
    expect(wrong({ lights: [{ at: [200, 1] }] })).toContain('a point in the picture');
    expect(wrong({ lights: [{ at: [1, 1], colour: 'gold', size: 3 }] })).toMatch(/"size".*"colour"/);
  });
  it('writes one shape round the foot the short way', () => {
    expect(solidFields([[-1, -0.5, 1, 0.5]])).toEqual({ blocks: [2, 1], solid: undefined });
    expect(solidFields([[0, -0.5, 2, 0.5]])).toEqual({ blocks: [2, 1], solid: [[0, -0.5, 2, 0.5]] });
    expect(solidFields([])).toEqual({ blocks: [0, 0], solid: undefined });
  });
});
