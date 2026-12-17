import * as Phaser from 'phaser';
import { sfx, type Sfx } from '../../audio/sound';
import { lastDevice, PadReader } from '../../input/gamepad';
import { text } from '../../ui/font';
import { registerFilters } from '../../fx/filters';
import { Reflect } from '../../fx/reflect';
import { Wind } from '../../fx/wind';
import { Edges } from '../../fx/edges';
import { uiView } from '../../view';
import { Card } from './card';
import { IMG, posterFit } from './fit';
import { edgePaths, nearestOther, regionOutline } from './paths';

/**
 * The title: the Shadowpaw poster (a ChatGPT painting, public/assets/title/poster.webp) in the sharp view (view.ts
 * `nativeView`), all of it, as big as the window allows, between black bars (fit.ts). It lives: Shadowpaw's eyes
 * burn, lightning runs along the spear and its light bleeds into the water, light shimmers on it, embers rise. Hover one of the four (or left /
 * right) and the light finds them: the rest dims, they glow in their colour with their own effect, their name and how to open
 * their card show bottom right. The logo sits on the water in the middle, the menu bottom left. The four are cut out
 * (PixelLab, then `npm run art:title`: the sky behind them, their shut eyes, their wind maps) so they breathe, sway,
 * blink, have wind in their hair, follow the pointer a little and lean in when picked. Text and effects are drawn in chunky pixels (the camera zoomed, `uiView`) to match
 * the painting's.
 */

const EYES = [[677, 122], [857, 122]];
/** Shadowpaw's head in the sky, in the painting's px: the part cut out to blow in the wind, and its face's middle, which stays still. */
const CAT = { x: 520, y: 0, w: 500, h: 285, cx: 767, cy: 140, rx: 235, ry: 150 };
/** Shadowpaw's cape, in the painting's px: the part cut out to blow in the wind, and where it hangs from his shoulder. */
const CAPE = { x: 800, y: 515, w: 260, h: 202, ax: 815, ay: 525,
  tail: [[852, 712], [858, 670], [880, 658], [950, 655], [950, 712]], tx: 862, ty: 708, // his tail, under it, and where it leaves him
  around: [[815, 525], [860, 548], [940, 558], [1010, 575], [1055, 605], [1055, 700], [880, 700], [848, 640], [830, 580]] }; // clear of his body and Kristian's arm
/** Shadowpaw's body below, in the painting's px: cut out to ruffle in the wind, left of his cape and clear of his spear. */
const BODY = { x: 684, y: 425, w: 196, h: 280,
  around: [[684, 425], [805, 425], [815, 525], [830, 580], [848, 640], [880, 700], [684, 700]] };
const SPEAR = { x: 665, tip: 395, foot: 705, front: [630, 384] }; // front: where spear.png sits (art/title.mjs SPEAR_AT)
const SUN = [690, 690];
const MIRROR = 653; // the painting's reflection: a thing at y shows at horizon + (MIRROR - y) * 0.58 (measured on Marcus)
const LAPTOP = [330, 505];
const IDLE_EYES = 20; // s without input before Shadowpaw's eyes flare and the world darkens
const LOGO_AT = 1.0, INTRO_END = 1.3; // s into the intro: the logo slams, everything's in

/** What lightning needs to run along a picture's lines: a member, or Shadowpaw's spear. */
type Sparker = Pick<Member, 'paths' | 'bolts' | 'light' | 'who' | 'burst' | 'next' | 'flash' | 'at'>;

