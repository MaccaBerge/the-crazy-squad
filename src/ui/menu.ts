import * as Phaser from 'phaser';
import { SLOWMO } from '../abilities/slowmo';
import { sfx } from '../audio/sound';
import { type PadButton, PadReader } from '../input/gamepad';
import { text } from './font';

export type MenuItem = {
  label: string | (() => string); // a function for items that show a value (SCREEN SHAKE: FULL)
  pick: () => void; // Enter / Space / J, or a click
  color?: number; // when it isn't chosen
  change?: (dir: -1 | 1) => void; // left / right on a value item
};

const UP = ['ArrowUp', 'KeyW'], DOWN = ['ArrowDown', 'KeyS'], LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'];
const PICK = ['Enter', 'Space', 'KeyJ'], BACK = ['Escape', 'Backspace'];
// Phaser can hand the same key event over more than once when several land in one frame: each counts once.
const seen = new WeakSet<KeyboardEvent>();

/**
 * A vertical list of choices, centred at x from y down: keys move and pick, the mouse hovers and clicks, Esc runs
 * `back`. The chosen item is gold with a pointer. Lives as long as the scene. `depth`: 10 is over the title's painting
 * and its reflection. `rows`: how many choices show at once; a longer list scrolls, with the wheel too.
 */
export function menu(scene: Phaser.Scene, x: number, y: number, items: MenuItem[], back?: () => void, start = 0, depth = 10, rows = Infinity) {
  let at = start, first = 0; // first: the choice on the top row
  const labels = items.map((it, i) =>
    text(scene, x, y, '').setDepth(depth).setInteractive({ useHandCursor: true })
      .on('pointerover', () => at !== i && ((at = i), sfx(scene, 'ui-move'), draw()))
      .on('pointerdown', () => ((at = i), draw(), pick(it))),
  );
  // What there is above and below the rows that show. A click goes there.
  const more = (row: number, to: () => number) =>
    text(scene, x, y + row * 12, '', { color: 0x8a7f8f }).setDepth(depth).setVisible(false).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => ((at = to()), sfx(scene, 'ui-move'), draw()));
  const scrolls = items.length > rows, above = more(-1, () => Math.max(0, first - 1)), below = more(rows === Infinity ? 0 : rows, () => Math.min(items.length - 1, first + rows));
  const draw = () => {
    if (scrolls) first = Math.min(Math.max(first, at - rows + 1), at);
    above.setText(`${first} more above`.toUpperCase()).setVisible(first > 0);
    below.setText(`${items.length - first - rows} more below`.toUpperCase()).setVisible(scrolls && first + rows < items.length);
    labels.forEach((t, i) => {
      t.setY(Math.round(y + (i - first) * 12)).setVisible(i >= first && i < first + rows);
      const label = typeof items[i].label === 'function' ? items[i].label() : items[i].label;
      t.setText(i === at ? `> ${label} <`.toUpperCase() : label.toUpperCase()).setTint(i === at ? SLOWMO.gold : items[i].color ?? 0xf1e0c6);
    });
  };
  const pick = (it: MenuItem) => (sfx(scene, 'ui-pick'), it.pick());
  const act = (to: 'up' | 'down' | 'left' | 'right' | 'pick' | 'back') => {
    if (scene.cameras.main.fadeEffect.isRunning) return; // leaving: a quick second press mustn't open another screen
    const it = items[at];
    if (to === 'up') at = (at + items.length - 1) % items.length;
    else if (to === 'down') at = (at + 1) % items.length;
    else if (to === 'left') it.change?.(-1);
    else if (to === 'right') it.change?.(1);
    else if (to === 'pick') return pick(it);
    else if (back) return sfx(scene, 'ui-pick'), back();
    if (to === 'up' || to === 'down') sfx(scene, 'ui-move'); // value changes make their own sound
    draw();
  };
  const onKey = (e: KeyboardEvent) => {
    if (seen.has(e)) return;
    seen.add(e);
    if (e.repeat && !UP.includes(e.code) && !DOWN.includes(e.code)) return;
    const to = UP.includes(e.code) ? 'up' : DOWN.includes(e.code) ? 'down' : LEFT.includes(e.code) ? 'left' : RIGHT.includes(e.code) ? 'right' : PICK.includes(e.code) ? 'pick' : BACK.includes(e.code) ? 'back' : undefined;
    if (to) act(to);
  };
  // The gamepad: d-pad or stick to move, A picks, B or Start goes back. Polled each frame while the scene runs.
  const pad = new PadReader();
  pad.settle(); // the button that opened this menu is still down
  const PAD: [PadButton[], Parameters<typeof act>[0]][] = [[['Up', 'StickUp'], 'up'], [['Down', 'StickDown'], 'down'], [['Left', 'StickLeft'], 'left'], [['Right', 'StickRight'], 'right'], [['A'], 'pick'], [['B', 'Start'], 'back']];
  // Up / down held repeat like a held key: after 400 ms, every 120 ms.
  let held: 'up' | 'down' | undefined, nextRepeat = 0;
  const onPad = (time: number) => {
    const pad1 = pad.read(), hit = PAD.find(([bs]) => bs.some((b) => pad1.pressed.has(b)));
    if (hit) {
      act(hit[1]);
      held = hit[1] === 'up' || hit[1] === 'down' ? hit[1] : undefined;
      nextRepeat = time + 400;
    } else if (held && PAD.find(([, to]) => to === held)![0].some((b) => pad1.held.has(b))) {
      if (time >= nextRepeat) act(held), (nextRepeat = time + 120);
    } else held = undefined;
  };
  const onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (dy && at + Math.sign(dy) >= 0 && at + Math.sign(dy) < items.length) act(dy > 0 ? 'down' : 'up'); };
  if (scrolls) scene.input.on('wheel', onWheel);
  const settle = () => pad.settle(); // coming back from a screen on top (Settings): the B that closed it is still down
  const off = () => (scene.input.keyboard?.off('keydown', onKey), scene.input.off('wheel', onWheel), scene.events.off(Phaser.Scenes.Events.UPDATE, onPad), scene.events.off(Phaser.Scenes.Events.RESUME, settle));
  scene.input.keyboard!.on('keydown', onKey);
  scene.events.on(Phaser.Scenes.Events.UPDATE, onPad);
  scene.events.on(Phaser.Scenes.Events.RESUME, settle);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  draw();
  return { redraw: draw, at: () => at, destroy: () => (off(), [...labels, above, below].forEach((t) => t.destroy())) };
}

/** Fades the camera out, then starts `key` (scene changes fade, game flow blueprint §2). */
export function fadeTo(scene: Phaser.Scene, key: string, data?: object) {
  const cam = scene.cameras.main;
  if (cam.fadeEffect.isRunning) return;
  cam.fadeOut(200, 0, 0, 0);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
}
