import * as Phaser from 'phaser';
import { sfx, type Sfx } from '../../audio/sound';
import { PadReader } from '../../input/gamepad';
import { text } from '../../ui/font';
import { panelLayout } from './layout';

/**
 * The title's squad poster, alive: the four in their own panels (art from `npm run art:title`), each panel with its
 * own loop (code rain, lightning, sparks and gears, snow under stadium lights), embers over it all and a shine on
 * the logo. Hover a panel (or left / right) and it widens and lights up, the character steps forward with an
 * outline and their burst, the rest dim. Panels wipe in, then the logo slams down. Left alone a while, Shadowpaw's
 * eyes open in the sky.
 */

export const PANEL = { w: 76, h: 163, margin: 12 }; // as art/title.mjs writes them
const GAP = 2, LOGO_H = 69, MENU_H = 50; // px under the panels: logo, then "Press any key" / the menu
const FOCUS = 1.3; // the focused panel's width weight, the others 1
const IDLE_EYES = 20; // s without input before the eyes open
const LOGO_AT = 0.75, INTRO_END = 1.1; // s into the intro: the logo slams, everything's in
/** The view the title needs, in game px. */
export const NEED: [number, number] = [4 * PANEL.w + 3 * GAP + 8, PANEL.h + LOGO_H + MENU_H + 10];

type Who = { name: string; role: string; color: number; lines: string[]; sound: Sfx };
const WHO: Who[] = [ // left to right as on the poster
  { name: 'Marcus', role: 'Hacker', color: 0x3fd8ff, lines: ['Hacking', 'Drone support', 'Shot deflect'], sound: 'zap' },
  { name: 'Christian', role: 'Speedster', color: 0xff6a2a, lines: ['Super speed', 'Slow-mo', 'Never stops'], sound: 'slowmo' },
  { name: 'Kristian', role: 'Fixer', color: 0xf0a030, lines: ['Repair', 'Build gear', 'Revive'], sound: 'swing' },
  { name: 'Jonas', role: 'Bandy player', color: 0x8fd8ff, lines: ['Ice shots', 'Deep freeze', 'Strong hits'], sound: 'shot' },
];

export function preloadTitle(scene: Phaser.Scene) {
  for (let i = 0; i < 4; i++) {
    scene.load.image(`title-sky${i}`, `assets/title/sky${i}.png`);
    scene.load.image(`title-char${i}`, `assets/title/char${i}.png`);
  }
  scene.load.image('title-logo', 'assets/title/logo.png');
}

