import { ACTIONS, type Action } from './actions';
import { ACTION_KEYS, MOVE_KEYS, PAD_ACTIONS, PAD_SPRINT, SPRINT_KEYS } from './bindings';
import { lastDevice, PadReader } from './gamepad';
import type { Intent } from './intent';

/** How long a press stays usable if the action isn't possible yet (players blueprint §4). */
export const BUFFER_MS = 120;
const SPRINT_PUSH = 0.7;

const actionFor = (combo: string, code: string) =>
  ACTIONS.find((a) => ACTION_KEYS[a].includes(combo)) ?? ACTIONS.find((a) => ACTION_KEYS[a].includes(code));

const ALL_CODES = new Set([...Object.values(MOVE_KEYS).flat(), ...SPRINT_KEYS, ...Object.values(ACTION_KEYS).flat().map((k) => k.replace('Shift+', ''))]);

/** Keyboard and gamepad → Intent for the character the person at this computer controls. */
export class LocalController {
  private held = new Set<string>();
  private buffer = new Map<Action, number>(); // action → time pressed

  constructor(private readonly pad = new PadReader()) {}

  keyDown(code: string, shift: boolean, now: number) {
    lastDevice.pad = false;
    this.held.add(code);
    const action = actionFor(shift ? `Shift+${code}` : code, code);
    if (action) this.buffer.set(action, now);
  }

  keyUp(code: string) {
    this.held.delete(code);
  }

  /** Forget everything, e.g. when the window loses focus, so no key stays stuck down. */
  clear() {
    this.held.clear();
    this.buffer.clear();
  }

  getIntent(now: number): Intent {
    // The pad is polled here: presses since the last read join the buffer like key presses.
    const pad = this.pad.read();
    for (const a of ACTIONS) if (PAD_ACTIONS[a].some((b) => pad.pressed.has(b))) this.buffer.set(a, now);
    for (const [a, t] of this.buffer) if (now - t > BUFFER_MS) this.buffer.delete(a);
    const down = (dir: keyof typeof MOVE_KEYS) => MOVE_KEYS[dir].some((c) => this.held.has(c));
    const keys = { x: Number(down('right')) - Number(down('left')), y: Number(down('down')) - Number(down('up')) };
    const dpad = { x: Number(pad.held.has('Right')) - Number(pad.held.has('Left')), y: Number(pad.held.has('Down')) - Number(pad.held.has('Up')) };
    // Keys win, then the d-pad, then the stick, which is analog: half pushed walks at half speed.
    const move = keys.x || keys.y ? keys : dpad.x || dpad.y ? dpad : pad.stick;
    return {
      move,
      // On the pad, sprint only counts with the stick pushed well over: a gentle push plus a trigger shouldn't burn stamina crawling.
      sprint: SPRINT_KEYS.some((c) => this.held.has(c)) || (PAD_SPRINT.some((b) => pad.held.has(b)) && Math.hypot(move.x, move.y) > SPRINT_PUSH),
      attackHeld: ACTION_KEYS.attack.some((c) => this.held.has(c)) || PAD_ACTIONS.attack.some((b) => pad.held.has(b)),
      guard: ACTION_KEYS.ability2.some((c) => this.held.has(c)) || PAD_ACTIONS.ability2.some((b) => pad.held.has(b)),
      pressed: new Set(this.buffer.keys()),
    };
  }

  /** Forget buffered presses but keep what's held, e.g. coming back from a menu with a movement key still down. */
  clearPresses() {
    this.buffer.clear();
    this.pad.settle(); // the button that picked Resume is still down: not a new press
  }

  /** Mark a buffered press as used, so it fires once. */
  consume(action: Action) {
    this.buffer.delete(action);
  }

  /** Wire to the browser. Returns a function that removes the listeners. */
  attach(target: Window = window) {
    const down = (e: KeyboardEvent) => {
      if (!ALL_CODES.has(e.code)) return;
      e.preventDefault(); // stop arrows/Space scrolling the page
      if (!e.repeat) this.keyDown(e.code, e.shiftKey, performance.now());
    };
    const up = (e: KeyboardEvent) => this.keyUp(e.code);
    const reset = () => this.clear();
    const hidden = () => document.hidden && this.clear();
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    target.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
      target.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', hidden);
    };
  }
}
