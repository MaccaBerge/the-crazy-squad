import { expect, it } from 'vitest';
import { cardText, readCard, toFlora, type Card } from '../../library/card';
import { carry } from '../../library/carry';
import { effectDots, effectsOn, REACH } from './effects';
import { casts } from './parts';

const base = { format: 1, id: 'fire', name: 'Fire', group: 'prop', frame: [40, 40], foot: [20, 34], blocks: [0.9, 0.9] };
const made = (more: object) => { const { card, wrong } = readCard({ ...base, ...more }); expect(wrong).toEqual([]); return card!; };
const kinds = ['smoke', 'sparks', 'flies', 'drips'];
const all = made({ effects: kinds.map((kind) => ({ kind, at: [25, 10] })), sound: { loop: 'hum' }, shadow: { size: 60, turn: 20 } });

it('keeps the effects, the sound, the shadow and the bend of an asset in its file', () => {
  const c = made({ ...all, group: 'bush', bend: 150 });
  expect(readCard(JSON.parse(cardText(c))).card).toEqual(c);
  expect(c.sound).toEqual({ loop: 'hum', reach: 6, loud: 100 });
  for (const bad of [{ effects: [{ kind: 'fog', at: [1, 1] }] }, { effects: [{ kind: 'smoke', at: [40, 1] }] }, { sound: { loop: 'loud' } }, { shadow: { size: 900 } }, { bend: 0 }, { sound: 'fire' }]) expect(readCard({ ...base, ...bad }).wrong).toHaveLength(1);
});
it('puts them where they are on the picture, also when it is flipped', () => {
  const at = { x: 100, y: 200, z: 0 };
  expect(effectsOn(toFlora(all), at)[0]).toMatchObject({ x: 105, y: 176, ground: 24 });
  expect(effectsOn(toFlora(all), at, true)[0]).toMatchObject({ x: 95, y: 176 });
});
it('goes on as it was while it is dragged on the picture', () => {
  const spots = [[25, 10], [31, 4]].map((at) => effectsOn(toFlora(made({ effects: [{ kind: 'smoke', at }] })), { x: 100, y: 200, z: 0 })[0]), [a, b] = spots.map((e) => effectDots(e, 5, 0, 1).map((d) => [d.x - e.x, d.y - e.y, d.a]));
  expect(b).toEqual(a);
});
it('keeps every effect near where it starts, and the same at the same time', () => {
  for (const e of effectsOn(toFlora(all), { x: 0, y: 0, z: 0 })) {
    let seen = 0;
    for (let t = 0; t < 12; t += 0.13) {
      const dots = effectDots(e, t, 1, 1);
      seen += dots.length;
      expect(effectDots(e, t, 1, 1)).toEqual(dots);
      for (const d of dots) { expect(Math.hypot(d.x - e.x, d.y - e.y)).toBeLessThan(REACH); expect(d.a).toBeGreaterThanOrEqual(0); expect(d.a).toBeLessThanOrEqual(1); }
      if (e.kind === 'flies') expect(effectDots(e, t, 0, 0)).toEqual([]);
    }
    expect(seen).toBeGreaterThan(20);
  }
});
it('lets a shadow be taken away, given and copied', () => {
  expect(casts(toFlora(made({})))).toBe(true);
  expect(casts(toFlora(made({ shadow: { size: 0 } })))).toBe(false);
  expect(casts(toFlora(made({ blocks: [4, 4], shadow: { size: 80 } })))).toBe(true);
  expect(carry(all, ['effects', 'sound', 'air'], made({ foot: [10, 30] }))).toEqual({ effects: kinds.map((kind) => ({ kind, at: [15, 6], amount: 100 })), sound: all.sound, shadow: all.shadow, bend: undefined });
});
