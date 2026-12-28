import { expect, test } from 'vitest';
import { Mood, type Danger } from './mood';

const calm: Danger = { hunted: Infinity, prowling: Infinity, waiting: Infinity };
const after = (m: Mood, s: number, d: Partial<Danger>) => { for (let t = 0; t < s; t += 1 / 60) m.step(1 / 60, { ...calm, ...d }); return m; };

test('birds go quiet before an ambush, while the music does not give the fight away', () => {
  const m = after(new Mood(), 3, { waiting: 4 });
  expect(m.hush).toBeGreaterThan(0.95);
  expect([m.tense, m.fight]).toEqual([0, 0]);
  expect(after(new Mood(), 3, { waiting: 13 }).hush).toBe(0);
});

test('a dog that has not seen the squad is felt more the closer it is', () => {
  const [far, near] = [14, 10].map((prowling) => after(new Mood(), 5, { prowling }).tense);
  expect(far).toBeGreaterThan(0);
  expect(near).toBeGreaterThan(far * 2);
  expect(after(new Mood(), 3, { prowling: 11 }).hush).toBeGreaterThan(0.95); // the birds know before the dog can see anyone
});

test('the fight is heard at once, lasts a little after, and the birds come back last', () => {
  const m = after(new Mood(), 1, { hunted: 5 });
  expect(m.fight).toBeGreaterThan(0.95);
  expect(after(m, 2, {}).fight).toBeGreaterThan(0.95); // behind a tree for a moment
  after(m, 8, {});
  expect(m.fight).toBeLessThan(0.1);
  expect(m.hush).toBeGreaterThan(m.tense);
  expect(after(m, 40, {}).hush).toBeLessThan(0.02);
});
