import type { Action } from './actions';
import type { PadButton } from './gamepad';

// Physical key positions (KeyboardEvent.code), so WASD stays put on Nordic and other layouts.
// 'Shift+X' only matches with Shift held; plain 'X' matches with or without it.
export const MOVE_KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

/** Held, not pressed: sprinting lasts while one of these is down. */
export const SPRINT_KEYS = ['ShiftLeft', 'ShiftRight'];

export const ACTION_KEYS: Record<Action, string[]> = {
  attack: ['KeyJ', 'Space'],
  ability1: ['KeyE'],
  ability2: ['KeyL'],
  interact: ['KeyF'],
  swap1: ['Digit1'],
  swap2: ['Digit2'],
  swap3: ['Digit3'],
  swap4: ['Digit4'],
  swapPrev: [],
  swapNext: [],
  pause: ['Escape', 'KeyP'],
};

/** Gamepad buttons per action (players blueprint §4). Moving is the left stick or d-pad; sprint is held. */
export const PAD_ACTIONS: Record<Action, PadButton[]> = {
  attack: ['A'],
  ability1: ['X'],
  ability2: ['Y'],
  interact: ['B'],
  swap1: [],
  swap2: [],
  swap3: [],
  swap4: [],
  swapPrev: ['LB'],
  swapNext: ['RB'],
  pause: ['Start'],
};
export const PAD_SPRINT: PadButton[] = ['LT', 'RT'];
