import * as Phaser from 'phaser';
import { sfx, type Sfx } from '../../audio/sound';
import { lastDevice, PadReader } from '../../input/gamepad';
import { text } from '../../ui/font';
import { registerFilters } from '../../fx/filters';
import { Reflect } from '../../fx/reflect';
import { Wind } from '../../fx/wind';
import { Rim } from '../../fx/rim';
import { uiView } from '../../view';
import { Card } from './card';
import { IMG, posterFit } from './fit';

/**
 * The title: the Shadowpaw poster (a ChatGPT painting, public/assets/title/poster.webp) in the sharp view (view.ts
 * `nativeView`), all of it, as big as the window allows, between black bars (fit.ts). It lives: Shadowpaw's eyes
 * burn, the spear crackles and rings the water, light shimmers on it, embers rise. Hover one of the four (or left /
 * right) and the light finds them: the rest dims, they glow in their colour with their own effect, their name and how to open
 * their card show bottom right. The logo sits on the water in the middle, the menu bottom left. The four are cut out
 * (PixelLab, then `npm run art:title`: the sky behind them, their shut eyes, their wind maps) so they breathe, sway,
 * blink, have wind in their hair, follow the pointer a little and lean in when picked. Text and effects are drawn in chunky pixels (the camera zoomed, `uiView`) to match
 * the painting's.
 */

const EYES = [[677, 122], [857, 122]];
const SPEAR = { x: 665, tip: 395, foot: 705, front: [630, 384] }; // front: where spear.png sits (art/title.mjs SPEAR_AT)
const SUN = [690, 690];
const MIRROR = 653; // the painting's reflection: a thing at y shows at horizon + (MIRROR - y) * 0.58 (measured on Marcus)
const LAPTOP = [330, 505];
const IDLE_EYES = 20; // s without input before Shadowpaw's eyes flare and the world darkens
const LOGO_AT = 1.0, INTRO_END = 1.3; // s into the intro: the logo slams, everything's in

type Who = { name: string; role: string; color: number; sound: Sfx; x: number; y: number; hit: number[]; cut: number[]; breath: number; sway: number; gust: number };
// x, y: their chest; hit: x, y, w, h of what the pointer can hover; cut: where their cut-out sits (as art/title.mjs CROP);
// all in the painting's px. breath: breaths a second; sway: how far they rock, in radians; gust: px the wind moves
// their hair's tips (Jonas: a cap).
const WHO: Who[] = [
  { name: 'Marcus', role: 'The hacker', color: 0x3fd8ff, sound: 'zap', x: 245, y: 400, hit: [110, 170, 280, 440], cut: [100, 165], breath: 0.22, sway: 0.003, gust: 4 },
  { name: 'Christian', role: 'The speedster', color: 0xff6a2a, sound: 'slowmo', x: 555, y: 400, hit: [410, 170, 290, 440], cut: [405, 165], breath: 0.42, sway: 0.005, gust: 5.5 }, // restless
  { name: 'Kristian', role: 'The fixer', color: 0xf0a030, sound: 'swing', x: 935, y: 400, hit: [820, 170, 230, 440], cut: [815, 165], breath: 0.28, sway: 0.0035, gust: 4 },
  { name: 'Jonas', role: 'The bandy player', color: 0x8fd8ff, sound: 'shot', x: 1290, y: 410, hit: [1140, 170, 320, 470], cut: [1123, 165], breath: 0.25, sway: 0.003, gust: 0 },
];

export function preloadTitle(scene: Phaser.Scene) {
  scene.load.image('title-poster', 'assets/title/poster.webp');
  scene.load.image('title-logo', 'assets/title/logo.png');
  scene.load.image('title-spear', 'assets/title/spear.png');
  for (const { name } of WHO) {
    scene.load.image(`title-${name}`, `assets/title/${name.toLowerCase()}.png`);
    for (const part of ['fill', 'lit', 'blink', 'wind']) scene.load.image(`title-${name}-${part}`, `assets/title/${name.toLowerCase()}-${part}.png`);
    scene.load.image(`title-card-${name}`, `assets/title/card-${name.toLowerCase()}.png`);
  }
}

/** Soft round textures, made once: a glow (white, fading out) and a spotlight (clear middle, dark round it). */
function makeTextures(scene: Phaser.Scene) {
  const radial = (key: string, size: number, stops: [number, number][]) => {
    if (scene.textures.exists(key)) return;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!, grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([at, a]) => grad.addColorStop(at, `rgba(255,255,255,${a})`));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
  };
  radial('title-glow', 64, [[0, 1], [0.4, 0.35], [1, 0]]);
  radial('title-spot', 256, [[0, 0], [0.3, 0], [0.55, 1], [1, 1]]);
}