type Who = { name: string; nick?: string; role: string; color: number; sound: Sfx; x: number; y: number; hit: number[]; cut: number[]; breath: number; sway: number; gust: number };
// name: who they are in the code and the art's keys; nick: what the game calls them (what the squad calls each other), if not
// their name. x, y: their chest; hit: x, y, w, h of what the pointer can hover; cut: where their cut-out sits (as art/title.mjs CROP);
// all in the painting's px. breath: breaths a second; sway: how far they rock, in radians; gust: px the wind moves
// their hair's tips (Jonas: a cap).
const WHO: Who[] = [
  { name: 'Marcus', nick: 'Macca', role: 'The hacker', color: 0x3fd8ff, sound: 'zap', x: 245, y: 400, hit: [110, 170, 280, 440], cut: [100, 165], breath: 0.22, sway: 0.003, gust: 4 },
  { name: 'Christian', nick: 'Wrightern', role: 'The speedster', color: 0xff6a2a, sound: 'slowmo', x: 555, y: 400, hit: [410, 170, 290, 440], cut: [405, 165], breath: 0.42, sway: 0.005, gust: 5.5 }, // restless
  { name: 'Kristian', nick: 'Kren', role: 'The fixer', color: 0xf0a030, sound: 'swing', x: 935, y: 400, hit: [820, 170, 230, 440], cut: [815, 165], breath: 0.28, sway: 0.0035, gust: 4 },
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

/**
 * A bolt growing along the lines: its head at `s` on `path`, moving `dir`, the channel it has lit so far in `pts`
 * (picture px; a jump between lines is a straight leap). It steps forward in jerks until `max` points long, then
 * strikes (`struck`: its age then) and flickers out. `shape` is each point's sideways kink, re-formed now and then.
 */
type Bolt = { path: number[][]; s: number; dir: number; pts: number[][]; max: number; t: number; struck?: number; stepIn: number; shape: number[]; shapeIn: number; flick: number; flickIn: number; gone: number };

/** A pulse of data racing along a line: its head at `s`, a tail of the last points it passed. */
type Pulse = { path: number[][]; s: number; dir: number; speed: number; tail: number[][]; life: number };
/** A spot weld on one of the lines: it creeps a few points, laying a bead of points that cool (their age in s). */
/** A patch of dirt on Kristian: oil (a dark glossy blob that may drip) or dust (a spray of fine specks). In picture px. */
type Smudge = { x: number; y: number; oil: boolean; blobs: number[][]; age: number; life: number; drip: number };
type Torch = { path: number[][]; s: number; dir: number; speed: number; seam: { p: number[]; age: number }[]; life: number };
/** Where Marcus's laptop screen lights him from, in his picture's px: between its lid and base, facing him. */
const SCREEN_AT = [190, 368];
/** A point in the middle of the back of his laptop's lid, in his picture's px. */
const LID = [245, 330];
/** Marcus's laptop and the hand under it, in his picture's px: his code rain keeps off them. */
const LAPTOP_AREA = [[132, 388], [186, 306], [288, 276], [292, 432], [212, 432], [136, 400]];

/** Tiny 3 × 5 pixel glyphs for Marcus's code rain: 0-9, A-F and a few symbols, a row a number (3 bits, left is 4). */
const GLYPHS = [
  [7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 2, 2, 2],
  [7, 5, 7, 5, 7], [7, 5, 7, 1, 7], [2, 5, 7, 5, 5], [6, 5, 6, 5, 6], [7, 4, 4, 4, 7], [6, 5, 5, 5, 6], [7, 4, 6, 4, 7], [7, 4, 6, 4, 4],
  [5, 2, 5, 2, 5], [0, 2, 7, 2, 0], [1, 2, 2, 2, 4], [7, 0, 7, 0, 7],
];
/** A column of Marcus's code rain: where (picture px), how fast, how long, and its glyphs, which keep changing. */
type Rain = { x: number; y: number; speed: number; len: number; glyphs: number[]; swap: number };

/** A frost needle on Jonas's stick: at loop point `j`, pointing out from the edge, `turn` off square, `len` long (view px), with side branches. */
type Needle = { j: number; turn: number; len: number; branches: number[][] }; // a branch: where along it (0 to 1), which side (±1), how long
/** A snowflake: `near` (0 far, 1 close) sets its size, brightness and speed; it sways as it falls and melts at `end`. */
type Flake = { x: number; y: number; near: number; phase: number; sway: number; end: number; age: number; edge: number }; // edge: how faint it is for being far out to the side

type Dot = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; g?: number; fine?: boolean }; // fine: about half a view px, for the lightning's sparks
type Member = {
  who: Who;
  back: Phaser.GameObjects.Image; // their glow, in their colour
  name: Phaser.GameObjects.BitmapText;
  light: number; // eases to 1 while in focus
  burst: number; // s since they took focus
  next: number; // s to their next spark or bolt
  bolts: Bolt[]; // Christian's lightning, running along the lines of his picture
  paths?: number[][][]; // the lines of their picture, in its px (paths.ts): their energy runs along them
  pulses: Pulse[]; // Marcus's data running along his lines
  torches: Torch[]; // Kristian's welding torches
  snow: Flake[]; // Jonas's snow
  stick?: { loop: number[][]; start: number; rime: number[]; needles: Needle[] }; // the outline of Jonas's bandy stick, and the frost on it
  ice: number; // how long his stick has been icing over
  melt: number; // how long it has been thawing since he lost focus, -1 while not
  dirt: Smudge[]; // Kristian getting grubby
  clean: number; // s since he lost focus, his dirt fading; -1 while in focus
  pic?: { d: Uint8ClampedArray; w: number; h: number }; // his picture's pixels, to keep dirt on him
  weldPaths?: number[][][]; // Kristian's lines below his chin: no welds on his face
  glitch: number; // s left of Marcus's lines jumping sideways
  at: { x: number; y: number; sx: number; sy: number; rot: number; ax: number; h: number }; // where his picture is drawn this frame: its px to the view's
  body: Phaser.GameObjects.Image; // their cut-out, over the sky patch that hides the painted original
  aura: Phaser.GameObjects.Image; // a blurred copy in their colour behind them: light spilling round them while lit
  bright: Phaser.GameObjects.Image; // an added copy: lit up, and Christian's lightning flashing on him
  screen?: Phaser.GameObjects.Image; // Marcus: his laptop's light on him
  rain: Rain[]; // Marcus's code rain
  starts?: number[][]; // Marcus: where on his lines pulses leave the laptop: path index, point index, direction away
  edges?: { img: Phaser.GameObjects.Image; fx: Edges }; // the lines of their picture, lit in their colour while they're in focus
  blink: Phaser.GameObjects.Image; // their eye shut, shown for a moment
  winds: Wind[]; // one per moving copy (none without WebGL, or for Jonas)
  lean: number; // eases to 1 while in focus: they lean in
  flash: number;
  blinkAt: number; // when they next blink (s), and how long the one going on still lasts
  blinkFor: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Whether (x, y) is inside the polygon `poly`. */
const inside = (poly: number[][], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** 0 below a, 1 above b, easing between. */
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (v: number, to: number, dt: number, rate = 10) => v + (to - v) * (1 - Math.exp(-rate * dt));
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Cheap repeatable noise in 0–1. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** One of the lines, at random: the long ones (an outline, a stripe) much more often than the short. */
const pickPath = (paths: number[][][]) => {
  let r = Math.random() * paths.reduce((n, p) => n + p.length ** 2, 0);
  for (const p of paths) if ((r -= p.length ** 2) < 0) return p;
  return paths[0];
};

/** Their picture's px to the view's, where it's drawn this frame (breathing, leaning, swaying). */
/** Lines cut to below a height (y in the picture's px; Kristian's chin is at about 140, measured off the painting), so welds stay off his face. */
function belowChin(paths: number[][][], chin = 140) {
  const out: number[][][] = [];
  for (const p of paths) {
    let run: number[][] = [];
    for (const q of p) {
      if (q[1] >= chin) run.push(q);
      else if (run.length) (out.push(run), (run = []));
    }
    out.push(run);
  }
  return out.filter((r) => r.length >= 4);
}

const viewOf = (m: { at: { x: number; y: number; sx: number; sy: number; rot: number; ax: number; h: number } }) => {
  const { x, y, sx, sy, rot, ax, h } = m.at, cos = Math.cos(rot), sin = Math.sin(rot);
  return ([px, py]: number[]) => {
    const lx = (px - ax) * sx, ly = (py - h) * sy;
    return [x + lx * cos - ly * sin, y + lx * sin + ly * cos];
  };
};

export class SquadTitle {
  focus = -1; // the one in focus, -1 none
  readonly menuX: number; // "Press any key", then the menu: bottom left, over the water; on a tall screen, in the black bar below
  readonly menuY: number;
  readonly textDepth: number; // the menu's: over the black bars when it's in one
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
  private bleed = 0; // how much a strike on the spear brightens its light in the water
  private catWind?: Wind; // the wind in Shadowpaw's fur
  private capeWind?: Wind; // and in his cape
  private bodyWind?: Wind; // and in the fur at his body's edges
  private spear!: Sparker; // lightning on Shadowpaw's spear, the way Christian's runs, in the spear's purple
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
    if (registerFilters(scene.game)) {
      const src = poster.texture.getSourceImage() as HTMLImageElement;
      this.catWind = this.catFur(src);
      this.bodyWind = this.body(src);
      this.capeWind = this.cape(src); // after his body: it hangs over it
    }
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
    // On a tall screen (a phone), where the painting is small and the bar below it has room, they go in that bar
    // instead, centred: the name and hint, then the menu, so none of the painting is covered.
    const water = this.wy(IMG.horizon), bar = (scene.scale.height - fit.y - fit.h) / this.k, block = 12 + 12 + 6 + 4 * 12; // name, hint, a gap, four items
    const below = bar >= block + 8;
    let capX: number, capY: number;
    if (below) {
      const top = this.vh + Math.min(24, (bar - block) / 2);
      [this.menuX, this.menuY, capX, capY, this.textDepth] = [Math.round(this.vw / 2), top + 36, Math.round(this.vw / 2), top + 6, 101];
    } else {
      this.menuX = Phaser.Math.Clamp(this.wx(WHO[0].x), 46, this.vw / 2 - 60);
      this.menuY = Math.min(water + 22, this.vh - 4 * 12 - 2); // all four items above the bottom bar
      // The menu mirrored: name and hint on its first two rows, their right edge as far in as the menu's left edge.
      const probe = text(scene, this.menuX, 0, '> Continue <');
      [capX, capY, this.textDepth] = [this.vw - (this.menuX - probe.width / 2), this.menuY, 10];
      probe.destroy();
    }
    // The spear is in front of Christian: he leans, sways and glows behind it.
    scene.add.image(this.wx(SPEAR.front[0]), this.wy(SPEAR.front[1]), 'title-spear').setOrigin(0).setScale(this.sc / this.k).setDepth(0.68);
    this.spear = {
      paths: this.spearPaths(), bolts: [], light: 0, who: { color: 0xd04aff } as Who, burst: 99, next: 0, flash: 0,
      at: { x: this.wx(SPEAR.front[0]), y: this.wy(SPEAR.front[1]), sx: this.sc / this.k, sy: this.sc / this.k, rot: 0, ax: 0, h: 0 }, // it stands still
    };
    this.members = WHO.map((who, i) => ({
      who, light: 0, burst: 99, next: 1 + hash(i), bolts: [], pulses: [], rain: [], torches: [], dirt: [], clean: -1, snow: [], ice: 0, melt: -1, glitch: 0, at: { x: 0, y: 0, sx: 1, sy: 1, rot: 0, ax: 0, h: 0 }, lean: 0, flash: 0, blinkAt: 1.5 + 3 * hash(i + 7), blinkFor: 0,
      back: glow(who.color, 4),
      ...this.layers(who),
      name: text(scene, capX, capY, who.nick ?? who.name).setOrigin(below ? 0.5 : 1, 0.5).setDepth(below ? 101 : 8), // each one's name in the same place, level with the menu's first row
    }));
    this.hint = text(scene, capX, capY + 12, '').setOrigin(below ? 0.5 : 1, 0.5).setDepth(below ? 101 : 8).setAlpha(0).setTint(0x8a7aa0);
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

  private openCard(quiet = false) {
    if (this.focus < 0) return;
    this.skipIntro();
    const fresh = !this.card;
    this.card?.destroy();
    const who = WHO[this.focus];
    this.card = new Card(this.scene, this.vw, this.vh, who, lastDevice.pad);
    if (!fresh) return;
    if (!quiet) sfx(this.scene, 'ui-pick');
    this.onCard?.(true);
  }

  /** Whether a character card is open. */
  get cardOpen() {
    return !!this.card;
  }

  /**
   * After the title restarts for a new window size: the same one in focus, and their card open again if it was,
   * without the sound and burst of picking them.
   */
  restore(focus: number, card: boolean) {
    if (focus < 0 || focus >= WHO.length) return;
    this.focus = focus;
    if (card) this.openCard(true);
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
      edges: this.edgeLayer(who, copy(0.66).setBlendMode(Phaser.BlendModes.ADD)),
      screen: who.name === 'Marcus' ? copy(0.67, this.screenLight(key)).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0) : undefined,
      paths: this.picturePaths(key),
      winds,
    };
  }

  /**
   * How bright their lines glow, in their own way. Christian: unsteady electric light, a new level every 50 ms, a dip
   * now and then, a jump with each strike. Marcus and Kristian: none, their laptop and welds light them. Jonas: ice,
   * a slow cold shimmer.
   */
  private lineLight(m: Member, i: number, dt: number) {
    const t = this.t, step = Math.floor(t * 20);
    if (i === 1) return 0.6 * (hash(step * 3 + 11) < 0.12 ? 0.35 : 0.7 + 0.3 * hash(step)) + 0.5 * m.flash;
    if (i === 0 || i === 2) return 0; // their light comes from their laptop and welds: an outline glowing all over reads too much like Christian's
    return 0.4 + 0.12 * Math.sin(t * 1.3) * Math.sin(t * 0.7 + 1);
  }

  /** How bright Marcus's laptop shines on him: a screen's light, steady with a faint shimmer, dimming now and then as
   * what's on it changes, and now and then a glitch that flashes it bright. */
  private screenFlicker(m: Member, dt: number) {
    m.glitch -= dt;
    if (m.light > 0.5 && Math.random() < dt * 0.35) m.glitch = 0.06 + Math.random() * 0.08;
    const t = this.t, scene = hash(Math.floor(t * 1.5) + 3); // what's on the screen, changing every 2/3 s
    return m.glitch > 0 ? 1.25 : (scene < 0.2 ? 0.6 : 0.85 + 0.1 * scene) + 0.04 * Math.sin(t * 47);
  }

  /** The lines lit: an added copy of them that the Edges filter turns into their lines, in light. */
  private edgeLayer(who: Who, img: Phaser.GameObjects.Image) {
    if (!img.filters) return void img.destroy(); // no WebGL: no lines
    const fx = img.filters.internal.add(new Edges(img.filterCamera)) as Edges;
    fx.color = [who.color >> 16, (who.color >> 8) & 255, who.color & 255].map((c) => Math.min(1, (c / 255) * 0.8 + 0.2)); // mostly their colour, a touch toward white so it reads as light
    return { img, fx };
  }

  /** The lines of a cut-out's picture, as paths for lightning to run along. */
  /** The spear's lines, cut where they cross Shadowpaw's paw on it (warm orange), so lightning keeps to the spear. */
  private spearPaths() {
    const { d, w, h } = this.picture('title-spear'), paw = (q: number[]) => {
      const i = (Math.round(q[1]) * w + Math.round(q[0])) * 4;
      return d[i] > 150 && d[i] > d[i + 2] + 40 && d[i + 1] > 60;
    };
    const out: number[][][] = [];
    for (const p of edgePaths(d, w, h)) {
      let run: number[][] = [];
      for (const q of p) if (paw(q)) (out.push(run), (run = [])); else run.push(q);
      out.push(run);
    }
    return out.filter((r) => r.length >= 4);
  }

  private picturePaths(key: string) {
    const { d, w, h } = this.picture(key);
    return edgePaths(d, w, h);
  }

  private picture(key: string) {
    const src = this.scene.textures.get(key).getSourceImage() as HTMLImageElement, c = document.createElement('canvas');
    [c.width, c.height] = [src.width, src.height];
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(src, 0, 0);
    return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  }

  /** A part of the painting cut out over itself to blow in the wind: `at` says, for each of its px (and the
   * painting's colour there), how much the wind moves it (0 to 1) and which way. */
  private blow(src: HTMLImageElement, key: string, r: { x: number; y: number; w: number; h: number }, at: (x: number, y: number, px: Uint8ClampedArray) => number[]) {
    const { x: x0, y: y0, w, h } = r;
    if (!this.scene.textures.exists(key)) { // built once: the title restarts on every visit and resize
      const part = document.createElement('canvas'), map = document.createElement('canvas');
      [part.width, part.height, map.width, map.height] = [w, h, w, h];
      const pg = part.getContext('2d', { willReadFrequently: true })!;
      pg.drawImage(src, x0, y0, w, h, 0, 0, w, h);
      const px = pg.getImageData(0, 0, w, h).data, g = map.getContext('2d')!, img = g.createImageData(w, h), enc = (v: number) => Math.round(127.5 + 127.5 * v);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const [k, dx, dy] = at(x, y, px);
          img.data.set([Math.round(255 * clamp01(k)), enc(dx), enc(dy), 255], (y * w + x) * 4);
        }
      g.putImageData(img, 0, 0);
      this.scene.textures.addCanvas(key, part)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.scene.textures.addCanvas(`${key}-wind`, map);
    }
    const img2 = this.scene.add.image(this.wx(x0), this.wy(y0), key).setOrigin(0).setScale(this.sc / this.k).setDepth(0.1);
    return img2.enableFilters().filters!.internal.add(new Wind(img2.filterCamera, `${key}-wind`)) as Wind;
  }

  /** Shadowpaw's head in the sky: still in the middle of his face, his fur swaying outward more the further out it
   * is, and nothing at the cut-out's edges, so no seam shows. */
  private catFur(src: HTMLImageElement) {
    const { x: x0, y: y0, w, h } = CAT;
    return this.blow(src, 'title-cat', CAT, (x, y) => {
      const dx = (x + x0 - CAT.cx) / CAT.rx, dy = (y + y0 - CAT.cy) / CAT.ry, e = Math.hypot(dx, dy) || 1;
      const edge = Math.min(x, w - 1 - x, h - 1 - y, y + 30) / 25; // the top is the painting's own edge: it may move there
      return [smooth(0.42, 0.95, e) * clamp01(edge), (dx / e) * 0.9, (dy / e) * 0.5]; // outward, flatter up and down
    });
  }

  /** Shadowpaw's body below: only where his dark fur meets the sky does the wind ruffle it (his head, ears and back
   * most, less lower down), so his armour's lines inside never wobble. */
  private body(src: HTMLImageElement) {
    const { x: x0, y: y0, w, h } = BODY, R = 3;
    const at = (px: Uint8ClampedArray, x: number, y: number) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
    const fur = (px: Uint8ClampedArray, x: number, y: number) => { const [r, g, b] = at(px, x, y); return r < 150 && g < 90 && b > g + 5 ? 1 : 0; };
    const sky = (px: Uint8ClampedArray, x: number, y: number) => { const [r, g, b] = at(px, x, y); return r > 170 && g > 50 && b < 170 ? 1 : 0; };
    return this.blow(src, 'title-body', BODY, (x, y, px) => {
      if (!inside(BODY.around, x + x0, y + y0)) return [0, 0, 0];
      let f = 0, s2 = 0, n = 0;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++)
          if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) (f += fur(px, x + dx, y + dy)), (s2 += sky(px, x + dx, y + dy)), n++;
      const m = f / n, edge = Math.min(1, 6 * m * (1 - m)) * Math.min(1, (4 * s2) / n); // fur's edge, next to sky
      return [edge * (0.35 + 0.65 * smooth(600, 450, y + y0)), 1, -0.25]; // blown the way his cape is
    });
  }

  /** Shadowpaw's cape: still where it hangs from his shoulder, fluttering more towards its tattered ends, mostly up
   * and down; and his tail under it, swishing. Only its dark purple, softened a few px outward so its edges flutter over the sky without the sky
   * warping. */
  private cape(src: HTMLImageElement) {
    const { x: x0, y: y0, w, h } = CAPE, R = 4;
    const cloth = (px: Uint8ClampedArray, x: number, y: number) => {
      const i = (y * w + x) * 4, [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      return (inside(CAPE.around, x + x0, y + y0) || inside(CAPE.tail, x + x0, y + y0)) && r < 150 && g < 90 && b > g + 15 ? 1 : 0; // dark purple, not the orange sky
    };
    let mask: Float32Array | undefined;
    return this.blow(src, 'title-cape', CAPE, (x, y, px) => {
      if (!mask) { // softened once: an average over a little square round each px
        mask = new Float32Array(w * h);
        for (let yy = 0; yy < h; yy++)
          for (let xx = 0; xx < w; xx++) {
            let sum = 0, n = 0;
            for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (xx + dx >= 0 && yy + dy >= 0 && xx + dx < w && yy + dy < h) (sum += cloth(px, xx + dx, yy + dy)), n++;
            mask[yy * w + xx] = sum / n;
          }
      }
      const m = Math.min(1, mask[y * w + x] * 1.5);
      if (inside(CAPE.tail, x + x0, y + y0)) { // his tail swishes: turning round where it leaves him, more towards its tip
        const dx = x + x0 - CAPE.tx, dy = y + y0 - CAPE.ty, d = Math.hypot(dx, dy) || 1;
        return [m * smooth(5, 75, d), -dy / d, dx / d];
      }
      const far = smooth(0, 1, Math.hypot(x + x0 - CAPE.ax, (y + y0 - CAPE.ay) * 0.6) / 190); // from his shoulder out
      const edge = clamp01(Math.min(x, w - 1 - x, h - 1 - y, y) / 15);
      return [m * far * edge, 0.3, 0.95];
    });
  }

  /** Marcus's laptop light, as a texture of his own picture: cyan, falling off from the laptop's screen, on what
   * faces it (his hoodie, chest, arm and chin), not the back of the lid. Shaded by the picture so the folds show. */
  private screenLight(key: string) {
    const out = `${key}-screen`;
    if (this.scene.textures.exists(out)) return out; // built once: the title restarts on every visit and resize
    const { d, w, h } = this.picture(key), c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const g = c.getContext('2d')!, img = g.createImageData(w, h);
    // The lid's back, facing us, gets none: found by flooding its flat dark colour out from its middle, then softened
    // over a few px so the light fades off at its edge instead of stopping in a line.
    const lid = new Float32Array(w * h), at = (x: number, y: number) => (y * w + x) * 4, s0 = at(LID[0], LID[1]), todo = [LID[0], LID[1]];
    const like = (i: number) => d[i + 3] > 200 && Math.abs(d[i] - d[s0]) + Math.abs(d[i + 1] - d[s0 + 1]) + Math.abs(d[i + 2] - d[s0 + 2]) < 40;
    lid[LID[1] * w + LID[0]] = 1;
    while (todo.length) {
      const y = todo.pop()!, x = todo.pop()!;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]])
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !lid[ny * w + nx] && like(at(nx, ny))) (lid[ny * w + nx] = 1), todo.push(nx, ny);
    }
    const soft = new Float32Array(w * h), R = 3;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0, n = 0;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) (sum += lid[(y + dy) * w + x + dx]), n++;
        soft[y * w + x] = sum / n;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, open = 1 - soft[y * w + x];
        const dist = Math.hypot((x - SCREEN_AT[0]) * 0.8, y - SCREEN_AT[1]), fall = Math.min(1, 1.4 * Math.max(0, 1 - dist / 125) ** 2.2); // strong close to it, gone by his shoulders
        if (!d[i + 3] || !fall || open <= 0) continue;
        const shade = 0.45 + 0.55 * ((0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255) ** 0.6, v = fall * shade * open * (d[i + 3] / 255);
        img.data.set([0x3f * v, 0xd8 * v, 0xff * v, 255 * v], i);
      }
    g.putImageData(img, 0, 0);
    this.scene.textures.addCanvas(out, c)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return out;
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
    m.at = { x, y, sx, sy, rot, ax: Math.floor(w / 2), h };
    place(m.body);
    place(m.blink).setVisible(m.blinkFor > 0);
    if (m.edges) {
      place(m.edges.img);
      m.edges.fx.rest = m.light * this.lineLight(m, i, dt);
    }
    place(m.aura).setAlpha(m.light * (0.75 + 0.15 * Math.sin(this.t * 6)));
    if (m.screen) place(m.screen).setAlpha(m.light * this.screenFlicker(m, dt));
    place(m.bright).setTint(m.flash > 0.01 ? 0xfff0c0 : who.color).setAlpha((m.screen ? 0.03 : 0.1) * m.light + 0.45 * m.flash); // Marcus is lit by his laptop, not all over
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
    if (this.bodyWind) (this.bodyWind.time = this.t * 1.1), (this.bodyWind.amp = 2 * (0.6 + 0.4 * Math.sin(this.t * 0.37 + 1) * Math.sin(this.t * 0.19))); // the same gusts as his cape
    if (this.capeWind) (this.capeWind.time = this.t * 1.3), (this.capeWind.amp = 3.5 * (0.6 + 0.4 * Math.sin(this.t * 0.37 + 1) * Math.sin(this.t * 0.19))); // cloth flutters faster than fur
    if (this.catWind) (this.catWind.time = this.t * 0.6), (this.catWind.amp = 3 * (0.6 + 0.4 * Math.sin(this.t * 0.31) * Math.sin(this.t * 0.17 + 2))); // slow gusts in his fur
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

    // The spear: its tip pulses, lightning runs along it, its light bleeds into the water below its foot.
    place(this.glows.tip, [SPEAR.x, SPEAR.tip], 110, 0.5 + 0.3 * Math.sin(t * 5) + 0.4 * this.spear.flash); // a strike lights it up
    const sx = Math.round(this.wx(SPEAR.x)), foot = this.wy(SPEAR.foot);
    this.spear.light = on;
    const was = this.spear.flash;
    this.lightning(this.spear, dt, 4);
    this.spear.flash = Math.max(0, this.spear.flash - dt * 4);
    // Its light bleeding into the water below its foot: a column of short dashes, like a strong light in moving
    // water, wavering and shimmering, wider and fainter the deeper (nearer) it goes, white-hot to purple to pink.
    // A strike on the spear brightens it.
    const fy = Math.round(foot);
    if (this.spear.flash > was) this.bleed = 1;
    this.bleed = Math.max(0, this.bleed - dt * 2.5);
    const glow = on * (0.45 + 0.35 * this.bleed);
    for (let n = 0; n < 20; n++) {
      const f = n / 20, y = fy + 1 + 40 * f ** 1.25;
      const wid = (2 + 11 * f) * (0.55 + 0.45 * Math.sin(t * 2.3 + n * 1.7)), x = sx + Math.sin(t * 1.8 + n * 0.9) * (0.5 + 4 * f) + Math.sin(t * 3.1 + n * 2.3) * 2 * f;
      const a = glow * (1 - f) ** 1.3 * (0.5 + 0.5 * Math.sin(t * 4 + n * 2.1));
      if (a < 0.03) continue;
      const c = f < 0.1 ? 0xf0c8ff : f < 0.5 ? 0xd04aff : 0xff6ad0;
      if (hash(n + 21) > 0.65 && wid > 6) { // broken in two, as rippled water breaks it
        const gap = wid * 0.25;
        this.top.fillStyle(c, a).fillRect(x - wid / 2, y, (wid - gap) / 2, 1).fillRect(x + gap / 2, y, (wid - gap) / 2, 1);
      } else this.top.fillStyle(c, a).fillRect(x - wid / 2, y, wid, 1);
    }
    this.top.fillStyle(0xd04aff, 0.15 * glow).fillEllipse(sx, fy, 14, 3); // where it meets the water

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
      else if (m.dirt.length) this.grime(m, dt); // his dirt fades slower than his light
      else if (i === 3 && m.ice > 0) this.iceStick(m, dt); // and his frost finishes thawing
      m.burst += dt;
    });
    for (const d of this.dots) {
      d.vy += (d.g ?? 0) * dt, d.x += d.vx * dt, d.y += d.vy * dt, d.life -= dt;
      this.spark(d.color, clamp01((d.life / d.max) * 2), d.x, d.y, d.fine ? Math.max(1, Math.round(this.k / 2)) / this.k : 1);
    }
    this.dots = this.dots.filter((d) => d.life > 0);
  }

  /** Each one's own energy round them while lit, and a ring of light the moment they're picked. */
  private signature(m: Member, i: number, dt: number) {
    const g = this.parts, k = m.light, c = m.who.color, [hx, hy, hw, hh] = m.who.hit;
    const x0 = this.wx(hx), y0 = this.wy(hy), w = this.ws(hw), h = this.ws(hh), cx = this.wx(m.who.x), cy = this.wy(m.who.y);
    if (m.burst < 0.5 && !m.paths?.length) { // with their lines, their own energy bursts along them instead
      const r = 8 + m.burst * 120;
      g.lineStyle(2, c, 1 - m.burst / 0.5).strokeEllipse(cx, cy, r * 2, r * 2.2);
    }
    const dot = (d: Omit<Dot, 'max'>) => this.dots.push({ ...d, max: d.life });
    if (i === 0) this.codeRain(m, dt);
    if (i === 3) (this.snowfall(m, dt), this.iceStick(m, dt));
    else if (m.paths?.length) [this.pulses, this.lightning, this.weld][i].call(this, m, dt);
    if (i === 2) this.grime(m, dt);
    if (i === 2) { // sparks off the wrench on his sleeve
      m.next -= dt;
      const n = m.burst === 0 ? 30 : m.next <= 0 ? 4 : 0;
      if (m.next <= 0) m.next = 0.12 + Math.random() * 0.3;
      for (let s = 0; s < n; s++) dot({ x: this.wx(872), y: this.wy(402), vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, g: 140, life: 0.6, color: [0xffffff, 0xffd27a, 0xff9a3a][s % 3], fine: true });
    }
  }

  /** Lightning running along the lines of their picture: a few bolts at a time while lit, a burst as they're picked.
   * Each grows along the lines in jerks, leaping across to a nearby line at a line's end (or, with none near,
   * discharging off it in sparks), then strikes and dies back from where it started to its tip: a thin zigzag with a glow in their colour, a white-hot core and now and then a fork. */
  private lightning(m: Sparker, dt: number, most = 7) {
    const paths = m.paths!, g = this.parts, k = m.light, color = m.who.color;
    const spawn = () => {
      const path = pickPath(paths), s = Math.floor(Math.random() * path.length);
      m.bolts.push({ path, s, dir: Math.random() < 0.5 ? -1 : 1, pts: [path[s]], max: 18 + Math.random() * 30, t: 0, stepIn: 0, shape: [0], shapeIn: 0, flick: 1, flickIn: 0, gone: 0 });
    };
    if (m.burst === 0) for (let n = 0; n < 8; n++) spawn(), (m.flash = 1);
    m.next -= dt;
    while (k > 0.3 && m.bolts.length < Math.round(most * k) && m.next <= 0) spawn(), (m.next = 0.05 + Math.random() * 0.2);
    const view = viewOf(m);
    const kink = (prev: number) => prev * 0.55 + (Math.random() - 0.5) * 2.4; // a zigzag that wanders, not noise
    for (const b of m.bolts) {
      b.t += dt;
      // Growing: the head jerks forward a few points at a time, the way lightning gropes its way.
      if (b.struck === undefined) {
        for (b.stepIn -= dt; b.stepIn <= 0 && b.struck === undefined; b.stepIn += 0.025 + Math.random() * 0.045) {
          for (let n = 2 + Math.floor(Math.random() * 5); n > 0; n--) {
            const next = b.s + b.dir;
            if (next < 0 || next >= b.path.length) { // a line's end: leap onto a nearby line, or strike here
              const [ex, ey] = b.path[b.s], other = nearestOther(paths, b.path, ex, ey);
              if (!other) { // nowhere to go: it discharges off the end in a spray of sparks, then strikes
                const [hx, hy] = view(b.path[b.s]);
                for (let n = 0; n < 6; n++) this.dots.push({ x: hx, y: hy, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60 - 10, g: 60, life: 0.35, max: 0.35, color: n % 2 ? color : 0xfff4d8, fine: true });
                b.struck = b.t;
                break;
              }
              (b.path = other.path), (b.s = other.i), (b.dir = other.dir);
            } else b.s = next;
            b.pts.push(b.path[b.s]), b.shape.push(kink(b.shape[b.shape.length - 1]));
            if (b.pts.length >= b.max) { b.struck = b.t; break; }
          }
        }
        if (b.t > 0.7) b.struck ??= b.t;
        if (b.struck !== undefined) m.flash = Math.max(m.flash, 0.6); // the strike lights him up
      }
      if ((b.shapeIn -= dt) <= 0) { // re-form the kinks now and then: it crackles, but holds a shape for a moment
        for (let j = 0; j < b.shape.length; j++) b.shape[j] = kink(j ? b.shape[j - 1] : 0);
        b.shapeIn = 0.05 + Math.random() * 0.06;
      }
      if ((b.flickIn -= dt) <= 0) (b.flick = [1, 1, 1, 0.55, 0.2][Math.floor(Math.random() * 5)]), (b.flickIn = 0.03 + Math.random() * 0.04);
      const since = b.struck === undefined ? -1 : b.t - b.struck;
      // After the strike it doesn't vanish at once: it dies back from where it started towards its tip, flickering.
      const a = k * (since < 0 ? 0.8 * b.flick : since < 0.06 ? 1 : 0.85 * b.flick * Math.min(1, (0.4 - since) / 0.08));
      const from = since < 0.06 ? 0 : Math.floor(b.pts.length * Math.min(1, (since - 0.06) / 0.3));
      if (b.pts.length - from < 2 || a <= 0) continue;
      const pts = b.pts.map((p, j) => {
        const [vx, vy] = view(p), [nx, ny] = view(b.pts[Math.min(j + 1, b.pts.length - 1)]), [px, py] = view(b.pts[Math.max(j - 1, 0)]);
        const dx = nx - px, dy = ny - py, len = Math.hypot(dx, dy) || 1;
        return new Phaser.Math.Vector2(vx - (dy / len) * b.shape[j], vy + (dx / len) * b.shape[j]); // kinked sideways to the line
      });
      for (; b.gone < from; b.gone++) // where it dies back, it crumbles into sparks, still crackling with its energy
        if (Math.random() < 0.45) {
          const p = pts[b.gone], t = Math.random() * Math.PI * 2, v = 15 + Math.random() * 35, life = 0.2 + Math.random() * 0.25;
          this.dots.push({ x: p.x, y: p.y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - 8, g: 30, life, max: life, color: Math.random() < 0.5 ? color : 0xfff4d8, fine: true });
        }
      pts.splice(0, from);
      const strike = since >= 0 && since < 0.06;
      g.lineStyle(strike ? 3 : 2, color, (strike ? 0.4 : 0.2) * a).strokePoints(pts); // glow
      g.lineStyle(1, color, 0.85 * a).strokePoints(pts);
      g.lineStyle(0.5, 0xfff4d8, a).strokePoints(pts); // white-hot core
      if (Math.random() < (strike ? 0.6 : 0.15)) { // a fork off the channel
        const p = pts[Math.floor(Math.random() * pts.length)], t = Math.random() * Math.PI * 2, f = [p];
        for (let n = 1; n <= 2 + Math.floor(Math.random() * 3); n++) f.push(new Phaser.Math.Vector2(f[n - 1].x + Math.cos(t + (Math.random() - 0.5)) * 2, f[n - 1].y + Math.sin(t + (Math.random() - 0.5)) * 2));
        g.lineStyle(0.5, 0xfff4d8, 0.7 * a).strokePoints(f);
      }
    }
    m.bolts = m.bolts.filter((b) => b.struck === undefined || b.t - b.struck < 0.4);
  }

  /** Marcus: the classic hacker screen on him, columns of code in his cyan raining down over his own silhouette (never the
   * sky round him), a bright head and a fading trail, the glyphs flickering to new ones as they fall. */
  private codeRain(m: Member, dt: number) {
    const pic = (m.pic ??= this.picture(`title-${m.who.name}`)), k = m.light, g = this.parts, view = viewOf(m);
    const on = (x: number, y: number) => {
      const xi = Math.round(x), yi = Math.round(y);
      return xi >= 0 && yi >= 0 && xi < pic.w && yi < pic.h && pic.d[(yi * pic.w + xi) * 4 + 3] > 200;
    };
    const glyph = () => Math.floor(Math.random() * GLYPHS.length);
    const spawn = (y = -Math.random() * 60) => {
      const len = 4 + Math.floor(Math.random() * 7);
      m.rain.push({ x: 4 + Math.floor(Math.random() * (pic.w / 9 - 1)) * 9, y, speed: 50 + Math.random() * 60, len, glyphs: Array.from({ length: len }, glyph), swap: 0 });
    };
    if (m.burst === 0) { m.rain = []; for (let n = 0; n < 10; n++) spawn(Math.random() * pic.h * 0.8); }
    if (k > 0.3 && m.rain.length < 12 && Math.random() < dt * 6) spawn();
    const [ox, oy] = view([0, 0]), [ux, uy] = view([1, 0]), cell = Math.hypot(ux - ox, uy - oy); // one picture px, on screen
    for (const r of m.rain) {
      r.y += r.speed * dt;
      r.swap -= dt;
      if (r.swap <= 0) (r.glyphs[Math.floor(Math.random() * r.len)] = glyph()), (r.swap = 0.05 + Math.random() * 0.15);
      for (let n = 0; n < r.len; n++) { // n 0 is the head, at the bottom
        const gy = Math.floor(r.y / 12) * 12 - n * 12; // they step down a glyph at a time, like a terminal
        if (!on(r.x + 3, gy + 5) || [[0, 0], [6, 0], [0, 10], [6, 10]].some(([cx, cy]) => inside(LAPTOP_AREA, r.x + cx, gy + cy))) continue;
        const head = n === 0, a = k * (head ? 1 : 0.75 * (1 - n / r.len)), c = head ? 0xe0faff : n < 3 ? 0x8fe8ff : m.who.color; // in his cyan
        g.fillStyle(c, a);
        GLYPHS[r.glyphs[n]].forEach((row, yy) => {
          for (let xx = 0; xx < 3; xx++) if (row & (4 >> xx)) {
            const [px, py] = view([r.x + xx * 2 + 0.5, gy + yy * 2 + 0.5]); // each glyph pixel 2 picture px
            g.fillRect(px - cell, py - cell, cell * 2, cell * 2);
          }
        });
      }
    }
    m.rain = m.rain.filter((r) => r.y - r.len * 12 < pic.h);
  }

  /** Marcus: pulses of data stream out of his laptop along his lines like signals on a circuit, a bright square head
   * and a trail of cyan pixels, leaping across to a nearby line at a line's end; a burst of them as he's picked. */
  private pulses(m: Member, dt: number) {
    const paths = m.paths!, g = this.parts, k = m.light, view = viewOf(m), px = 1 / this.k;
    if (!m.starts) { // the points on his lines by the laptop, and which way leads away from it
      const far = (q: number[]) => Math.hypot(q[0] - SCREEN_AT[0], q[1] - SCREEN_AT[1]);
      m.starts = [];
      paths.forEach((p, n) => p.forEach((q, j) => {
        if (far(q) > 40 || j === 0 || j === p.length - 1) return;
        m.starts!.push([n, j, far(p[j + 1]) > far(p[j - 1]) ? 1 : -1]);
      }));
    }
    const spawn = () => { // out of the laptop, along his lines; anywhere if none come near it
      const [n, j, dir] = m.starts!.length ? m.starts![Math.floor(Math.random() * m.starts!.length)] : [-1, 0, 1];
      const path = n >= 0 ? paths[n] : pickPath(paths);
      m.pulses.push({ path, s: n >= 0 ? j : Math.floor(Math.random() * path.length), dir, speed: 40 + Math.random() * 60, tail: [], life: 1 + Math.random() * 1.2 });
    };
    if (m.burst === 0) for (let n = 0; n < 10; n++) spawn();
    m.next -= dt;
    while (k > 0.3 && m.pulses.length < Math.round(8 * k) && m.next <= 0) spawn(), (m.next = 0.05 + Math.random() * 0.15);
    for (const p of m.pulses) {
      p.life -= dt;
      for (let n = Math.floor(p.speed * dt + Math.random()); n > 0; n--) {
        const next = p.s + p.dir;
        if (next < 0 || next >= p.path.length) {
          const [ex, ey] = p.path[p.s], other = nearestOther(paths, p.path, ex, ey);
          if (!other) { p.life = Math.min(p.life, 0.15); break; }
          (p.path = other.path), (p.s = other.i), (p.dir = other.dir);
        } else p.s = next;
        p.tail.unshift(p.path[p.s]);
      }
      p.tail.length = Math.min(p.tail.length, 10);
      const a = k * Math.min(1, p.life * 4);
      p.tail.forEach((q, j) => {
        const [vx, vy] = view(q), size = j === 0 ? 2 * px : px, c = j === 0 ? 0xeaffff : j < 3 ? 0x8fe8ff : m.who.color; // all his cyan, like his code rain
        g.fillStyle(c, a * (1 - j / 10)).fillRect(Math.round(vx / px) * px - size / 2, Math.round(vy / px) * px - size / 2, size, size); // on whole screen px: digital, not smooth
      });
    }
    m.pulses = m.pulses.filter((p) => p.life > 0);
  }

  /** Kristian: he gets grubby while he's in focus. A few patches of oil and dust land on him, on his chin and neck
   * and below, up to five; an oil smear sometimes runs down in a slow drip, and dust lands in a little puff. Out of
   * focus it all fades gently, and next time he starts clean. Kept on him by his picture's own pixels. */
  private grime(m: Member, dt: number) {
    const pic = (m.pic ??= this.picture(`title-${m.who.name}`)), k = m.light, g = this.parts, view = viewOf(m);
    const solid = (x: number, y: number) => {
      const xi = Math.round(x), yi = Math.round(y);
      return xi >= 0 && yi >= 0 && xi < pic.w && yi < pic.h && pic.d[(yi * pic.w + xi) * 4 + 3] > 200;
    };
    const skin = (x: number, y: number) => { // light and warm: his skin, not his dark brown hair
      if (!solid(x, y)) return false;
      const i = (Math.round(y) * pic.w + Math.round(x)) * 4, [r, , b] = [pic.d[i], pic.d[i + 1], pic.d[i + 2]];
      return r > 150 && r > b + 30;
    };
    const add = (face = Math.random() < 0.35) => {
      for (let tries = 0; tries < 20; tries++) {
        const x = Math.random() * pic.w, y = face ? 126 + Math.random() * 26 : 140 + Math.random() * (pic.h - 160); // a smudge on his chin or neck (never his eyes, nose or mouth), or on him below
        const on = face ? skin : solid;
        if (!on(x, y)) continue;
        const big = face || Math.random() < 0.4 ? 1.8 : 1; // a few big ones
        const oil = Math.random() < 0.55, blobs: number[][] = [], th = (Math.random() - 0.5) * 1.2, len = (3 + Math.random() * 4) * big;
        for (let n = (oil ? 9 + Math.floor(Math.random() * 6) : 14 + Math.floor(Math.random() * 10)) * big; n > 0; n--) {
          let bx: number, by: number;
          if (oil) { // a streak: wiped on along a line, thinning towards its ends
            const t = Math.random() * 2 - 1;
            bx = x + Math.cos(th) * t * len + (Math.random() - 0.5) * 1.5;
            by = y + Math.sin(th) * t * len + (Math.random() - 0.5) * 1.5;
            if (on(bx, by)) blobs.push([bx, by, (0.6 + Math.random() * 0.9) * (1 - 0.5 * Math.abs(t)) * (1 + (big - 1) * 0.6)]);
          } else {
            const a = Math.random() * 6.3, r = Math.random() * 7 * big;
            (bx = x + Math.cos(a) * r), (by = y + Math.sin(a) * r * 0.8);
            if (on(bx, by)) blobs.push([bx, by, 0.35 + Math.random() * 0.4]);
          }
        }
        if (blobs.length < 2) continue;
        m.dirt.push({ x, y, oil, blobs, age: 0, life: 9 + Math.random() * 6, drip: oil && Math.random() < 0.4 ? 0.01 : 0 });
        if (!oil) { // a puff of dust as it lands
          const [px, py] = view([x, y]);
          for (let n = 0; n < 6; n++) {
            const life = 0.4 + Math.random() * 0.4;
            this.dots.push({ x: px, y: py, vx: (Math.random() - 0.5) * 18, vy: -4 - Math.random() * 8, g: 10, life, max: life, color: 0xb8a088, fine: true });
          }
        }
        return;
      }
    };
    const focused = this.focus === this.members.indexOf(m);
    m.clean = focused ? -1 : Math.max(0, m.clean) + dt;
    const fade = m.clean < 0 ? 1 : clamp01(1 - m.clean / 1.2); // out of focus it all fades gently, over 1.2 s
    if (m.burst === 0) (m.dirt = []), add(true), add(false); // picked: start clean, one on his face straight away
    if (focused && k > 0.3 && m.dirt.length < 5 && Math.random() < dt * 0.35) add();
    for (const d of m.dirt) {
      d.age += dt;
      if (d.drip && d.drip < 9 && solid(d.x, d.y + d.drip + 1)) d.drip += dt * 2.5; // a slow run of oil down him
      const a = fade * Math.min(1, d.age / 1.5, (d.life - d.age) / 2); // seeps in, and wears off slowly
      if (d.oil) {
        for (const [bx, by, r] of d.blobs) {
          const [vx, vy] = view([bx, by]);
          g.fillStyle(0x3a2814, 0.32 * a).fillCircle(vx, vy, r * 1.2); // soft and warm, so overlaps build up a smear, not a black hole
        }
        const [bx, by, r] = d.blobs[0], [vx, vy] = view([bx - r * 0.3, by - r * 0.3]);
        g.fillStyle(0xd8c8a0, 0.22 * a).fillCircle(vx, vy, r * 0.4); // its sheen
        if (d.drip) {
          const [ax, ay] = view([d.x, d.y]), [bx2, by2] = view([d.x, d.y + d.drip]);
          g.lineStyle(0.8, 0x2a1a0c, 0.45 * a).lineBetween(ax, ay, bx2, by2);
          g.fillStyle(0x2a1a0c, 0.5 * a).fillCircle(bx2, by2, 0.6);
        }
      } else
        for (const [bx, by, r] of d.blobs) {
          const [vx, vy] = view([bx, by]);
          g.fillStyle(0x8a7a64, 0.5 * a).fillCircle(vx, vy, r);
        }
    }
    m.dirt = fade <= 0 ? [] : m.dirt.filter((d) => d.age < d.life);
  }

  /** Kristian: he gets repaired in place, not crackling with energy. A spot weld or two at a time sits on a point of
   * his lines for under a second, its blue-white arc creeping a few points to lay a short bead, with heavy sparks
   * that shower down under gravity; each bead cools from white-hot through orange to red and fades, so he's
   * dotted with glowing patches. */
  private weld(m: Member, dt: number) {
    const paths = (m.weldPaths ??= belowChin(m.paths!)), g = this.parts, k = m.light, view = viewOf(m);
    const spawn = () => {
      const path = pickPath(paths);
      m.torches.push({ path, s: Math.floor(Math.random() * path.length), dir: Math.random() < 0.5 ? -1 : 1, speed: 5 + Math.random() * 5, seam: [], life: 0.5 + Math.random() * 0.6 });
    };
    if (m.burst === 0) (m.torches = []), spawn(), spawn(); // picked again: start afresh
    if (k > 0.3 && m.torches.filter((t) => t.life > 0).length < 2 && Math.random() < dt * 2.5) spawn(); // a new weld every so often
    const heat = (age: number): [number, number] => // the seam's colour and strength as it cools
      age < 0.25 ? [0xfff4d8, 1] : age < 0.9 ? [0xffb040, 0.9] : age < 2 ? [0xd04010, 0.7] : [0x801808, Math.max(0, 0.5 * (1 - (age - 2) / 1.2))];
    for (const t of m.torches) {
      t.life -= dt;
      for (const q of t.seam) q.age += dt;
      t.seam = t.seam.filter((q) => q.age < 3.2);
      if (t.life <= 0) continue;
      for (let n = Math.floor(t.speed * dt + Math.random()); n > 0; n--) {
        const next = t.s + t.dir;
        if (next < 0 || next >= t.path.length) {
          const [ex, ey] = t.path[t.s], other = nearestOther(paths, t.path, ex, ey);
          if (!other) { t.life = 0; break; }
          (t.path = other.path), (t.s = other.i), (t.dir = other.dir);
        } else t.s = next;
        t.seam.push({ p: t.path[t.s], age: 0 });
      }
      const [hx, hy] = view(t.path[t.s]);
      for (let n = Math.random() < dt * 45 ? 2 : 0; n > 0; n--) { // spatter: kicked out a little, then it drops
        const life = 0.5 + Math.random() * 0.4;
        this.dots.push({ x: hx, y: hy, vx: (Math.random() - 0.5) * 50, vy: -10 - Math.random() * 35, g: 280, life, max: life, color: [0xffffff, 0xffd27a, 0xff9a3a][n % 3], fine: true });
      }
      const arc = 0.6 + 0.4 * Math.random(); // a welding arc: blue-white and never steady
      g.fillStyle(0x6fb8ff, 0.15 * arc * k).fillCircle(hx, hy, 3.2); // a faint blue haze, not a lamp
      g.fillStyle(0xffffff, arc * k).fillCircle(hx, hy, 1.1);
    }
    for (const t of m.torches)
      for (let j = 1; j < t.seam.length; j++) {
        const [c, s] = heat(t.seam[j].age), [ax, ay] = view(t.seam[j - 1].p), [bx, by] = view(t.seam[j].p);
        if (Math.hypot(bx - ax, by - ay) > 3) continue; // a leap to another line: no seam across the gap
        g.lineStyle(4, c, 0.3 * s * k).lineBetween(ax, ay, bx, by); // its glow
        g.lineStyle(1.7, c, s * k).lineBetween(ax, ay, bx, by);
      }
    m.torches = m.torches.filter((t) => t.life > 0 || t.seam.length);
  }

  /** Jonas: snow falling round him, near flakes bigger, brighter and faster than far ones, each swaying as it falls.
   * No edges to where it falls: flakes appear out of nothing at scattered heights, thinning out to the sides, and melt
   * away at scattered heights down to his bottom edge. */
  private snowfall(m: Member, dt: number) {
    const k = m.light, [hx, hy, hw, hh] = m.who.hit, x0 = this.wx(hx), y0 = this.wy(hy), w = this.ws(hw), h = this.ws(hh);
    if (m.burst === 0) for (let n = 0; n < 30; n++) this.flake(m, x0, y0 + Math.random() * h * 0.7, w, h);
    for (let n = Math.floor(dt * 30 * k + Math.random()); n > 0; n--) this.flake(m, x0, y0 - 25 + Math.random() * h * 0.45, w, h);
    for (const f of m.snow) {
      f.age += dt;
      f.y += (5 + 13 * f.near) * dt;
      f.x += Math.sin(f.age * (1.2 + f.near) + f.phase) * f.sway * dt;
      const a = k * f.edge * (0.35 + 0.6 * f.near) * Math.min(1, f.age / 0.9) * clamp01((f.end - f.y) / 18); // fades in out of nothing, melts out
      const size = Math.max(1, Math.round(f.near * 2.4 + 0.3)) / this.k; // 1 to 3 screen px
      this.spark(f.near > 0.85 ? 0xffffff : 0xdff2ff, a, f.x, f.y, size);
    }
    m.snow = m.snow.filter((f) => f.y < f.end && (k > 0.01 || f.age < 0.4));
  }

  /** Jonas: frost creeps round the whole edge of his bandy stick, from where he grips it both ways to the blade's tip:
   * an uneven rime coat that thickens, and feathery needles pointing out from the edge, growing on after the front
   * passes, glinting at their tips. Out of focus it thaws in 0.6 s, dripping, and next time creeps round afresh. The stick is found once, by its orange shaft, its tape
   * and the blade past his shirt. */
  private iceStick(m: Member, dt: number) {
    const k = m.light, g = this.parts, view = viewOf(m);
    if (!m.stick) {
      const { d, w, h } = this.picture(`title-${m.who.name}`);
      const orange = (r: number, gr: number, b: number) => r > 140 && r - gr > 45 && b < 130;
      const tape = (r: number, gr: number, b: number) => r > 170 && gr > 145 && b > 135;
      const loop = regionOutline(d, w, h,
        (r, gr, b, x, y) => x > 150 && y > 340 && orange(r, gr, b), // the shaft, below the 7 on his shirt
        (r, gr, b, x, y) => x > 150 && (orange(r, gr, b) || tape(r, gr, b) || (x > 252 && y < 350))); // and all of the blade, shading too
      const start = loop.reduce((best, q, j) => (q[1] > loop[best][1] ? j : best), 0); // the bottom: his grip
      const needles: Needle[] = [];
      for (let j = 0; j < loop.length; j++)
        if (Math.random() < 0.45) {
          const long = Math.random() < 0.12, len = long ? 3 + Math.random() * 2.5 : 0.8 + Math.random() * 1.6, branches: number[][] = [];
          for (let n = len > 1.8 ? 1 + Math.floor(Math.random() * 3) : 0; n > 0; n--) branches.push([0.3 + Math.random() * 0.5, Math.random() < 0.5 ? -1 : 1, len * (0.25 + Math.random() * 0.25)]);
          needles.push({ j, turn: (Math.random() - 0.5) * 1.2, len, branches });
        }
      m.stick = { loop, start, rime: loop.map(() => Math.random()), needles };
    }
    const { loop, start, rime, needles } = m.stick, L = loop.length;
    if (!L) return;
    if (this.focus === this.members.indexOf(m)) {
      if (m.melt >= 0) (m.melt = -1), (m.ice = 0); // picked again mid-thaw: it creeps round afresh
      m.ice += dt;
    } else { // out of focus: it thaws quickly, then is gone
      if (m.ice <= 0) return;
      m.melt = Math.max(0, m.melt) + dt;
      if (m.melt > 0.6) return void ((m.ice = 0), (m.melt = -1));
    }
    const thaw = m.melt < 0 ? 1 : 1 - m.melt / 0.6; // 1 frozen, down to 0 thawed
    const front = Math.min(L / 2 + 1, (m.ice / 2.2) * (L / 2)); // how far round it has crept, each way
    const since = (j: number) => { // how long ago the front passed point j, in s (below 0: not yet)
      const d = Math.min(Math.abs(j - start), L - Math.abs(j - start));
      return ((front - d) / (L / 2)) * 2.2;
    };
    const a = Math.max(k, 0.6) * Math.min(1, m.ice * 3) * thaw; // the thaw, not his fading light, sets how fast it goes
    const out = (j: number) => { // the outward normal at j, on screen (clockwise loop, y down)
      const [ax, ay] = view(loop[(j - 1 + L) % L]), [bx, by] = view(loop[(j + 1) % L]), l = Math.hypot(bx - ax, by - ay) || 1;
      return [(by - ay) / l, -(bx - ax) / l];
    };
    for (let d = 0; d < L / 2 - 1; d++) { // a cold blue tint over the stick, a slice across it at a time behind the fronts
      const t = since(start + d + 1);
      if (t < 0) break;
      const p0 = view(loop[(start + d) % L]), p1 = view(loop[(start + d + 1) % L]), q0 = view(loop[(start - d + L) % L]), q1 = view(loop[(start - d - 1 + L) % L]);
      g.fillStyle(0x4aa6ff, 0.42 * Math.min(1, t / 1.5) * a);
      g.fillTriangle(p0[0], p0[1], p1[0], p1[1], q1[0], q1[1]).fillTriangle(p0[0], p0[1], q1[0], q1[1], q0[0], q0[1]);
    }
    for (let j = 0; j < L; j++) { // the rime coat, uneven and thickening
      const t = since(j), t2 = since((j + 1) % L);
      if (t < 0 || t2 < 0) continue;
      const thick = Math.min(1, t / 1.5) * (0.6 + 0.6 * rime[j]) * thaw;
      const [ax, ay] = view(loop[j]), [bx, by] = view(loop[(j + 1) % L]);
      g.lineStyle(1 + 1.4 * thick, 0xa8d8f0, 0.3 * a).lineBetween(ax, ay, bx, by);
      g.lineStyle(0.5 + 0.6 * thick, 0xf2faff, (0.55 + 0.35 * rime[j]) * a).lineBetween(ax, ay, bx, by);
    }
    for (const nd of needles) { // feathery needles, growing on after the front has passed
      const t = since(nd.j);
      if (t <= 0) continue;
      const l = nd.len * Math.min(1, t / 2.5) * thaw, [nx, ny] = out(nd.j), c = Math.cos(nd.turn), sn = Math.sin(nd.turn);
      const ux = nx * c - ny * sn, uy = nx * sn + ny * c, [sx, sy] = view(loop[nd.j]), tx = sx + ux * l, ty = sy + uy * l;
      g.lineStyle(0.45, 0xeaf7ff, 0.75 * a).lineBetween(sx, sy, tx, ty);
      for (const [at, side, bl] of nd.branches) {
        const px = sx + ux * l * at, py = sy + uy * l * at, b = bl * Math.min(1, t / 2.5);
        const bx = ux * 0.8 - side * uy * 0.6, by = uy * 0.8 + side * ux * 0.6; // swept out at about 35°
        g.lineStyle(0.35, 0xd6efff, 0.6 * a).lineBetween(px, py, px + bx * b, py + by * b);
      }
      if (m.melt >= 0 && Math.random() < dt * 1.5) this.dots.push({ x: sx, y: sy, vx: 0, vy: 5, g: 220, life: 0.5, max: 0.5, color: 0xa8dcff, fine: true }); // meltwater dripping off
      else if (t > 0.5 && Math.random() < dt * 0.15 * nd.len) this.dots.push({ x: tx, y: ty, vx: 0, vy: 0, life: 0.3, max: 0.3, color: 0xffffff, fine: true }); // a glint
    }
    if (front < L / 2 && m.melt < 0) for (const j of [start + front, start - front]) { // the creeping fronts, frosting the air
      const [fx, fy] = view(loop[((Math.round(j) % L) + L) % L]);
      g.fillStyle(0xffffff, 0.8 * a).fillCircle(fx, fy, 0.7);
      if (Math.random() < dt * 14) this.dots.push({ x: fx, y: fy, vx: (Math.random() - 0.5) * 8, vy: -2 - Math.random() * 6, life: 0.5, max: 0.5, color: 0xdff6ff, fine: true });
    }
  }

  private flake(m: Member, x0: number, y: number, w: number, h: number) {
    const near = Math.random() ** 1.6; // most far and small, a few close
    const side = (Math.random() + Math.random() + Math.random()) / 3 - 0.5; // bunched round his middle, thinning out to the sides
    const y0 = this.wy(m.who.hit[1]);
    m.snow.push({ x: x0 + w / 2 + side * w * 1.5, y, near, phase: Math.random() * 6.3, sway: 3 + Math.random() * 7, end: y0 + h * (0.7 + 0.3 * Math.sqrt(Math.random())), age: 0, edge: 1 - (2 * side) ** 2 * 0.8 });
  }

  /** A particle, 1 px: in the world, so the water reflects it; below the horizon the reflection covers what's drawn
   * there, so it's drawn again over the water. */
  private spark(color: number, a: number, x: number, y: number, size = 1) {
    x = Math.round(x / size) * size, y = Math.round(y / size) * size; // on whole pixels of its own size
    this.parts.fillStyle(color, a).fillRect(x, y, size, size);
    if (this.reflect && y >= this.wy(IMG.horizon)) this.top.fillStyle(color, a).fillRect(x, y, size, size);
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
