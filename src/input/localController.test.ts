import { expect, test } from 'vitest';
import { lastDevice, PadReader } from './gamepad';
import { BUFFER_MS, LocalController } from './localController';

test('movement comes from held keys, opposite keys cancel', () => {
  const c = new LocalController();
  c.keyDown('KeyD', false, 0);
  c.keyDown('ArrowUp', false, 0);
  expect(c.getIntent(0).move).toEqual({ x: 1, y: -1 });
  c.keyDown('KeyA', false, 0);
  expect(c.getIntent(0).move).toEqual({ x: 0, y: -1 });
  c.keyUp('ArrowUp');
  expect(c.getIntent(0).move).toEqual({ x: 0, y: 0 });
});

test('presses are buffered, expire, and fire once when consumed', () => {
  const c = new LocalController();
  c.keyDown('KeyJ', false, 1000);
  expect(c.getIntent(1000 + BUFFER_MS).pressed.has('attack')).toBe(true);
  expect(c.getIntent(1001 + BUFFER_MS).pressed.has('attack')).toBe(false);
  c.keyDown('Digit3', false, 2000);
  c.consume('swap3');
  expect(c.getIntent(2000).pressed.has('swap3')).toBe(false);
});

test('E uses the ability, also while sprinting', () => {
  const c = new LocalController();
  c.keyDown('KeyE', true, 0);
  expect([...c.getIntent(0).pressed]).toEqual(['ability1']);
});

test('clear releases everything (window lost focus)', () => {
  const c = new LocalController();
  c.keyDown('KeyW', false, 0);
  c.keyDown('KeyE', false, 0);
  c.keyDown('ShiftLeft', true, 0);
  c.clear();
  expect(c.getIntent(0)).toEqual({ move: { x: 0, y: 0 }, sprint: false, attackHeld: false, guard: false, pressed: new Set() });
});

test('sprint is on while either Shift key is held', () => {
  const c = new LocalController();
  expect(c.getIntent(0).sprint).toBe(false);
  c.keyDown('ShiftLeft', true, 0);
  expect(c.getIntent(0).sprint).toBe(true);
  c.keyUp('ShiftLeft');
  c.keyDown('ShiftRight', true, 0);
  expect(c.getIntent(0).sprint).toBe(true);
  c.keyUp('ShiftRight');
  expect(c.getIntent(0).sprint).toBe(false);
});

/** A fake pad: set `buttons` (indices held) and `axes`, then read. */
const fakePad = () => {
  const state = { buttons: new Set<number>(), axes: [0, 0] };
  const pad = () => [{ connected: true, axes: state.axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: state.buttons.has(i) })) } as unknown as Gamepad];
  return { state, pad };
};

test('gamepad: buttons press once, the stick is analog past a deadzone, keys win', () => {
  const { state, pad } = fakePad();
  const c = new LocalController(new PadReader(pad));
  state.buttons.add(0); // A
  expect(c.getIntent(0).pressed.has('attack')).toBe(true);
  c.consume('attack');
  expect(c.getIntent(10).pressed.has('attack')).toBe(false); // still held: not a new press
  state.axes = [0.1, 0]; // drift
  expect(c.getIntent(20).move).toEqual({ x: 0, y: 0 });
  state.axes = [0.6, 0];
  expect(c.getIntent(30).move.x).toBeCloseTo(0.5);
  c.keyDown('KeyA', false, 40);
  expect(c.getIntent(40).move).toEqual({ x: -1, y: 0 });
  state.buttons.add(7); // RT
  expect(c.getIntent(50).sprint).toBe(true);
});

test('gamepad: a button held through a menu is not a new press after clearPresses', () => {
  const { state, pad } = fakePad();
  const c = new LocalController(new PadReader(pad));
  state.buttons.add(9); // Start, held while the pause menu resumes
  c.clearPresses();
  expect(c.getIntent(0).pressed.has('pause')).toBe(false);
});

test('gamepad: sprint needs the stick pushed well over, and presses mark the pad as last used', () => {
  const { state, pad } = fakePad();
  const c = new LocalController(new PadReader(pad));
  state.buttons.add(7); // RT
  state.axes = [0.5, 0];
  expect(c.getIntent(0).sprint).toBe(false);
  state.axes = [1, 0];
  expect(c.getIntent(0).sprint).toBe(true);
  expect(lastDevice.pad).toBe(true);
  c.keyDown('KeyW', false, 0);
  expect(lastDevice.pad).toBe(false);
});
