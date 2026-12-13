import * as Phaser from 'phaser';
import { sfx, type Sfx } from '../../audio/sound';
import { PadReader } from '../../input/gamepad';
import { text } from '../../ui/font';

/**
 * The title's line-up: the four stand in formation on the plaza before Shadowpaw's castle (art from
 * `npm run art:title`), the outer two nearer, a gap in the middle onto the castle gate, each a flickering blue
 * hologram over a projector pad. The backdrop fills the screen, graded down and vignetted so the squad stands out;
 * fog drifts between the rows and the camera sways slowly. Hover one (or left / right) and they
 * materialise, a scan sweeping up from the feet, into full colour with an outline, a glow and their own burst of
 * energy; the rest fade back. Pads power up one by one, then the logo slams down. Embers rise over it all; left
 * alone a while, Shadowpaw's eyes open in the sky.
 */

const BG = { w: 458, h: 256, floor: 205 }; // floor: the plaza row the back row stands on
const LOGO_H = 69;
const MENU_H = 48; // under the front row's feet: the menu
const IDLE_EYES = 20; // s without input before the eyes open
const LOGO_AT = 1.0, INTRO_END = 1.3; // s into the intro: the logo slams, everything's in
/** The view the title needs, in game px. */
export const NEED: [number, number] = [330, 304];

type Who = { key: string; name: string; role: string; color: number; lines: string[]; sound: Sfx; x: number; feet: number };
const WHO: Who[] = [ // left to right; x from the centre, feet up from the front row's (the outer two stand nearer)
  { key: 'marcus', name: 'Marcus', role: 'Hacker', color: 0x3fd8ff, lines: ['Hacking', 'Drone support', 'Shot deflect'], sound: 'zap', x: -122, feet: 0 },
  { key: 'christian', name: 'Christian', role: 'Speedster', color: 0xff6a2a, lines: ['Super speed', 'Slow-mo', 'Never stops'], sound: 'slowmo', x: -58, feet: 16 },
  { key: 'kristian', name: 'Kristian', role: 'Fixer', color: 0xf0a030, lines: ['Repair', 'Build gear', 'Revive'], sound: 'swing', x: 58, feet: 16 },
  { key: 'jonas', name: 'Jonas', role: 'Bandy player', color: 0x8fd8ff, lines: ['Ice shots', 'Deep freeze', 'Strong hits'], sound: 'shot', x: 122, feet: 0 },
];
const HOLO = 0x4fc8ff;

export function preloadTitle(scene: Phaser.Scene) {
  for (const w of WHO) {
    scene.load.image(`title-${w.key}`, `assets/title/squad-${w.key}.png`);
    scene.load.image(`title-holo-${w.key}`, `assets/title/holo-${w.key}.png`);
  }
  scene.load.image('title-castle', 'assets/title/castle.png');
  scene.load.image('title-logo', 'assets/title/logo.png');
}

