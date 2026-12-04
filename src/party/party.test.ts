import { expect, test } from 'vitest';
import { SQUAD } from '../characters';
import { Party } from './party';
import { defaultStamina } from './stamina';

const fits = () => true;

test('number keys pick a member', () => {
  const p = new Party(SQUAD, { swapCooldown: 0, ...defaultStamina });
  expect(p.targetFor('swap3')).toBe(2);
});

test('previous / next swap goes round the squad, skipping anyone down', () => {
  const p = new Party(SQUAD, { swapCooldown: 0, ...defaultStamina });
  expect(p.targetFor('swapNext')).toBe(1);
  expect(p.targetFor('swapPrev')).toBe(3);
  p.health[1].hp = 0;
  expect(p.targetFor('swapNext')).toBe(2);
  for (const i of [2, 3]) p.health[i].hp = 0;
  expect(p.targetFor('swapNext')).toBe(0); // nobody else up: stays, which trySwap reports as 'same'
});

test('a swap starts the cooldown, which blocks swapping until it runs out', () => {
  const p = new Party(SQUAD, { swapCooldown: 4, ...defaultStamina });
  expect(p.trySwap(1, fits)).toBe('ok');
  expect(p.active.id).toBe('kristian');
  p.tick(3.9);
  expect(p.trySwap(2, fits)).toBe('cooldown');
  p.tick(0.1);
  expect(p.trySwap(2, fits)).toBe('ok');
  expect(p.active.id).toBe('christian');
});

test('swapping to yourself or into a spot that does not fit is refused without using the cooldown', () => {
  const p = new Party(SQUAD, { swapCooldown: 4, ...defaultStamina });
  expect(p.trySwap(0, fits)).toBe('same');
  expect(p.trySwap(1, () => false)).toBe('no-room');
  expect(p.cooldownLeft).toBe(0);
  expect(p.active.id).toBe('marcus');
});

test('each member keeps their own stamina, and off-stage members refill', () => {
  const p = new Party(SQUAD, { swapCooldown: 0, ...defaultStamina });
  for (let i = 0; i < 100; i++) p.tick(0.01, true);
  const tired = p.stamina[0].value;
  expect(tired).toBeLessThan(1);
  p.trySwap(1, fits);
  expect(p.stamina[1].value).toBe(1);
  for (let i = 0; i < 300; i++) p.tick(0.01, false);
  expect(p.stamina[0].value).toBeGreaterThan(tired);
});

test('a downed member can not be swapped to', () => {
  const p = new Party(SQUAD, { swapCooldown: 0, ...defaultStamina });
  p.health[1].take(999, 0);
  expect(p.trySwap(1, fits)).toBe('downed');
});

test('going down forces a swap to the next one standing, ignoring the cooldown, until nobody is left', () => {
  const p = new Party(SQUAD, { swapCooldown: 4, swapSafe: 0.3, ...defaultStamina });
  expect(p.trySwap(1, fits)).toBe('ok');
  expect(p.health[1].take(999, 0)).toBe(0); // still in the swap safety window
  p.health[1].hp = 0;
  expect(p.forceSwap()).toBe(true);
  expect(p.active.id).toBe('christian');
  expect(p.cooldownLeft).toBe(4);
  expect(p.health[2].invulnerable).toBe(true); // the safety window
  for (const i of [0, 2, 3]) p.health[i].hp = 0;
  expect(p.forceSwap()).toBe(false);
});

test('a freeSprint ability makes sprinting free while active, and empties stamina when it ends', () => {
  const p = new Party(SQUAD, { swapCooldown: 0, ...defaultStamina });
  expect(p.trySwap(2, fits)).toBe('ok'); // Christian
  const a = p.abilities[2]!, st = p.stamina[2];
  a.start();
  for (let i = 0; i < 60 * 8; i++) expect(p.tick(1 / 60, true)).toBe(true); // far past drainTime, still sprinting
  expect(st.value).toBe(1);
  a.end();
  expect(p.tick(1 / 60, true)).toBe(false); // ran dry the moment it ended
  expect(st.value).toBe(0);
  expect(st.winded).toBe(true);
});