/** Who the lift (rim light and a shadow, in place of the ring) is being tried on. */
const LIFT = 'Christian';

type Dot = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; g?: number };
type Member = {
  who: Who;
  back: Phaser.GameObjects.Image; // their glow, in their colour
  name: Phaser.GameObjects.BitmapText;
  light: number; // eases to 1 while in focus
  burst: number; // s since they took focus
  next: number; // s to their next spark or bolt
  bolts: { pts: number[][]; t: number }[];
  body: Phaser.GameObjects.Image; // their cut-out, over the sky patch that hides the painted original
  aura: Phaser.GameObjects.Image; // a blurred copy in their colour behind them: light spilling round them while lit
  bright: Phaser.GameObjects.Image; // an added copy: lit up, and Christian's lightning flashing on him
  lift?: { shadow: Phaser.GameObjects.Image; rim?: Rim; edge: Phaser.GameObjects.Image }; // being tried on Christian: picked, he lifts off the painting with a rim of light
  blink: Phaser.GameObjects.Image; // their eye shut, shown for a moment
  winds: Wind[]; // one per moving copy (none without WebGL, or for Jonas)
  lean: number; // eases to 1 while in focus: they lean in
  flash: number;
  blinkAt: number; // when they next blink (s), and how long the one going on still lasts
  blinkFor: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number, to: number, dt: number, rate = 10) => v + (to - v) * (1 - Math.exp(-rate * dt));
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Cheap repeatable noise in 0–1. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export class SquadTitle {
  focus = -1; // the one in focus, -1 none
  readonly menuX: number; // "Press any key", then the menu: bottom left, over the water
  readonly menuY: number;
  private vw: number;
  private vh: number;
  private sc: number; // painting px to screen px
  private ox: number; // where the painting's corner sits, in the camera's screen px (0: the camera is the painting)
  private oy: number;
  private k: number; // screen px per view px
  private members: Member[];
  private fx: Phaser.GameObjects.Graphics; // the world's effects, under the spotlight
  private top: Phaser.GameObjects.Graphics; // what's on the water's surface (not reflected), and particles that fell below the horizon
  private parts: Phaser.GameObjects.Graphics; // the particles and the focused one's effects, in the world: the water reflects them
  private glows: { sun: Phaser.GameObjects.Image; eyes: Phaser.GameObjects.Image[]; tip: Phaser.GameObjects.Image; laptop: Phaser.GameObjects.Image };
  private spot: Phaser.GameObjects.Image;
  private spotRest: Phaser.GameObjects.Graphics; // the spotlight's dark beyond its texture
  private dark: Phaser.GameObjects.Rectangle; // the world darkens when Shadowpaw's eyes flare
  private hint: Phaser.GameObjects.BitmapText; // how to open their card, under their name (the card says the rest)
  private hintPad?: boolean; // which device the card hint was last written for
  private logo: Phaser.GameObjects.Image;
  private shine: Phaser.GameObjects.Image;
  private embers: Dot[] = [];
  private dots: Dot[] = []; // the focused one's particles
  private rings: number[] = []; // ages of the ripples round the spear's foot
  private bolts: { pts: number[][]; t: number }[] = []; // crackles on the spear
  private spotAt = { x: 0, y: 0, a: 0 };
  private t = 0;
  private intro: number;
  private landed = false;
  private idle = 0;
  private eyesOn = 0;
  private parX = 0; // the pointer across the screen, -1–1: the four shift a little against the sky
  private pad = new PadReader();
  private card?: Card; // the character card, while it's open
  private reflect?: Reflect; // the water mirrors the world live (none without WebGL: then the painted reflection shows)
  private cardShut = -1; // when it last closed (s): the press that closed it mustn't do anything else
  onCard?: (open: boolean) => void; // the title makes room for the card: its menu goes while it's open

  constructor(private scene: Phaser.Scene, quick: boolean) {
    makeTextures(scene);
    // All of the painting, as big as fits, between black bars: the title is laid out in the painting's rectangle (0, 0
    // to vw, vh), the camera scrolled so that sits in the middle of the screen. (Not a camera viewport: the water's
    // reflection filter draws shifted inside one.)
    const fit = posterFit(scene.scale.width, scene.scale.height);
    [this.vw, this.vh] = uiView(scene, [fit.w, fit.h]);
    this.k = fit.w / this.vw;
    scene.cameras.main.setScroll(-fit.x / this.k, -fit.y / this.k);
    [this.sc, this.ox, this.oy] = [fit.sc, 0, 0];
    const far = Math.max(scene.scale.width, scene.scale.height) / this.k; // past the screen's edge, whatever the shape
    scene.add.graphics().setDepth(100).fillStyle(0x000000)
      .fillRect(-far, -far, this.vw + 2 * far, far).fillRect(-far, this.vh, this.vw + 2 * far, far) // top, bottom
      .fillRect(-far, 0, far, this.vh).fillRect(this.vw, 0, far, this.vh); // left, right
    const poster = scene.add.image(this.wx(0), this.wy(0), 'title-poster').setOrigin(0).setScale(this.sc / this.k);
    if (this.sc !== 1) poster.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.intro = quick ? INTRO_END : 0;

    const glow = (color: number, depth: number) => scene.add.image(0, 0, 'title-glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setAlpha(0);
    this.glows = { sun: glow(0xff9a3a, 1), eyes: EYES.map(() => glow(0xff3aa8, 4)), tip: glow(0xd04aff, 1), laptop: glow(0x3fd8ff, 1) };
    this.fx = scene.add.graphics().setDepth(2);
    this.dark = scene.add.rectangle(0, 0, this.vw, this.vh, 0x0a0412).setOrigin(0).setAlpha(0).setDepth(2.5);
    this.spot = scene.add.image(0, 0, 'title-spot').setTint(0x0a0412).setDepth(3).setAlpha(0);
    this.spotRest = scene.add.graphics().setDepth(3);
    this.parts = scene.add.graphics().setDepth(4.45);
    this.top = scene.add.graphics().setDepth(4.5);
    const shade = scene.add.graphics().setDepth(5); // the water darkens towards the bottom, so the text over it reads
    for (let y = Math.floor(this.wy(IMG.horizon) + 3); y < this.vh; y++) shade.fillStyle(0x0a0412, 0.6 * clamp01((y - this.wy(IMG.horizon)) / 30)).fillRect(0, y, this.vw, 1);

    // Over the water: the logo in the middle, the menu bottom left, the name of the one in focus and how to open their card bottom right.
    const water = this.wy(IMG.horizon);
    this.menuX = Phaser.Math.Clamp(this.wx(WHO[0].x), 46, this.vw / 2 - 60);
    this.menuY = Math.min(water + 22, this.vh - 4 * 12 - 2); // all four items above the bottom bar
    // The menu mirrored: name and hint on its first two rows, their right edge as far in as the menu's left edge.
    const probe = text(scene, this.menuX, 0, '> Continue <'), capX = this.vw - (this.menuX - probe.width / 2);
    probe.destroy();
    // The spear is in front of Christian: he leans, sways and glows behind it.
    scene.add.image(this.wx(SPEAR.front[0]), this.wy(SPEAR.front[1]), 'title-spear').setOrigin(0).setScale(this.sc / this.k).setDepth(0.68);
    this.members = WHO.map((who, i) => ({
      who, light: 0, burst: 99, next: 1 + hash(i), bolts: [], lean: 0, flash: 0, blinkAt: 1.5 + 3 * hash(i + 7), blinkFor: 0,
      back: glow(who.color, 4),
      ...this.layers(who),
      name: text(scene, capX, this.menuY, who.name).setOrigin(1, 0.5).setDepth(8), // each one's name in the same place, level with the menu's first row
    }));
    this.hint = text(scene, capX, this.menuY + 12, '').setOrigin(1, 0.5).setDepth(8).setAlpha(0).setTint(0x8a7aa0);
    const logoScale = Math.min(0.8 * this.sc, ((this.vh - water - 12) * this.k) / 216) / this.k; // as big as the water allows
    this.logo = scene.add.image(Math.round(this.vw / 2), Math.round(water + 8 + (216 * logoScale) / 2), 'title-logo').setScale(logoScale).setDepth(9);
    this.logo.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.shine = scene.add.image(0, 0, 'title-logo').setScale(logoScale).setOrigin(0).setDepth(9.5).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    if (quick) this.land(false);
    else this.logo.setAlpha(0);

    // The water mirrors everything under the effects drawn on it (the painting, the four, the glows, the spotlight),
    // the way the painting's own reflection does: squashed, from a line just above the horizon.
    if (registerFilters(scene.game)) {
      const world = scene.children.list.filter((o) => (o as Phaser.GameObjects.Image).depth < 4.5);
      const layer = scene.add.layer(world).setDepth(4.4);
      this.reflect = layer.enableFilters().filters!.internal.add(new Reflect(layer.filterCamera)) as Reflect;
      layer.filterCamera.setOrigin(0); // Phaser copies the camera's zoom to the filter's, not its origin (uiView zooms from the corner)
      Object.assign(this.reflect, { horizon: fit.y + IMG.horizon * this.sc, mirror: fit.y + MIRROR * this.sc, pixel: this.k }); // screen px
    }

    // Mouse: hovering one of the four focuses them, anywhere else lets go; a click on one opens their card, and any
    // click shuts it. Any input wakes Shadowpaw's watch.
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.wake();
      this.parX = Phaser.Math.Clamp((p.worldX / this.vw) * 2 - 1, -1, 1);
      if (!this.card) this.setFocus(this.hitAt(p));
    });
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.card) return this.shutCard();
      const i = this.hitAt(p);
      if (i >= 0) this.setFocus(i), this.openCard();
    });
    // Keys: C opens the card; with it open, left / right flip it (TitleScene moves the focus), anything else shuts it.
    scene.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      this.wake();
      if (!this.card && e.code === 'KeyC') this.cardKey();
      else if (this.card && !['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) this.shutCard();
    });
  }

  /** Which of the four the pointer is over, -1 none. */
  private hitAt(p: Phaser.Input.Pointer) {
    const ix = (p.worldX * this.k - this.ox) / this.sc, iy = (p.worldY * this.k - this.oy) / this.sc;
    return WHO.findIndex(({ hit: [x, y, w, h] }) => ix >= x && ix < x + w && iy >= y && iy < y + h);
  }

  /** A card is open, or just shut by this very press: the title shouldn't act on it. */
  get cardBusy() {
    return !!this.card || this.t - this.cardShut < 0.15;
  }

  /** C or the pad's Y: the card of the one in focus, Marcus's if nobody is. */
  private cardKey() {
    if (this.focus < 0) this.setFocus(0);
    this.openCard();
  }

  private openCard() {
    if (this.focus < 0) return;
    this.skipIntro();
    const fresh = !this.card;
    this.card?.destroy();
    const who = WHO[this.focus];
    this.card = new Card(this.scene, this.vw, this.vh, who, lastDevice.pad);
    if (fresh) sfx(this.scene, 'ui-pick'), this.onCard?.(true);
  }

  private shutCard() {
    if (!this.card) return;
    this.card.destroy();
    this.card = undefined;
    this.cardShut = this.t;
    sfx(this.scene, 'ui-move');
    this.onCard?.(false);
  }

  /** Their sky patch (still) and their cut-out with its aura and lit copies (moving), anchored at the bottom middle. */
  private layers(who: Who) {
    const [x0, y0] = who.cut, key = `title-${who.name}`, base = this.sc / this.k;
    this.scene.add.image(this.wx(x0), this.wy(y0), `${key}-fill`).setOrigin(0).setScale(base).setDepth(0.5);
    const tex = this.scene.textures.get(key);
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR); // they're always a hair scaled or turned: smooth, not shimmering
    this.scene.textures.get(`${key}-lit`).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const { width: w } = tex.getSourceImage(), ox = Math.floor(w / 2) / w; // a whole-pixel middle, so at rest they sit exactly on the painting
    const wind = who.gust > 0 && registerFilters(this.scene.game), winds: Wind[] = [];
    if (wind) this.scene.textures.get(`${key}-wind`).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const copy = (depth: number, tex = key, blow = wind) => {
      const img = this.scene.add.image(0, 0, tex).setOrigin(ox, 1).setScale(base).setDepth(depth);
      if (blow) winds.push(img.enableFilters().filters!.internal.add(new Wind(img.filterCamera, `${key}-wind`)) as Wind);
      return img;
    };
    return {
      // Blurred, not a hard outline: a flat edge in a cool colour reads as a sticker against the warm sky.
      aura: ((img) => (img.enableFilters().filters!.internal.addBlur(1, 2, 2, 1, 0xffffff, 4), img))(copy(0.55, `${key}-lit`).setTint(who.color).setTintMode(Phaser.TintModes.FILL).setAlpha(0)),
      body: copy(0.6),
      blink: copy(0.62, `${key}-blink`, false).setVisible(false),
      // Their light is drawn from -lit, which fades out above where they melt into the clouds, so no tint shows there.
      bright: copy(0.65, `${key}-lit`).setBlendMode(Phaser.BlendModes.ADD).setTintMode(Phaser.TintModes.FILL).setAlpha(0),
      lift: who.name === LIFT ? this.liftLayers(who, copy) : undefined,
      winds,
    };
  }

  /** The lift being tried: a soft dark copy behind them (their shadow on the painting) and a rim of light round them. */
  private liftLayers(who: Who, copy: (depth: number, tex?: string, blow?: boolean) => Phaser.GameObjects.Image) {
    const key = `title-${who.name}-lit`;
    const shadow = copy(0.54, key).setTint(0x0a0412).setTintMode(Phaser.TintModes.FILL).setAlpha(0);
    shadow.enableFilters().filters!.internal.addBlur(1, 2, 2, 1.5, 0xffffff, 4);
    const edge = copy(0.63, key).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const rim = edge.filters ? (edge.filters.internal.add(new Rim(edge.filterCamera)) as Rim) : undefined;
    if (rim) rim.color = [(who.color >> 16) / 255, ((who.color >> 8) & 255) / 255, (who.color & 255) / 255].map((c) => Math.min(1, c * 0.5 + 0.5)); // toward white: a rim of light, not paint
    return { shadow, rim, edge };
  }

  /** Breathing, a slow sway, blinks, wind in the hair in gusts, a lean in when picked, a little drift with the pointer. */
  private pose(m: Member, i: number, dt: number) {
    const who = m.who, [x0, y0] = who.cut, { width: w, height: h } = m.body.frame;
    m.lean = ease(m.lean, this.focus === i ? 1 : 0, dt, 6);
    m.flash = Math.max(0, m.flash - dt * 6);
    m.blinkFor -= dt;
    if (this.t >= m.blinkAt) {
      m.blinkFor = 0.12;
      m.blinkAt = this.t + (Math.random() < 0.2 ? 0.3 : 2.5 + 4 * Math.random()); // now and then a double blink
    }
    const gust = 0.55 + 0.45 * Math.sin(this.t * 0.41 + i * 1.7) * Math.sin(this.t * 0.23 + i);
    for (const wind of m.winds) (wind.time = this.t + i * 3), (wind.amp = who.gust * gust);
    const breath = (1 - Math.cos(this.t * who.breath * Math.PI * 2 + i * 1.3)) / 2, base = this.sc / this.k;
    const sx = base * (1 + 0.004 * breath + 0.025 * m.lean), sy = base * (1 + 0.012 * breath + 0.025 * m.lean); // only ever grows: the painted original stays covered
    const rot = who.sway * Math.sin(this.t * (0.5 + 0.1 * i) + i * 2) + 0.012 * m.lean; // they look right: leaning in turns them clockwise
    const x = this.wx(x0 + Math.floor(w / 2)) - (this.parX * 3) / this.k, y = this.wy(y0 + h);
    const place = (img: Phaser.GameObjects.Image, dx = 0, dy = 0) => img.setPosition(x + dx, y + dy).setScale(sx, sy).setRotation(rot);
    const lift = m.lift ? -(4 * m.lean) / this.k : 0; // screen px up, so he comes off the painting
    if (m.lift) {
      place(m.lift.shadow, (3 * m.lean) / this.k, (5 * m.lean) / this.k).setAlpha(0.6 * m.lean);
      place(m.lift.edge, 0, lift).setAlpha(m.lift.rim ? 1 : 0);
      if (m.lift.rim) (m.lift.rim.rest = 0.9 * m.light), (m.lift.rim.sweep = this.focus === i && m.burst < 0.9 ? m.burst / 0.9 : -1);
    }
    place(m.body, 0, lift);
    place(m.blink, 0, lift).setVisible(m.blinkFor > 0);
    place(m.aura, 0, lift).setAlpha(m.light * (0.75 + 0.15 * Math.sin(this.t * 6)));
    place(m.bright, 0, lift).setTint(m.flash > 0.01 ? 0xfff0c0 : who.color).setAlpha(0.1 * m.light + 0.45 * m.flash);
  }

  /** The painting's px to the view's. */
  private wx(ix: number) {
    return (this.ox + ix * this.sc) / this.k;
  }

  private wy(iy: number) {
    return (this.oy + iy * this.sc) / this.k;
  }

  /** A length in the painting's px, in the view's. */
  private ws(len: number) {
    return (len * this.sc) / this.k;
  }

  /** Still coming in: a key now should only skip the intro. */
  get introRunning() {
    return this.intro < INTRO_END;
  }

  skipIntro() {
    this.intro = INTRO_END;
    if (!this.landed) this.land(false);
  }

  /** Left / right: moves the focus, starting from the end it came from; with a card open, to the next one's card. */
  move(dir: -1 | 1) {
    this.wake();
    this.setFocus(this.focus < 0 ? (dir > 0 ? 0 : 3) : (this.focus + dir + 4) % 4);
    if (this.card) this.openCard();
  }

  private setFocus(i: number) {
    if (i === this.focus) return;
    this.focus = i;
    if (i < 0) return;
    const m = this.members[i];
    m.burst = 0;
    sfx(this.scene, m.who.sound);
  }

  private wake() {
    this.idle = 0;
  }

  /** The logo hits: a puff of embers, unless coming back quietly. */
  private land(loud: boolean) {
    this.landed = true;
    this.logo.setAlpha(1).setScale(this.shine.scaleX);
    if (!loud) return;
    for (let n = 0; n < 30; n++) this.ember(this.logo.x + (hash(n) - 0.5) * 100, this.logo.y, (hash(n + 50) - 0.5) * 50, -15 - hash(n + 9) * 35);
  }

  private ember(x: number, y: number, vx: number, vy: number) {
    const max = 1.5 + Math.random() * 2.5;
    this.embers.push({ x, y, vx, vy, life: max, max, color: [0xffd27a, 0xff9a3a, 0xff5a1f, 0xff4ab0][Math.floor(Math.random() * 4)] });
  }

  update(dt: number) {
    this.t += dt;
    this.idle += dt;
    if (this.intro < INTRO_END) this.intro += dt;
    const pad = this.pad.read();
    if (['Left', 'StickLeft'].some((b) => pad.pressed.has(b as never))) this.move(-1);
    if (['Right', 'StickRight'].some((b) => pad.pressed.has(b as never))) this.move(1);
    if (pad.pressed.size) this.wake();
    if (this.card && ['A', 'B', 'Start'].some((b) => pad.pressed.has(b as never))) this.shutCard();
    else if (!this.card && pad.pressed.has('Y')) this.cardKey();
    if (this.hintPad !== lastDevice.pad) (this.hintPad = lastDevice.pad), this.hint.setText((lastDevice.pad ? 'Y: card' : 'C or click: card').toUpperCase());
    this.card?.update(dt, this.t);
    if (this.reflect) this.reflect.time = this.t;
    const slam = (this.intro - LOGO_AT) / 0.18;
    if (!this.landed && slam >= 0) {
      if (slam >= 1) this.land(true);
      else this.logo.setAlpha(slam).setScale(this.shine.scaleX * lerp(1.8, 1, slam * slam));
    }
    this.eyesOn = ease(this.eyesOn, this.idle > IDLE_EYES ? 1 : 0, dt, this.idle > IDLE_EYES ? 0.6 : 8);

    this.fx.clear();
    this.top.clear();
    this.parts.clear();
    this.drawWorld(dt);
    this.drawFocus(dt);
    this.drawOver(dt);
  }

  /** Shadowpaw's eyes, the sun on the horizon, the spear and its ripples, the water's shimmer, stars, Marcus' laptop. */
  private drawWorld(dt: number) {
    const g = this.fx, t = this.t, on = clamp01((this.intro - 0.1) / 0.8); // the intro lights it all up
    const place = (img: Phaser.GameObjects.Image, [ix, iy]: number[], size: number, a: number) =>
      img.setPosition(this.wx(ix), this.wy(iy)).setScale(this.ws(size) / 64).setAlpha(a * on);

    // The eyes burn, flare every few seconds, and blaze when nobody's touched anything for a while.
    const cycle = t % 5.3, flare = cycle > 4.6 ? 1 - (cycle - 4.6) / 0.7 : 0;
    this.glows.eyes.forEach((e, n) => place(e, EYES[n], 120 + 40 * this.eyesOn, 0.45 + 0.15 * Math.sin(t * 2.2) + 0.5 * flare + 0.5 * this.eyesOn));
    this.dark.setAlpha(this.eyesOn * 0.45);
    if (flare > 0.3)
      EYES.forEach(([ix, iy]) => { // a glint
        const x = Math.round(this.wx(ix)), y = Math.round(this.wy(iy)), r = Math.round(2 + 3 * flare);
        g.fillStyle(0xffffff, flare).fillRect(x - r, y, r * 2 + 1, 1).fillRect(x, y - r, 1, r * 2 + 1);
      });

    place(this.glows.sun, SUN, 520, 0.3 + 0.08 * Math.sin(t * 0.7));
    place(this.glows.laptop, LAPTOP, 140, (0.3 + 0.1 * Math.sin(t * 9)) * (hash(Math.floor(t * 14)) > 0.9 ? 0.3 : 1));

    // The spear: its tip pulses, crackles run down the shaft, rings spread over the water from its foot.
    place(this.glows.tip, [SPEAR.x, SPEAR.tip], 110, 0.5 + 0.3 * Math.sin(t * 5));
    const sx = Math.round(this.wx(SPEAR.x)), top = this.wy(SPEAR.tip + 30), foot = this.wy(SPEAR.foot);
    if (Math.random() < dt * 6 * on) {
      const y0 = lerp(top, foot - 10, Math.random()), pts: number[][] = [];
      let x = sx;
      for (let y = y0; y < Math.min(foot, y0 + 12 + Math.random() * 20); y += 2) pts.push([x, Math.round(y)]), (x = sx + Math.round((Math.random() - 0.5) * 6));
      this.bolts.push({ pts, t: 0 });
    }
    for (const b of this.bolts) {
      b.t += dt;
      for (const [x, y] of b.pts) g.fillStyle(0xd04aff, 0.6).fillRect(x - 1, y - 1, 3, 3).fillStyle(0xffe0ff, 1).fillRect(x, y, 1, 1);
    }
    this.bolts = this.bolts.filter((b) => b.t < 0.12);
    if (on >= 1 && (this.rings.length === 0 || this.rings[this.rings.length - 1] > 1.3)) this.rings.push(0);
    this.rings = this.rings.map((a) => a + dt).filter((a) => a < 2.6);
    for (const a of this.rings) {
      const r = 3 + a * 28;
      this.top.lineStyle(1, 0xff5ad0, 0.6 * (1 - a / 2.6)).strokeEllipse(sx, Math.round(foot), r * 2, Math.max(2, r * 0.22));
    }

    // Shimmer: short bright streaks on the water, thickest near the horizon and in the sun's path. On the water's
    // surface, so over its reflection, like the ripples.
    const water = this.wy(IMG.horizon);
    for (let n = 0; n < 46; n++) {
      const depth = hash(n + 3) ** 1.6, sun = 1 - Math.min(1, Math.abs(hash(n + 7) - 0.45) * 2.2);
      const x = this.wx(hash(n + 7) * IMG.w) + Math.sin(t * 0.3 + n) * 6, y = water + 2 + depth * (this.vh - water);
      const a = (0.5 + 0.5 * Math.sin(t * (1 + hash(n) * 2) + n * 3)) * (1 - depth) * (0.25 + 0.5 * sun) * on * (1 - this.spotAt.a); // over the spotlight now: it dims them itself
      this.top.fillStyle(n % 3 ? 0xffb060 : 0xff6ad0, a).fillRect(Math.round(x), Math.round(y), 3 + Math.floor(hash(n + 11) * 10 * (1 - depth)), 1);
    }

    // Stars: a few twinkle in the dark at the top.
    for (let n = 0; n < 16; n++) {
      const a = Math.max(0, Math.sin(t * (0.8 + hash(n + 40)) + n * 2)) ** 3 * on;
      g.fillStyle(0xffffff, a).fillRect(Math.round(this.wx(hash(n + 20) * IMG.w)), Math.round(this.wy(20 + hash(n + 30) * 130)), 1, 1);
    }
  }

  /** The light finds the one in focus: the rest dims, they glow in their colour with their own effect. */
  private drawFocus(dt: number) {
    const f = this.focus, target = f < 0 ? undefined : this.members[f].who;
    if (target) this.spotAt.x = this.spotAt.a < 0.05 ? this.wx(target.x) : ease(this.spotAt.x, this.wx(target.x), dt, 9);
    if (target) this.spotAt.y = this.wy(target.y);
    this.spotAt.a = ease(this.spotAt.a, target ? 0.7 : 0, dt, 7);
    // The spotlight: its clear middle round them, tall as they are; flat dark beyond the texture.
    const sx = this.ws(150) / (0.3 * 128), sy = sx * 1.6, hx = 128 * sx, hy = 128 * sy;
    const { x, y, a } = this.spotAt;
    this.spot.setPosition(x, y).setScale(sx, sy).setAlpha(a);
    const r = this.spotRest.clear();
    if (a > 0.01) {
      r.fillStyle(0x0a0412, a).fillRect(0, 0, this.vw, y - hy).fillRect(0, y + hy, this.vw, this.vh);
      r.fillRect(0, y - hy, x - hx, hy * 2).fillRect(x + hx, y - hy, this.vw, hy * 2);
    }

    const words = this.card ? 0 : 1; // the card says it all: the hint and name under it would show through
    this.hint.setAlpha(words * clamp01(this.spotAt.a / 0.7));
    this.members.forEach((m, i) => {
      const focused = f === i;
      m.light = ease(m.light, focused ? 1 : 0, dt, 8);
      this.pose(m, i, dt);
      const pulse = 0.35 + 0.08 * Math.sin(this.t * 5) + (m.burst < 0.3 ? 0.4 * (1 - m.burst / 0.3) : 0);
      m.back.setPosition(this.wx(m.who.x), this.wy(m.who.y)).setScale(this.ws(560) / 64).setAlpha(m.light * pulse);
      m.name.setTint(m.who.color).setAlpha(words * m.light); // only the one in focus is named
      if (m.light > 0.02) this.signature(m, i, dt);
      m.burst += dt;
    });
    for (const d of this.dots) {
      d.vy += (d.g ?? 0) * dt, d.x += d.vx * dt, d.y += d.vy * dt, d.life -= dt;
      this.spark(d.color, clamp01((d.life / d.max) * 2), d.x, d.y);
    }
    this.dots = this.dots.filter((d) => d.life > 0);
  }

  /** Each one's own energy round them while lit, and a ring of light the moment they're picked. */
  private signature(m: Member, i: number, dt: number) {
    const g = this.parts, k = m.light, c = m.who.color, [hx, hy, hw, hh] = m.who.hit;
    const x0 = this.wx(hx), y0 = this.wy(hy), w = this.ws(hw), h = this.ws(hh), cx = this.wx(m.who.x), cy = this.wy(m.who.y);
    if (m.burst < 0.5 && !m.lift) { // the lift being tried has its rim sweep instead
      const r = 8 + m.burst * 120;
      g.lineStyle(2, c, 1 - m.burst / 0.5).strokeEllipse(cx, cy, r * 2, r * 2.2);
    }
    const dot = (d: Omit<Dot, 'max'>) => this.dots.push({ ...d, max: d.life });
    if (i === 0 && Math.random() < dt * 40 * k) // code drifting up round him
      dot({ x: x0 + Math.random() * w, y: y0 + h * (0.4 + Math.random() * 0.6), vx: 0, vy: -12 - Math.random() * 12, life: 1.2, color: Math.random() < 0.5 ? 0x3fd8ff : 0x2bd67b });
    if (i === 1) { // lightning crackling over him
      m.next -= dt * 8 * k;
      if (m.next <= 0 || m.burst === 0) {
        for (let n = 0; n < (m.burst === 0 ? 5 : 1); n++) {
          const pts: number[][] = [];
          let x = x0 + Math.random() * w;
          for (let y = y0 + Math.random() * h * 0.7, end = y + 10 + Math.random() * 25; y < end; y += 2) pts.push([Math.round(x), Math.round(y)]), (x += Math.round((Math.random() - 0.5) * 4));
          m.bolts.push({ pts, t: 0 });
          m.flash = Math.max(m.flash, m.burst === 0 ? 1 : 0.5); // the bolt lights him up
        }
        m.next = 0.3 + Math.random() * 0.6;
      }
      for (const b of m.bolts) {
        b.t += dt;
        if (Math.floor(b.t * 30) % 3 !== 2) for (const [x, y] of b.pts) g.fillStyle(0xff6a2a, 0.5 * k).fillRect(x - 1, y - 1, 3, 3).fillStyle(0xfff0a0, k).fillRect(x, y, 1, 1);
      }
      m.bolts = m.bolts.filter((b) => b.t < 0.16);
    }
    if (i === 2) { // sparks off the wrench on his sleeve
      m.next -= dt;
      const n = m.burst === 0 ? 30 : m.next <= 0 ? 4 : 0;
      if (m.next <= 0) m.next = 0.12 + Math.random() * 0.3;
      for (let s = 0; s < n; s++) dot({ x: this.wx(872), y: this.wy(402), vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, g: 140, life: 0.6, color: [0xffffff, 0xffd27a, 0xff9a3a][s % 3] });
    }
    if (i === 3 && Math.random() < dt * 30 * k) // snow swirling round him
      dot({ x: x0 + Math.random() * w, y: y0 + Math.random() * h * 0.3, vx: (Math.random() - 0.5) * 16, vy: 8 + Math.random() * 10, life: 4, color: Math.random() < 0.3 ? 0xbfe8ff : 0xffffff });
  }

  /** A particle, 1 px: in the world, so the water reflects it; below the horizon the reflection covers what's drawn
   * there, so it's drawn again over the water. */
  private spark(color: number, a: number, x: number, y: number) {
    x = Math.round(x), y = Math.round(y);
    this.parts.fillStyle(color, a).fillRect(x, y, 1, 1);
    if (this.reflect && y >= this.wy(IMG.horizon)) this.top.fillStyle(color, a).fillRect(x, y, 1, 1);
  }

  /** Embers rising over everything, and the logo's shine. */
  private drawOver(dt: number) {
    if (Math.random() < dt * 10) this.ember(Math.random() * this.vw, this.wy(IMG.horizon) - Math.random() * 20, (Math.random() - 0.5) * 6, -6 - Math.random() * 12);
    for (const e of this.embers) {
      e.vx += Math.sin(this.t * 2 + e.max * 10) * 5 * dt, e.x += e.vx * dt, e.y += e.vy * dt, e.life -= dt;
      this.spark(e.color, Math.min(1, (e.life / e.max) * 2) * 0.9, e.x, e.y);
    }
    this.embers = this.embers.filter((e) => e.life > 0 && e.y > -4);
    if (!this.landed) return this.shine.setVisible(false);
    const w = this.logo.width, sweep = ((this.t % 4) / 0.7) * (w + 40) - 20; // in the logo's own px
    this.shine.setVisible(sweep < w).setPosition(this.logo.x - this.logo.displayWidth / 2, this.logo.y - this.logo.displayHeight / 2).setAlpha(0.4).setCrop(Math.max(0, sweep), 0, 14, this.logo.height);
  }
}