type Dot = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number };
type Panel = {
  who: Who;
  sky: Phaser.GameObjects.Image;
  char: Phaser.GameObjects.Image;
  outline: Phaser.GameObjects.Image[]; // four 1 px offset copies in their colour, behind the character
  glow: Phaser.GameObjects.Image; // additive copy: lights the character up
  ghosts: Phaser.GameObjects.Image[]; // two more copies for the bursts (Marcus' glitch, Christian's afterimages)
  back: Phaser.GameObjects.Graphics; // effects behind the character
  front: Phaser.GameObjects.Graphics; // effects in front, the name plate and the intro cover
  name: Phaser.GameObjects.BitmapText;
  role: Phaser.GameObjects.BitmapText;
  lines: Phaser.GameObjects.BitmapText[];
  x: number; w: number; // left and width this frame
  light: number; // 0–1, eases towards 1 while focused
  dim: number; // 0–1, eases towards 1 while another is focused
  burst: number; // s since this one took focus
  sparks: Dot[];
  next: number; // s until the next idle event (a bolt, a spark burst)
  bolt?: { pts: number[][]; t: number; big: boolean };
  seed: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixColor = (a: number, b: number, t: number) =>
  [16, 8, 0].reduce((c, s) => c | (Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s), 0);
const ease = (v: number, to: number, dt: number, rate = 10) => v + (to - v) * (1 - Math.exp(-rate * dt));
/** Cheap repeatable noise in 0–1 for whole numbers. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export class SquadTitle {
  focus = -1; // the panel in focus, -1 none
  readonly top: number; // the panels' top edge
  readonly menuY: number; // where "Press any key" and the menu go
  private panels: Panel[];
  private weights = [1, 1, 1, 1];
  private sky: Phaser.GameObjects.Graphics;
  private eyes: Phaser.GameObjects.Graphics;
  private over: Phaser.GameObjects.Graphics; // embers and the logo's glints
  private logo: Phaser.GameObjects.Image;
  private shine: Phaser.GameObjects.Image;
  private embers: Dot[] = [];
  private clouds: { x: number; y: number; rows: number[]; speed: number }[] = [];
  private t = 0;
  private intro: number; // s since the intro began; past INTRO_END it's done
  private landed = false;
  private idle = 0;
  private eyesOn = 0;
  private par = { x: 0, y: 0 }; // pointer parallax, -1–1
  private pad = new PadReader();

  constructor(private scene: Phaser.Scene, quick: boolean) {
    const { width: W, height: H } = scene.scale;
    this.top = Math.max(2, Math.floor((H - NEED[1]) / 2) + 2);
    this.menuY = this.top + PANEL.h + LOGO_H + 16;
    this.intro = quick ? INTRO_END : 0;
    this.sky = scene.add.graphics().setDepth(0);
    for (let i = 0; i < 7; i++) {
      const n = 4 + Math.floor(hash(i + 3) * 4);
      const rows = Array.from({ length: n }, (_, r) => Math.round((40 + hash(i * 9 + r) * 60) * Math.sin(((r + 0.5) / n) * Math.PI)));
      this.clouds.push({ x: hash(i * 5) * W, y: hash(i * 7 + 1) * H, rows, speed: 2 + hash(i * 11) * 3 });
    }
    this.panels = WHO.map((who, i) => {
      const img = (key: string, depth: number) => scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
      const char = `title-char${i}`;
      return {
        who, x: 0, w: PANEL.w, light: 0, dim: 0, burst: 99, sparks: [], next: 1 + hash(i) * 2, seed: i * 101,
        sky: img(`title-sky${i}`, 1),
        back: scene.add.graphics().setDepth(2),
        outline: [0, 1, 2, 3].map(() => img(char, 3).setTint(who.color).setTintMode(Phaser.TintModes.FILL)),
        ghosts: [0, 1].map(() => img(char, 3).setBlendMode(Phaser.BlendModes.ADD).setTintMode(Phaser.TintModes.FILL)),
        char: img(char, 4),
        glow: img(char, 5).setBlendMode(Phaser.BlendModes.ADD),
        front: scene.add.graphics().setDepth(6),
        name: text(scene, 0, 0, who.name).setDepth(7),
        role: text(scene, 0, 0, who.role, { color: who.color }).setDepth(7),
        lines: who.lines.map((l) => text(scene, 0, 0, l, { color: 0xd8c8e8 }).setDepth(7)),
      };
    });
    this.eyes = scene.add.graphics().setDepth(2.5).setBlendMode(Phaser.BlendModes.ADD);
    this.logo = scene.add.image(Math.round(W / 2), this.top + PANEL.h + 4 + Math.round(LOGO_H / 2), 'title-logo').setDepth(9);
    this.logo.setDisplayOrigin(Math.floor(this.logo.width / 2), Math.floor(this.logo.height / 2)); // a whole-pixel centre: 69 px tall would sit half a pixel off
    this.shine = scene.add.image(0, 0, 'title-logo').setDepth(9.5).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.over = scene.add.graphics().setDepth(8);
    if (quick) this.land(false);
    else this.logo.setAlpha(0);

    // Mouse: hovering a panel focuses it, anywhere else lets go. Any input wakes the screen (the eyes close).
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.wake();
      this.par = { x: Phaser.Math.Clamp((p.x / W) * 2 - 1, -1, 1), y: Phaser.Math.Clamp((p.y / H) * 2 - 1, -1, 1) };
      const hit = this.panels.findIndex((pn) => p.x >= pn.x && p.x < pn.x + pn.w && p.y >= this.top && p.y < this.top + PANEL.h);
      this.setFocus(hit);
    });
    scene.input.keyboard!.on('keydown', () => this.wake());
  }

  /** Still wiping in: a key now should only skip the intro. */
  get introRunning() {
    return this.intro < INTRO_END;
  }

  skipIntro() {
    this.intro = INTRO_END;
    if (!this.landed) this.land(false);
  }

  /** Left / right: moves the focus, starting from the edge it came from. */
  move(dir: -1 | 1) {
    this.wake();
    this.setFocus(this.focus < 0 ? (dir > 0 ? 0 : 3) : (this.focus + dir + 4) % 4);
  }

  private setFocus(i: number) {
    if (i === this.focus) return;
    this.focus = i;
    if (i < 0) return;
    this.panels[i].burst = 0;
    sfx(this.scene, this.panels[i].who.sound);
    if (i === 1) this.scene.cameras.main.shake(120, 0.004); // Christian's lightning
  }

  private wake() {
    this.idle = 0;
  }

  /** The logo hits: a shake and a puff of embers, unless coming back quietly. */
  private land(loud: boolean) {
    this.landed = true;
    this.logo.setAlpha(1).setScale(1);
    if (!loud) return;
    this.scene.cameras.main.shake(160, 0.008);
    for (let k = 0; k < 24; k++) this.ember(this.logo.x + (hash(k) - 0.5) * 120, this.logo.y + 10, (hash(k + 50) - 0.5) * 60, -20 - hash(k + 9) * 40);
  }

  private ember(x: number, y: number, vx: number, vy: number) {
    const max = 1.5 + Math.random() * 2.5;
    this.embers.push({ x, y, vx, vy, life: max, max, color: [0xffd27a, 0xff9a3a, 0xff5a1f][Math.floor(Math.random() * 3)] });
  }

  update(dt: number) {
    const { width: W, height: H } = this.scene.scale;
    this.t += dt;
    this.idle += dt;
    if (this.intro < INTRO_END) this.intro += dt;
    const pad = this.pad.read();
    if (['Left', 'StickLeft'].some((b) => pad.pressed.has(b as never))) this.move(-1);
    if (['Right', 'StickRight'].some((b) => pad.pressed.has(b as never))) this.move(1);
    if (pad.pressed.size) this.wake();

    // Logo slam, after the panels are in.
    const slam = (this.intro - LOGO_AT) / 0.18;
    if (!this.landed && slam >= 0) {
      if (slam >= 1) this.land(true);
      else this.logo.setAlpha(slam).setScale(lerp(1.8, 1, slam * slam));
    }

    this.drawSky(W, H, dt);
    this.weights = this.weights.map((w, i) => ease(w, this.focus === i ? FOCUS : 1, dt, 12));
    const total = 4 * PANEL.w, left = Math.round((W - total - 3 * GAP) / 2);
    panelLayout(total, this.weights).forEach((l, i) => this.drawPanel(this.panels[i], i, left + l.x + i * GAP, l.w, dt));
    this.drawEyes(W, dt);
    this.drawOver(W, H, dt);
  }

  private drawSky(W: number, H: number, dt: number) {
    const g = this.sky.clear(), stops = [0x0c0716, 0x140b24, 0x1f1030, 0x3a1632, 0x5a1e2e]; // night above, embers glowing below
    for (let y = 0; y < H; y++) {
      const s = (y / H) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(s));
      g.fillStyle(mixColor(stops[k], stops[k + 1], s - k)).fillRect(0, y, W, 1);
    }
    for (const c of this.clouds) {
      c.x -= c.speed * dt;
      const wide = Math.max(...c.rows);
      if (c.x < -wide) c.x += W + wide * 2;
      c.rows.forEach((w, r) => g.fillStyle(r % 2 ? 0x3a1a3e : 0x4a2040, 0.6).fillRect(Math.round(c.x - w / 2 - this.par.x), Math.round(c.y + r * 2), w, 2));
    }
  }

  private drawPanel(p: Panel, i: number, x: number, w: number, dt: number) {
    const focused = this.focus === i;
    p.x = x, p.w = w;
    p.light = ease(p.light, focused ? 1 : 0, dt);
    p.dim = ease(p.dim, this.focus >= 0 && !focused ? 1 : 0, dt);
    const c = x + w / 2;
    const reveal = Phaser.Math.Clamp((this.intro - i * 0.15) / 0.25, 0, 1);
    this.paint(p, i, x, w, c, reveal, dt);
    p.burst += dt; // after painting, so effects see 0 on the frame focus arrives
  }

  private paint(p: Panel, i: number, x: number, w: number, c: number, reveal: number, dt: number) {
    const top = this.top, { h, margin } = PANEL;
    // Sky, then the character: cropped to the panel, nudged by the pointer (the character more: it's nearer).
    const tint = mixColor(0xffffff, 0x5e4e78, p.dim * 0.8);
    const skyX = Math.round(c - PANEL.w / 2 - margin - this.par.x);
    p.sky.setPosition(skyX, top).setCrop(x - skyX, 0, w, h).setTint(tint);
    const bob = Math.round(Math.sin(this.t * 2.1 + i * 1.7) * 0.6); // breathing: a pixel up and down, each on their own beat
    const cx = Math.round(c - PANEL.w / 2 - this.par.x * 2.5), cy = top + bob - Math.round(p.light * 2 + this.par.y);
    const clip = (img: Phaser.GameObjects.Image, ix: number, iy: number) =>
      img.setPosition(ix, iy).setCrop(x - ix, top - iy, w, h);
    clip(p.char, cx, cy).setTint(tint);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([ox, oy], k) => clip(p.outline[k], cx + ox, cy + oy).setAlpha(p.light));
    let glow = p.light * 0.12;
    if (i === 1) glow += 0.08 + 0.06 * Math.sin(this.t * 9) * Math.sin(this.t * 2.3); // his lines crackle
    clip(p.glow, cx, cy).setTint(p.who.color).setAlpha(glow);
    this.drawGhosts(p, i, cx, cy, clip);

    p.back.clear();
    const f = p.front.clear();
    const rect = (gr: Phaser.GameObjects.Graphics, rx: number, ry: number, rw: number, rh: number, col: number, a = 1) => {
      const x0 = Math.max(rx, x), x1 = Math.min(rx + rw, x + w), y0 = Math.max(ry, top), y1 = Math.min(ry + rh, top + h);
      if (x1 > x0 && y1 > y0) gr.fillStyle(col, a).fillRect(Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0));
    };
    if (this.eyesOn > 0.01) rect(p.back, x, top, w, h, 0x0c0716, this.eyesOn); // a shadow falls on the sky as the eyes open
    const mood = 0.4 + 0.6 * p.light; // effects are stronger in focus
    if (i === 0) this.marcus(p, rect, x, w, cx, cy, mood);
    if (i === 1) this.christian(p, rect, x, w, dt, mood);
    if (i === 2) this.kristian(p, rect, x, w, cx, cy, dt, mood);
    if (i === 3) this.jonas(p, rect, x, w, mood);
    if (p.dim > 0.01) rect(f, x, top, w, h, 0x0c0716, p.dim * 0.25); // the dimmed ones sink back a little more

    // Name plate: name and role always, the ability lines slide up in focus.
    const lines = p.lines.length, plateH = Math.round(20 + p.light * (lines * 8 + 2)), py = top + h - plateH;
    rect(f, x, py, w, plateH, 0x120a1e, 0.78);
    rect(f, x, py, w, 1, p.who.color, 0.4 + 0.6 * p.light);
    p.name.setPosition(Math.round(c), py + 6).setTint(mixColor(0xf1e0c6, 0x9a8aa8, p.dim));
    p.role.setPosition(Math.round(c), py + 14);
    p.lines.forEach((t, k) => t.setPosition(Math.round(c), py + 24 + k * 8).setAlpha(Phaser.Math.Clamp(p.light * 1.6 - 0.6, 0, 1)));
    [p.name, p.role, ...p.lines].forEach((t) => t.setVisible(reveal >= 1));

    // Intro: the panel is covered, then wipes open from the top with a flash.
    if (reveal < 1) rect(f, x, top + Math.round(reveal * h), w, h, 0x0c0716);
    const flash = Math.max(0, 1 - (this.intro - i * 0.15 - 0.25) / 0.2);
    if (reveal > 0 && flash > 0 && flash < 1) rect(f, x, top, w, h, 0xffffff, flash * 0.7);
  }

  /** Burst copies: Marcus glitches into cyan and magenta, Christian leaves orange afterimages. */
  private drawGhosts(p: Panel, i: number, cx: number, cy: number, clip: (img: Phaser.GameObjects.Image, x: number, y: number) => Phaser.GameObjects.Image) {
    const b = p.burst;
    p.ghosts.forEach((gh, k) => {
      if (i === 0 && b < 0.35) {
        const jit = Math.floor(this.t * 30 + k) % 3 - 1;
        clip(gh, cx + (k ? 2 : -2) + jit, cy).setTint(k ? 0xff3aff : 0x3fd8ff).setAlpha(0.45).setVisible(true);
      } else if (i === 1 && b < 0.4) clip(gh, cx - 4 - k * 4, cy).setTint(0xff7a2a).setAlpha((1 - b / 0.4) * (0.5 - k * 0.2)).setVisible(true);
      else gh.setVisible(false);
    });
  }

  private marcus(p: Panel, rect: Rect, x: number, w: number, cx: number, cy: number, mood: number) {
    const g = p.back, f = p.front, top = this.top;
    // Code rain behind him.
    for (let k = 0; k < 11; k++) {
      const col = x + Math.floor(hash(k + 1) * w), speed = 18 + hash(k + 20) * 26, len = 4 + Math.floor(hash(k + 40) * 6);
      const head = ((this.t * speed + hash(k + 60) * 200) % (PANEL.h + len * 3)) + top - len * 3;
      for (let j = 0; j < len; j++) rect(g, col, head - j * 3, 1, 2, j ? 0x2bd67b : 0xb8ffd8, mood * 0.45 * (1 - j / len));
    }
    // The laptop's cat screen flickers.
    const flick = 0.25 + 0.15 * Math.sin(this.t * 13) + (hash(Math.floor(this.t * 8)) > 0.85 ? 0.3 : 0);
    rect(f, cx + 40, cy + 126, 18, 20, 0x3fd8ff, flick * 0.35 * mood);
    // Glitch burst: scanlines and torn rows.
    if (p.burst < 0.35) {
      for (let y = top; y < top + PANEL.h; y += 2) rect(f, x, y, w, 1, 0x000000, 0.25);
      for (let k = 0; k < 4; k++) rect(f, x + hash(k + Math.floor(this.t * 20)) * w * 0.5, top + hash(k * 3 + Math.floor(this.t * 20)) * PANEL.h, w * 0.5, 2, k % 2 ? 0x3fd8ff : 0xff3aff, 0.5);
    }
  }

  private christian(p: Panel, rect: Rect, x: number, w: number, dt: number, mood: number) {
    const top = this.top;
    p.next -= dt;
    if (p.burst === 0) p.bolt = this.makeBolt(x, w, true);
    else if (p.next <= 0) (p.bolt = this.makeBolt(x, w, false)), (p.next = 1.2 + Math.random() * 1.6);
    if (p.bolt) {
      p.bolt.t += dt;
      const on = p.bolt.t < (p.bolt.big ? 0.25 : 0.14) && Math.floor(p.bolt.t * 30) % 3 !== 2; // flickers as it goes
      if (on) for (const [bx, by] of p.bolt.pts) {
        rect(p.back, bx - 1, by - 1, 3, 4, 0xff6a2a, 0.35 * mood);
        rect(p.back, bx, by, 1, 3, 0xfff0a0, mood);
      }
      if (p.bolt.big && p.bolt.t < 0.15) rect(p.front, x, top, w, PANEL.h, 0xffd27a, 0.35 * (1 - p.bolt.t / 0.15));
    }
  }

  /** A jagged bolt down from the panel's top; a big one runs the whole height. */
  private makeBolt(x: number, w: number, big: boolean) {
    const pts: number[][] = [];
    let bx = x + 6 + Math.random() * (w - 12), by = this.top;
    const end = this.top + (big ? PANEL.h : 30 + Math.random() * 70);
    while (by < end) {
      pts.push([Math.round(bx), Math.round(by)]);
      bx += Math.round((Math.random() - 0.5) * 6);
      by += 3;
    }
    return { pts, t: 0, big };
  }

  private kristian(p: Panel, rect: Rect, x: number, w: number, cx: number, cy: number, dt: number, mood: number) {
    const top = this.top, g = p.back;
    // Two gears turn in the sky behind him.
    [[0.82, 28, 11, 1], [0.12, 64, 8, -1.4]].forEach(([fx, fy, r, spin]) => {
      const gx = x + w * fx, gy = top + fy, a0 = this.t * 0.6 * spin;
      const pts: Phaser.Math.Vector2[] = [];
      for (let k = 0; k < 32; k++) {
        const a = a0 + (k / 32) * Math.PI * 2, rr = r + (Math.floor(k / 2) % 2 ? 2 : 0);
        pts.push(new Phaser.Math.Vector2(gx + Math.cos(a) * rr, gy + Math.sin(a) * rr));
      }
      if (gx - r - 2 >= x && gx + r + 2 <= x + w) {
        g.fillStyle(mixColor(0x2a1410, 0x8a4a20, p.light), 0.5 + 0.3 * mood).fillPoints(pts, true);
        g.fillStyle(0x1a0c10, 0.8).fillCircle(gx, gy, r * 0.4);
      }
    });
    // Sparks off his tools, more in focus, a shower when he takes it.
    p.next -= dt;
    const emit = (n: number, ex: number, ey: number) => {
      for (let k = 0; k < n; k++) p.sparks.push({ x: ex, y: ey, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60, life: 0.5, max: 0.5, color: [0xffffff, 0xffd27a, 0xff9a3a][k % 3] });
    };
    if (p.next <= 0) emit(3 + Math.floor(mood * 4), cx + 60, cy + 112), (p.next = 0.4 + Math.random() * (1.2 - mood * 0.6));
    if (p.burst === 0) emit(30, cx + 60, cy + 112), emit(14, cx + 14, cy + 120);
    for (const s of p.sparks) {
      s.vy += 140 * dt, s.x += s.vx * dt, s.y += s.vy * dt, s.life -= dt;
      rect(p.front, s.x, s.y, 1, 1, s.color, Math.min(1, s.life * 3));
    }
    p.sparks = p.sparks.filter((s) => s.life > 0);
    // His goggles glint when he takes focus.
    if (p.burst < 0.3) rect(p.front, cx + 51, cy + 27, 3, 3, 0xffffff, 1 - p.burst / 0.3);
  }

  private jonas(p: Panel, rect: Rect, x: number, w: number, mood: number) {
    const top = this.top, g = p.back, f = p.front;
    // Stadium lights along the top, with faint cones; now and then one stutters.
    [0.2, 0.5, 0.8].forEach((fx, k) => {
      const lx = x + w * fx, out = hash(k * 7 + Math.floor(this.t * 6)) > 0.97;
      const a = out ? 0.2 : 0.9;
      g.fillStyle(0xcfe8ff, 0.05 * mood * a).fillTriangle(lx, top + 6, lx - 16, top + 70, lx + 16, top + 70);
      rect(g, lx - 2, top + 4, 4, 2, 0xffffff, a);
      rect(g, lx - 3, top + 3, 6, 4, 0x8fd8ff, 0.3 * a);
    });
    // Snow and ice dust drifting down in front.
    for (let k = 0; k < 22; k++) {
      const speed = 6 + hash(k + 3) * 8, sx = x + ((hash(k) * w + Math.sin(this.t * 1.3 + k) * 3) % w);
      const sy = top + ((this.t * speed + hash(k + 30) * PANEL.h) % PANEL.h);
      rect(f, sx, sy, 1, 1, 0xdff4ff, 0.5 + 0.4 * mood);
    }
    // Frost creeps in from the edges as he takes focus, and stays a little while he has it.
    const frost = p.burst < 0.4 ? Math.min(1, p.burst / 0.4) : 0.6 * p.light + (p.burst < 0.9 ? 0.4 * (1 - (p.burst - 0.4) / 0.5) : 0);
    if (frost > 0.02)
      for (let y = top; y < top + PANEL.h; y += 2) {
        const dl = Math.round(frost * (2 + hash(y) * 7)), dr = Math.round(frost * (2 + hash(y + 999) * 7));
        rect(f, x, y, dl, 2, 0xbfe8ff, 0.45);
        rect(f, x + w - dr, y, dr, 2, 0xbfe8ff, 0.45);
        if (dl > 2) rect(f, x + dl - 1, y, 1, 1, 0xffffff, 0.7);
      }
  }

  /** Shadowpaw's eyes: they open in the sky after a while with no input, blink, and close when someone stirs. */
  private drawEyes(W: number, dt: number) {
    this.eyesOn = ease(this.eyesOn, this.idle > IDLE_EYES ? 0.7 : 0, dt, this.idle > IDLE_EYES ? 0.6 : 8);
    const g = this.eyes.clear();
    if (this.eyesOn < 0.01) return;
    const open = this.t % 5 < 0.15 ? 0.15 : 1, y = this.top + 12;
    for (const side of [-1, 1]) {
      const ex = W / 2 + side * 46;
      // Almond, column by column: pointed at the corners, the outer corner tilted up, a dark slit for the pupil.
      for (let dx = -18; dx <= 18; dx++) {
        if (dx === 0 || dx === -1) continue;
        const hh = Math.round(6 * open * (1 - (dx / 18.5) ** 2)), cy = y - Math.round(side * dx * 0.28);
        if (hh <= 0) continue;
        g.fillStyle(0xd04aff, this.eyesOn).fillRect(ex + dx, cy - hh, 1, hh * 2);
        g.fillStyle(0xffb0ff, this.eyesOn * 0.7).fillRect(ex + dx, cy - Math.floor(hh / 2), 1, Math.max(1, hh));
      }
    }
  }

  /** Embers rising over everything, and the logo's shine and glowing eyes. */
  private drawOver(W: number, H: number, dt: number) {
    const g = this.over.clear();
    if (Math.random() < dt * 14) this.ember(Math.random() * W, H + 2, (Math.random() - 0.5) * 6, -8 - Math.random() * 14);
    for (const e of this.embers) {
      e.vx += Math.sin(this.t * 2 + e.max * 10) * 6 * dt, e.x += e.vx * dt, e.y += e.vy * dt, e.life -= dt;
      g.fillStyle(e.color, Math.min(1, e.life / e.max * 2) * 0.9).fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
    }
    this.embers = this.embers.filter((e) => e.life > 0 && e.y > -4);
    if (!this.landed) return this.shine.setVisible(false);
    // A shine sweeps the logo every few seconds.
    const lx = this.logo.x - this.logo.displayOriginX, ly = this.logo.y - this.logo.displayOriginY;
    const sweep = ((this.t % 4) / 0.7) * (this.logo.width + 16) - 8;
    this.shine.setVisible(sweep < this.logo.width).setPosition(lx, ly).setAlpha(0.45).setCrop(Math.round(sweep), 0, 5, this.logo.height);
    const eye = 0.4 + 0.3 * Math.sin(this.t * 3);
    [lx + 60, lx + 68].forEach((ex) => g.fillStyle(0xffd27a, eye).fillRect(ex, ly + 9, 2, 1));
  }
}

type Rect = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, alpha?: number) => void;
