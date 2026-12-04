// Gamepad (players blueprint §4), standard layout: Xbox names, PlayStation in brackets. The first connected pad counts.
// shortcut: one pad and no "press any button" notice; add them for co-op.
import type { Vec } from '../movement';

/** Standard-mapping button indices by name. */
const BUTTONS = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Start: 9, Up: 12, Down: 13, Left: 14, Right: 15 } as const;
export type PadButton = keyof typeof BUTTONS | 'StickUp' | 'StickDown' | 'StickLeft' | 'StickRight';

/** The device used last, so prompts can show its button (players blueprint §4). */
export const lastDevice = { pad: false };

const DEADZONE = 0.2; // radial, ignores stick drift
const STICK_PRESS = 0.5; // how far the stick goes before it counts as a direction press (menus)

type PadSource = () => readonly (Gamepad | null)[];
const browserPads: PadSource = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []);

/** Reads the pad: what's held, what was pressed since the last read, and the left stick. Each reader keeps its own edges. */
export class PadReader {
  private prev = new Set<PadButton>();

  constructor(private readonly pads: PadSource = browserPads) {}

  read(): { held: Set<PadButton>; pressed: Set<PadButton>; stick: Vec } {
    const pad = [...this.pads()].find((p) => p?.connected);
    const held = new Set<PadButton>(), stick = { x: 0, y: 0 };
    if (pad) {
      for (const [name, i] of Object.entries(BUTTONS)) if (pad.buttons[i]?.pressed) held.add(name as PadButton);
      const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, len = Math.hypot(x, y);
      if (len > DEADZONE) {
        // Rescale past the deadzone so a light push starts from zero instead of jumping to 20 %.
        const k = Math.min(1, (len - DEADZONE) / (1 - DEADZONE)) / len;
        (stick.x = x * k), (stick.y = y * k);
      }
      if (y < -STICK_PRESS) held.add('StickUp');
      if (y > STICK_PRESS) held.add('StickDown');
      if (x < -STICK_PRESS) held.add('StickLeft');
      if (x > STICK_PRESS) held.add('StickRight');
    }
    const pressed = new Set([...held].filter((b) => !this.prev.has(b)));
    if (pressed.size) lastDevice.pad = true;
    this.prev = held;
    return { held, pressed, stick };
  }

  /** Treat what's held now as old, so a button still down from a menu doesn't count as a new press. */
  settle() {
    this.read();
  }
}