type Dot = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; g?: number };
type Member = {
  who: Who;
  real: Phaser.GameObjects.Image; // full colour, shown from the feet up as they materialise
  holo: Phaser.GameObjects.Image; // the hologram, shown above the scan
  band: Phaser.GameObjects.Image; // a bright copy of the hologram, a few rows at a time: the scan running up
  outline: Phaser.GameObjects.Image[]; // four 1 px offset copies in their colour
  glow: Phaser.GameObjects.Image; // additive copy: energy and saturation
  mirror: Phaser.GameObjects.Image; // upside down under their feet: the polished plaza reflects them once they're real
  ghosts: Phaser.GameObjects.Image[]; // burst copies (Marcus' glitch, Christian's afterimages)
  back: Phaser.GameObjects.Graphics; // pad, beam and effects behind them
  front: Phaser.GameObjects.Graphics; // effects in front
  name: Phaser.GameObjects.BitmapText;
  role: Phaser.GameObjects.BitmapText;
  lines: Phaser.GameObjects.BitmapText[];
  x: number; feet: number; w: number; h: number; // this frame: centre, feet, size
  mat: number; // 0 hologram – 1 materialised
  light: number; // eases towards 1 while focused
  burst: number; // s since this one took focus
  dots: Dot[]; // their particles
  next: number; // s until the next idle event
  bolts: { pts: number[][]; t: number }[];
  power: number; // the intro: 0 off – 1 projected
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
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class SquadTitle {
  focus = -1; // the one in focus, -1 none
  readonly menuY: number; // where "Press any key" and the menu go
  private front: number; // the front row's feet
  private members: Member[];
  private castle: Phaser.GameObjects.Image;
  private grade: number; // the backdrop's scale: a whole number, the smallest that covers the screen
  private dark: Phaser.GameObjects.Rectangle; // over the backdrop: the shadow when the eyes open
  private fog: Phaser.GameObjects.Graphics; // between the back row and the front
  private eyes: Phaser.GameObjects.Graphics;
  private over: Phaser.GameObjects.Graphics; // embers and the logo's glints
  private logo: Phaser.GameObjects.Image;
  private shine: Phaser.GameObjects.Image;
  private embers: Dot[] = [];
  private t = 0;
  private intro: number; // s since the intro began; past INTRO_END it's done
  private landed = false;
  private idle = 0;
  private eyesOn = 0;
  private par = { x: 0, y: 0 }; // pointer parallax, -1–1
  private pan = 0; // the camera leaning towards the one in focus, -1–1
  private cam = { x: 0, y: 0 }; // this frame's camera offset: slow sway + pan + pointer; near layers move more
  private pad = new PadReader();

  constructor(private scene: Phaser.Scene, quick: boolean) {
    const { width: W, height: H } = scene.scale;
    this.front = H - MENU_H - 4;
    this.menuY = this.front + 10;
    // shortcut: a backdrop smaller than the screen is blown up by whole steps (chunky pixels); a bigger painting fixes that
    this.grade = Math.ceil(Math.max((W + 12) / BG.w, (H + 6) / BG.h));
    this.intro = quick ? INTRO_END : 0;
    this.castle = scene.add.image(0, 0, 'title-castle').setOrigin(0).setDepth(-3).setScale(this.grade).setTint(0x9a8cb4); // graded down: the squad is the brightest thing
    this.vignette(scene.add.graphics().setDepth(-2), W, H);
    this.dark = scene.add.rectangle(0, 0, W, H, 0x0c0716).setOrigin(0).setAlpha(0).setDepth(-1.5);
    this.fog = scene.add.graphics().setDepth(2.6); // over the back row, under the front
    this.eyes = scene.add.graphics().setDepth(-1).setBlendMode(Phaser.BlendModes.ADD);
    this.members = WHO.map((who, i) => {
      const img = (key: string, depth: number) => scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
      const real = `title-${who.key}`, holo = `title-holo-${who.key}`, d = who.feet ? 0 : 1; // nearer ones in front
      const tex = scene.textures.get(real).getSourceImage();
      return {
        who, x: 0, feet: 0, w: tex.width, h: tex.height, mat: 0, light: 0, burst: 99, dots: [], next: 1 + hash(i) * 2, bolts: [], power: quick ? 1 : 0,
        back: scene.add.graphics().setDepth(2 + d),
        outline: [0, 1, 2, 3].map(() => img(real, 2.1 + d).setTint(who.color).setTintMode(Phaser.TintModes.FILL)),
        ghosts: [0, 1].map(() => img(real, 2.1 + d).setBlendMode(Phaser.BlendModes.ADD).setTintMode(Phaser.TintModes.FILL)),
        real: img(real, 2.2 + d),
        holo: img(holo, 2.2 + d), // drawn solid: added as light it washes out over the bright dome
        band: img(holo, 2.25 + d).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL),
        glow: img(real, 2.3 + d).setBlendMode(Phaser.BlendModes.ADD),
        mirror: img(real, 2 + d).setFlipY(true),
        front: scene.add.graphics().setDepth(2.4 + d),
        name: text(scene, 0, 0, who.name).setDepth(8 + d),
        role: text(scene, 0, 0, who.role, { color: who.color }).setDepth(8),
        lines: who.lines.map((l) => text(scene, 0, 0, l, { color: 0xd8c8e8 }).setDepth(8)),
      };
    });
    const logoTop = Math.max(4, Math.round((this.front - 300) / 2)); // on a tall screen it comes down nearer the squad
    this.logo = scene.add.image(Math.round(W / 2), logoTop + Math.floor(LOGO_H / 2), 'title-logo').setDepth(9);
    this.logo.setDisplayOrigin(Math.floor(this.logo.width / 2), Math.floor(this.logo.height / 2)); // a whole-pixel centre: 69 px tall would sit half a pixel off
    this.shine = scene.add.image(0, 0, 'title-logo').setDepth(9.5).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.over = scene.add.graphics().setDepth(7);
    if (quick) this.land(false);
    else this.logo.setAlpha(0);

    // Mouse: hovering someone focuses them, anywhere else lets go. Any input wakes the screen (the eyes close).
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.wake();
      this.par = { x: Phaser.Math.Clamp((p.x / W) * 2 - 1, -1, 1), y: Phaser.Math.Clamp((p.y / H) * 2 - 1, -1, 1) };
      this.setFocus(this.members.findIndex((m) => Math.abs(p.x - m.x) <= m.w / 2 + 4 && p.y >= m.feet - m.h - 4 && p.y <= m.feet + 6));
    });
    scene.input.keyboard!.on('keydown', () => this.wake());
  }

  /** Still powering up: a key now should only skip the intro. */
  get introRunning() {
    return this.intro < INTRO_END;
  }

  skipIntro() {
    this.intro = INTRO_END;
    this.members.forEach((m) => (m.power = 1));
    if (!this.landed) this.land(false);
  }

  /** Left / right: moves the focus, starting from the end it came from. */
  move(dir: -1 | 1) {
    this.wake();
    this.setFocus(this.focus < 0 ? (dir > 0 ? 0 : 3) : (this.focus + dir + 4) % 4);
  }

  private setFocus(i: number) {
    if (i === this.focus) return;
    this.focus = i;
    if (i < 0) return;
    this.members[i].burst = 0;
    sfx(this.scene, this.members[i].who.sound);
    if (i === 1) this.scene.cameras.main.shake(140, 0.005); // Christian arrives like lightning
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
    for (let k = 0; k < 24; k++) this.ember(this.logo.x + (hash(k) - 0.5) * 120, this.logo.y + 20, (hash(k + 50) - 0.5) * 60, -20 - hash(k + 9) * 40);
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

    const slam = (this.intro - LOGO_AT) / 0.18;
    if (!this.landed && slam >= 0) {
      if (slam >= 1) this.land(true);
      else this.logo.setAlpha(slam).setScale(lerp(1.8, 1, slam * slam));
    }

    this.eyesOn = ease(this.eyesOn, this.idle > IDLE_EYES ? 0.7 : 0, dt, this.idle > IDLE_EYES ? 0.6 : 8);
    this.pan = ease(this.pan, this.focus < 0 ? 0 : WHO[this.focus].x / 122, dt, 2.5);
    this.cam = { x: Math.sin(this.t * 0.13) * 0.8 + this.pan * 0.8 + this.par.x * 0.6, y: Math.sin(this.t * 0.09) * 0.6 + this.par.y * 0.6 };
    this.drawWorld(W, H);
    this.members.forEach((m, i) => this.drawMember(m, i, W, dt));
    this.drawEyes(W);
    this.drawOver(W, H, dt);
  }

  /** The castle, blown up to cover the screen, its plaza under the squad; fog drifting between the rows. */
  private drawWorld(W: number, H: number) {
    const k = this.grade;
    const y = Phaser.Math.Clamp(this.front - WHO[1].feet - BG.floor * k, H + 3 - BG.h * k, -3); // the back row on the plaza, the screen covered
    this.castle.setPosition(Math.round((W - BG.w * k) / 2 - this.cam.x * 2), Math.round(y - this.cam.y * 2)); // far: moves least
    this.dark.setAlpha(this.eyesOn * 0.75); // a shadow falls as the eyes open
    const f = this.fog.clear(), back = this.front - WHO[1].feet;
    for (let n = 0; n < 7; n++) {
      const x = ((this.t * (4 + hash(n) * 6) + hash(n + 5) * 400) % (W + 160)) - 80 - this.cam.x * 3;
      f.fillStyle(0xb8a0d8, 0.06).fillEllipse(x, back - 4 + (n % 3) * 4, 110 + hash(n + 2) * 60, 9 + (n % 2) * 4);
    }
  }

  /** Dark edges, darkest at the bottom where the menu sits: drawn once, over the backdrop and under the squad. */
  private vignette(g: Phaser.GameObjects.Graphics, W: number, H: number) {
    for (let k = 0; k < 40; k++) {
      const a = 0.55 * (1 - k / 40) ** 2;
      g.fillStyle(0x0c0716, a).fillRect(k, 0, 1, H).fillRect(W - 1 - k, 0, 1, H).fillRect(0, k, W, 1);
    }
    for (let y = 0; y < 80; y++) g.fillStyle(0x0c0716, 0.8 * (1 - y / 80) ** 1.5).fillRect(0, H - 1 - y, W, 1);
  }

  private drawMember(m: Member, i: number, W: number, dt: number) {
    const who = m.who, focused = this.focus === i, dim = this.focus >= 0 && !focused;
    // Intro: each pad powers up in turn, then the hologram scans in.
    if (m.power < 1) m.power = clamp01((this.intro - 0.15 - i * 0.2) / 0.35);
    m.light = ease(m.light, focused ? 1 : 0, dt, 8);
    m.mat = focused ? Math.min(1, m.mat + dt / 0.35) : Math.max(0, m.mat - dt / 0.25); // the scan up takes .35 s
    const bob = Math.round(Math.sin(this.t * 2.1 + i * 1.7) * 0.6); // breathing: a pixel, each on their own beat
    const near = who.feet ? 4 : 5; // the front row moves most with the camera
    m.x = Math.round(W / 2 + who.x - this.cam.x * near);
    m.feet = this.front - who.feet - Math.round(this.cam.y * near * 0.5);
    const x = Math.round(m.x - m.w / 2), y = m.feet - m.h + bob - Math.round(m.light * 2), cut = Math.round(m.h * (1 - m.mat)); // rows above `cut` are hologram
    const shown = Math.round(m.h * m.power); // the intro scans the hologram in from the feet

    // Pad and beam, behind.
    const g = m.back.clear(), f = m.front.clear(), col = mixColor(HOLO, who.color, m.light);
    const padA = m.power * (0.6 + 0.4 * m.light);
    g.fillStyle(0x000000, 0.45).fillEllipse(m.x, m.feet, 34, 8); // shadow
    g.fillStyle(col, 0.25 * padA).fillEllipse(m.x, m.feet, 30, 7);
    g.lineStyle(1, col, padA).strokeEllipse(m.x, m.feet, 30, 7);
    g.lineStyle(1, 0xffffff, 0.5 * padA).strokeEllipse(m.x, m.feet, 18, 4);
    if (m.mat < 1) { // the projector's beam while they're a hologram
      const a = (1 - m.mat) * m.power * (dim ? 0.04 : 0.08) * (0.8 + 0.2 * Math.sin(this.t * 7 + i));
      g.fillStyle(HOLO, a).fillTriangle(m.x - 14, m.feet, m.x + 14, m.feet, m.x, m.feet - m.h - 6);
      g.fillStyle(HOLO, a).fillRect(m.x - 14, m.feet - m.h + 10, 28, m.h - 10);
    }
    if (m.burst < 0.6) { // a ring rushes out over the plaza as they arrive
      const r = 10 + m.burst * 80;
      g.lineStyle(2, who.color, 1 - m.burst / 0.6).strokeEllipse(m.x, m.feet, r * 2, r * 0.45);
    }

    // The hologram: flickers, now and then slips a pixel, a bright scan runs up it.
    const flick = (hash(Math.floor(this.t * 12) + i * 7) > 0.93 ? 0.5 : 1) * (dim ? 0.55 : 0.85);
    const slip = hash(Math.floor(this.t * 5) + i * 13) > 0.96 ? (hash(i + Math.floor(this.t * 5)) > 0.5 ? 1 : -1) : 0;
    const from = m.h - shown; // rows [from, cut) are hologram
    m.holo.setPosition(x + slip, y).setCrop(0, from, m.w, Math.max(0, cut - from)).setAlpha(flick * m.power).setVisible(cut > from);
    const scanY = Math.floor(((this.t * 50 + i * 40) % (m.h + 30)) - 15);
    const band = m.power < 1 ? from : m.h - scanY; // during the intro the band rides the edge being drawn in
    m.band.setPosition(x + slip, y).setCrop(0, band, m.w, 2).setAlpha(0.5 * (dim ? 0.5 : 1)).setVisible(band >= from && band < cut);

    // Materialised: the real one from `cut` down, the outline and the glow over the same rows.
    const clip = (img: Phaser.GameObjects.Image, ix: number, iy: number) => img.setPosition(ix, iy).setCrop(0, cut, m.w, m.h - cut).setVisible(cut < m.h);
    clip(m.real, x, y);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([ox, oy], k) => clip(m.outline[k], x + ox, y + oy).setAlpha(m.light));
    const pulse = 0.18 + 0.1 * Math.sin(this.t * 6) + (m.burst < 0.3 ? 0.5 * (1 - m.burst / 0.3) : 0);
    clip(m.glow, x, y).setTint(who.color).setAlpha(m.light * pulse);
    const R = 22; // rows of reflection: just the legs, fading out under the plaza's grade
    m.mirror.setPosition(x, m.feet).setCrop(0, m.h - R, m.w, R).setAlpha(0.2 * m.mat).setVisible(m.mat > 0);
    if (m.mat > 0 && m.mat < 1) { // the scan line where hologram turns real
      f.fillStyle(0xffffff, 0.9).fillRect(x - 2, y + cut, m.w + 4, 1);
      f.fillStyle(who.color, 0.6).fillRect(x - 3, y + cut + 1, m.w + 6, 1);
    }
    this.drawGhosts(m, i, x, y);

    // Their energy, strongest in focus.
    const k = m.light;
    if (i === 0) this.marcus(m, x, y, k);
    if (i === 1) this.christian(m, x, y, dt, k);
    if (i === 2) this.kristian(m, x, y, dt, k);
    if (i === 3) this.jonas(m, y, k);
    if (k > 0.05 && Math.random() < dt * 30 * k) // sparks of their colour rising off the pad
      m.dots.push({ x: m.x + (Math.random() - 0.5) * 28, y: m.feet, vx: 0, vy: -20 - Math.random() * 30, life: 0.8, max: 0.8, color: Math.random() < 0.3 ? 0xffffff : who.color });
    for (const d of m.dots) {
      d.vy += (d.g ?? 0) * dt, d.x += d.vx * dt, d.y += d.vy * dt, d.life -= dt;
      f.fillStyle(d.color, clamp01((d.life / d.max) * 2)).fillRect(Math.round(d.x), Math.round(d.y), 1, 1);
    }
    m.dots = m.dots.filter((d) => d.life > 0);

    // Just the name over their head; in focus the role under it and the ability lines above.
    const head = y - 6, reveal = m.power >= 1, nameY = head - Math.round(8 * m.light);
    m.role.setPosition(m.x, head).setVisible(reveal).setAlpha(clamp01(m.light * 2 - 1));
    m.name.setPosition(m.x, nameY).setVisible(reveal).setTint(focused ? 0xffffff : mixColor(0x9fd8ff, 0x5a7898, dim ? 1 : 0));
    m.lines.forEach((t, n) => t.setPosition(m.x, nameY - 10 - (m.lines.length - 1 - n) * 8).setVisible(reveal).setAlpha(clamp01(m.light * 1.6 - 0.6)));
    m.burst += dt;
  }

  /** Burst copies: Marcus glitches into cyan and magenta, Christian leaves afterimages. */
  private drawGhosts(m: Member, i: number, x: number, y: number) {
    const b = m.burst, cut = Math.round(m.h * (1 - m.mat));
    m.ghosts.forEach((gh, k) => {
      gh.setCrop(0, cut, m.w, m.h - cut);
      if (i === 0 && b < 0.4) gh.setPosition(x + (k ? 2 : -2) + (Math.floor(this.t * 30 + k) % 3) - 1, y).setTint(k ? 0xff3aff : 0x3fd8ff).setAlpha(0.5).setVisible(true);
      else if (i === 1 && b < 0.45) gh.setPosition(x - 5 - k * 5, y).setTint(0xff7a2a).setAlpha((1 - b / 0.45) * (0.55 - k * 0.2)).setVisible(true);
      else gh.setVisible(false);
    });
  }

  private marcus(m: Member, x: number, y: number, k: number) {
    const g = m.back, f = m.front;
    // Code drifting up around him.
    for (let n = 0; n < 9; n++) {
      const cx = x - 10 + Math.floor(hash(n + 1) * (m.w + 20)), speed = 10 + hash(n + 20) * 14;
      const cy = y + m.h - ((this.t * speed + hash(n + 60) * 200) % (m.h + 10));
      g.fillStyle(n % 3 ? 0x2bd67b : 0x3fd8ff, (0.15 + 0.5 * k) * m.power).fillRect(cx, Math.round(cy), 2, 1);
    }
    // Two little screens float at his side once he's real.
    if (k > 0.05)
      [[-14, 30], [m.w + 4, 48]].forEach(([ox, oy], n) => {
        const sy = Math.round(y + oy + Math.sin(this.t * 2 + n) * 2);
        g.fillStyle(0x3fd8ff, 0.18 * k).fillRect(x + ox, sy, 12, 8);
        g.lineStyle(1, 0x3fd8ff, 0.8 * k).strokeRect(x + ox, sy, 12, 8);
        for (let r = 0; r < 3; r++) g.fillStyle(0xb8ffd8, 0.7 * k).fillRect(x + ox + 2, sy + 2 + r * 2, 3 + Math.floor(hash(r + n * 3 + Math.floor(this.t * 4)) * 7), 1);
      });
    if (m.burst < 0.4)
      for (let n = 0; n < 5; n++) { // glitch: torn rows
        const ty = y + Math.floor(hash(n + Math.floor(this.t * 25)) * m.h);
        f.fillStyle(n % 2 ? 0x3fd8ff : 0xff3aff, 0.6).fillRect(x - 4 + Math.floor(hash(n * 7 + Math.floor(this.t * 25)) * 8), ty, Math.round(m.w * 0.6), 1);
      }
  }

  private christian(m: Member, x: number, y: number, dt: number, k: number) {
    // Lightning crackles round him: now and then as a hologram, all the time when he's real.
    m.next -= dt * (1 + k * 6);
    if (m.next <= 0 || m.burst === 0) {
      const big = m.burst === 0;
      for (let n = 0; n < (big ? 4 : 1); n++) m.bolts.push({ pts: this.bolt(x + Math.random() * m.w, y + Math.random() * m.h * 0.7, big ? 40 : 14 + Math.random() * 16), t: 0 });
      m.next = 0.6 + Math.random() * 1.2;
    }
    for (const b of m.bolts) {
      b.t += dt;
      if (Math.floor(b.t * 30) % 3 === 2) continue; // flickers
      for (const [bx, by] of b.pts) {
        m.front.fillStyle(0xff6a2a, 0.45 * (0.4 + k)).fillRect(bx - 1, by - 1, 3, 3);
        m.front.fillStyle(0xfff0a0, 0.6 + 0.4 * k).fillRect(bx, by, 1, 1);
      }
    }
    m.bolts = m.bolts.filter((b) => b.t < 0.16);
    if (k > 0.05)
      for (let n = 0; n < 4; n++) { // speed lines streaming past
        const ly = y + 20 + Math.floor(hash(n + 3) * (m.h - 30)), lx = x - 16 - ((this.t * 120 + n * 37) % 30);
        m.back.fillStyle(0xffd27a, 0.5 * k).fillRect(Math.round(lx), ly, 8 + n * 2, 1);
      }
  }

  /** A jagged bolt from (x, y), `len` px long, heading down. */
  private bolt(x: number, y: number, len: number) {
    const pts: number[][] = [];
    for (let s = 0; s < len; s += 2) pts.push([Math.round(x), Math.round(y + s)]), (x += Math.round((Math.random() - 0.5) * 4));
    return pts;
  }

  private kristian(m: Member, x: number, y: number, dt: number, k: number) {
    const g = m.back;
    // A gear turns behind his shoulder, glowing when he's real.
    const gx = x + m.w + 4, gy = y + 26, a0 = this.t * 0.8, pts: Phaser.Math.Vector2[] = [];
    for (let n = 0; n < 32; n++) {
      const a = a0 + (n / 32) * Math.PI * 2, r = 9 + (Math.floor(n / 2) % 2 ? 2 : 0);
      pts.push(new Phaser.Math.Vector2(gx + Math.cos(a) * r, gy + Math.sin(a) * r));
    }
    g.fillStyle(mixColor(0x3a2a40, 0xf0a030, k), (0.35 + 0.5 * k) * m.power).fillPoints(pts, true);
    g.fillStyle(0x120a1e, 0.9).fillCircle(gx, gy, 4);
    // Sparks off the wrench in his hand.
    m.next -= dt;
    const sx = x + Math.round(m.w * 0.42), sy = y + Math.round(m.h * 0.56);
    const emit = (n: number) => {
      for (let s = 0; s < n; s++) m.dots.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 60, g: 160, life: 0.5, max: 0.5, color: [0xffffff, 0xffd27a, 0xff9a3a][s % 3] });
    };
    if (m.next <= 0) emit(k > 0.5 ? 5 : 2), (m.next = k > 0.5 ? 0.15 + Math.random() * 0.3 : 0.8 + Math.random() * 1.2);
    if (m.burst === 0) emit(36);
  }

  private jonas(m: Member, y: number, k: number) {
    const f = m.front, g = m.back;
    // Snow and ice dust swirling round him.
    for (let n = 0; n < 14; n++) {
      const a = this.t * (0.6 + hash(n) * 0.8) + n * 2.1, r = 14 + hash(n + 9) * 16;
      const sx = m.x + Math.cos(a) * r, sy = y + 10 + ((this.t * (6 + hash(n + 4) * 6) + hash(n + 30) * m.h) % m.h);
      f.fillStyle(0xdff4ff, (0.25 + 0.6 * k) * m.power).fillRect(Math.round(sx), Math.round(sy), 1, 1);
    }
    // His pad frosts over when he's real: ice shards round its rim.
    if (k > 0.05)
      for (let n = 0; n < 10; n++) {
        const a = (n / 10) * Math.PI * 2, ix = m.x + Math.cos(a) * 17, iy = m.feet + Math.sin(a) * 4;
        g.fillStyle(0xdff4ff, 0.8 * k).fillRect(Math.round(ix), Math.round(iy) - 2 - (n % 3), 1, 2 + (n % 3));
      }
    if (m.burst < 0.5) // a burst of shards flying out
      for (let n = 0; n < 12; n++) {
        const a = (n / 12) * Math.PI * 2, r = m.burst * 70;
        f.fillStyle(0xbfe8ff, 1 - m.burst / 0.5).fillRect(Math.round(m.x + Math.cos(a) * r), Math.round(y + m.h * 0.5 + Math.sin(a) * r * 0.7), 2, 1);
      }
  }

  /** Shadowpaw's eyes: open in the sky either side of the logo after a while with no input, blink, close on any input. */
  private drawEyes(W: number) {
    const g = this.eyes.clear();
    if (this.eyesOn < 0.01) return;
    const open = this.t % 5 < 0.15 ? 0.15 : 1, y = this.logo.y;
    for (const side of [-1, 1]) {
      const ex = Math.round(W / 2 + side * 110);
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
      g.fillStyle(e.color, Math.min(1, (e.life / e.max) * 2) * 0.9).fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
    }
    this.embers = this.embers.filter((e) => e.life > 0 && e.y > -4);
    if (!this.landed) return this.shine.setVisible(false);
    const lx = this.logo.x - this.logo.displayOriginX, ly = this.logo.y - this.logo.displayOriginY;
    const sweep = ((this.t % 4) / 0.7) * (this.logo.width + 16) - 8; // a shine sweeps the logo every few seconds
    this.shine.setVisible(sweep < this.logo.width).setPosition(lx, ly).setAlpha(0.45).setCrop(Math.round(sweep), 0, 5, this.logo.height);
    const eye = 0.4 + 0.3 * Math.sin(this.t * 3);
    [lx + 60, lx + 68].forEach((ex) => g.fillStyle(0xffd27a, eye).fillRect(ex, ly + 9, 2, 1));
  }
}
