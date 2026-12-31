import { surfaceZ } from '../world/iso';
import { DOG_FEET as BODY, IsoPursuit, type IsoNavigation } from '../ai/isoNavigation';
import type { IsoView } from '../world/isoView';
import type { PainterlyView } from '../world/painterlyView';
import { worldToScreenDir } from '../world/iso';
import * as Phaser from 'phaser';
import { sfx } from '../audio/sound';
import { type Dir, snapDir } from '../art/facing';
import { type Brain, biteHits, hurt, newBrain, STAGGER_GUARD, STARE, staggers, think, HUNTING } from '../ai/dogBrain';
import { type Cell, cellFeet, clearLine, findPath, lineOfSight } from '../ai/path';
import { type Patrol, STROLL } from '../ai/patrol';
import { angleTo, Gaze, inView, type Senses, TOUCH } from '../ai/senses';
import type { SolidAt } from '../collision/cornerAssist';
import { Health } from '../collision/hits';
import { stepVelocity, type Vec } from '../movement';
import { DEPTH } from '../world/constants';
import { toTile } from '../world/grid';
import { WADE } from '../world/painterly/tracks';
import { animDir, type Breed } from './breeds';
import type { DogKind } from './dogs';

type Body = Phaser.Physics.Arcade.Body;
type DogSprite = Phaser.Physics.Arcade.Sprite & { body: Body };

/** The shared movement tuning a dog's breed multiplies (the T panel's walk values). */
export type DogTuning = { walkSpeed: number; accel: number; decel: number; packPush: number };

const FRAME = 32;
const REPATH = 0.3; // s between path searches while the way is blocked
const EYES = 8; // px above the feet a dog looks from, and where it looks at you
const ARRIVED = 10; // px from the last seen spot that counts as there
const IFRAMES = 0.1; // s a dog ignores hits after one lands: short, so fast combos connect (combat blueprint §6)
const KNOCK = 0.15; // s a hit pushes the dog around
const FLASH = 0.06; // s of white after a hit
const DIZZY = 0.6; // s of spinning with stars when knocked out, before the poof
const POOF = 0.25; // s of the poof
const COMING = 20; // s a dog that came for you knows where you are, unless it sees you first
const SNIFF = 0.2; // s between two sniffs at the snow
const TRAILS = 0.7; // share of its speed it keeps along footprints
const STRIDE = 15; // px between two of its steps that are heard
const SLOW_PUSH = 2; // hits in slow-mo push this much harder (still played out in slow motion): the reward for hitting then

/**
 * One thinking dog (dog AI blueprint §11): the brain decides, this turns it into movement, animation and the hit.
 * It walks straight at you when it can and finds a way round obstacles when it can't (§4, §6).
 * Isometric dogs have a separate display sprite. Their Arcade sprite stays in world space.
 */
export class DogAI {
  readonly sprite: DogSprite;
  private readonly display: Phaser.GameObjects.Sprite;
  private readonly pursuit?: IsoPursuit;
  private brain: Brain = newBrain();
  private dir: Dir = 'down';
  private aim: Vec = { x: 0, y: 1 };
  private landed = false;
  wait = 0;

  canStartBite(target: Vec) {
    if (!this.iso) return true;
    const p = this.feet;
    if (Math.hypot(target.x - p.x, target.y - p.y) > this.breed.brain.reach) return false;
    const screen = this.iso.view.projectFeet(p);
    return this.scene.cameras.main.worldView.contains(screen.x, screen.y) && this.iso.nav.melee(p, target);
  }
  private marks: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  /** Tiles a dog can't walk through (walls, water, trunks, standing dogs). Without it the dog steers straight. */
  nav?: SolidAt;
  /** Tiles a dog can't see through (walls). Without it the dog sees through everything. */
  sight?: SolidAt;
  /** Where it last saw you, or was told you were: it searches here when it loses you. */
  private lastSeen?: Vec;
  /** It can see the target itself this step (not just told): only these dogs warn packmates. */
  seesTarget = false;
  private path: Cell[] = [];
  private repath = 0;
  readonly health: Health;
  private knock: Vec = { x: 0, y: 0 };
  private knockT = 0;
  private flashT = 0;
  private staggerGuard = 0; // s until it can be staggered again (world time)
  /** World speed for this dog: 1 normal, below 1 in slow-mo. Its movement, timers and animation all run this much slower. */
  timeScale = 1;
  private chillT = 0; // s left slowed by Jonas' ice ball
  private frozenT = 0; // s left frozen solid by his deep freeze
  /** Where it walks when it isn't after anyone. Without it, it stands where it is. */
  patrol?: Patrol;
  private strolling = false;
  private senses?: Senses;
  private gaze = new Gaze(0);
  private toward = 0; // what it looks at, as an angle
  private asleep = false;
  private smelt?: Vec; // where the footprints it is on lead
  private sniffT = 0;
  private comingT = 0; // s left of knowing where you are
  private dustT = 0; // s left of the dust it came in with
  /** Seconds since being knocked out, or -1 while still in the fight. */
  private ko = -1;

  constructor(private scene: Phaser.Scene, readonly kind: DogKind, private breed: Breed, x: number, y: number, private iso?: { view: IsoView | PainterlyView; nav: IsoNavigation }) {
    this.sprite = scene.physics.add.sprite(x, y, `dog-${kind}`, 2).setOrigin(0.5, 1) as DogSprite;
    this.sprite.body.setSize(BODY.w, BODY.h, false).setOffset((FRAME - BODY.w) / 2, FRAME - BODY.h);
    // Not pushable: the squad can't shove it, and two dogs that bump split the overlap instead of passing through.
    this.sprite.setPushable(false).setCollideWorldBounds(true).setVertexRoundMode('full');
    this.display = this.sprite;
    if (iso) {
      this.sprite.setVisible(false);
      this.display = scene.add.sprite(0, 0, `dog-${kind}`, 2).setOrigin(0.5, 1).setVertexRoundMode('full');

      this.pursuit = new IsoPursuit(iso.nav);
    }
    this.marks = scene.add.graphics().setDepth(DEPTH.effects);
    this.label = scene.add.text(x, y, '', { fontFamily: 'monospace', fontSize: '8px', color: '#fff', backgroundColor: '#000a', resolution: 4 })
      .setOrigin(0.5, 1).setDepth(DEPTH.ui).setVisible(false);
    this.health = new Health(breed.maxHp);
  }

  /** On its own legs: not lunging, not knocked back. */
  get walking() { return this.knockT <= 0 && this.brain.state !== 'attack'; }
  get feet(): Vec {
    const b = this.sprite.body;
    return this.iso ? { x: b.center.x, y: b.bottom } : this.sprite;
  }

  get state() {
    return this.brain.state;
  }

  /** Out of the fight: no hits, no attacks, no collisions. */
  get out() {
    return this.ko >= 0;
  }

  /**
   * A squad attack reached this dog (combat blueprint §6). Returns whether it landed.
   * `push` is the attacker's knockback in px/s; the breed's weight scales it and its poise decides the stagger.
   */
  takeHit(damage: number, push: Vec) {
    if (this.out || !this.health.take(damage, IFRAMES)) return false;
    const w = this.breed.weight * (this.timeScale < 1 ? SLOW_PUSH : 1);
    this.knock = { x: push.x * w, y: push.y * w };
    this.knockT = KNOCK;
    this.flashT = FLASH;
    const staggered = staggers(Math.hypot(push.x, push.y), this.breed.poise, this.staggerGuard);
    if (staggered) this.staggerGuard = this.breed.brain.stagger + STAGGER_GUARD;
    hurt(this.brain, staggered);
    if (this.health.down) {
      // shortcut: knocked-out dogs spin and poof in code; run off screen once there's a KO animation.
      this.ko = 0;
      sfx(this.scene, 'poof', this.display);
      this.sprite.disableBody(false, false);
    }
    return true;
  }

  /** Jonas' ice ball: slowed to `slow` of its speed for `s` seconds (a new chill never shortens one running). */
  chill(s: number, slow: number) {
    this.chillT = Math.max(this.chillT, s);
    this.chillSlow = slow;
  }
  private chillSlow = 1;

  /** Jonas' deep freeze: can't move, think or bite for `s` seconds. */
  freeze(s: number) {
    this.frozenT = Math.max(this.frozenT, s);
  }

  /** How it notices you, when it isn't all round it. */
  notice(s: Senses) {
    (this.senses = s), (this.asleep = s.sleeps), (this.gaze = new Gaze(s.look)), (this.toward = s.look);
    this.face(s.look);
  }
  /** It calls the others when it sees you. */
  get calls() { return this.seesTarget && !this.senses?.alone; }
  /** Turns the picture of it that way. */
  private face(angle: number) { this.dir = snapDir(this.dir, worldToScreenDir({ x: Math.cos(angle), y: Math.sin(angle) })); }

  /** It just came in, and it came for you: it knows where you are until it sees you itself. */
  arrive() {
    this.comingT = COMING;
    this.dustT = POOF;
  }

  get frozen() {
    return this.frozenT > 0 && !this.out;
  }

  /**
   * Fixed physics step: think, then move. `onHit` fires once per attack that reaches the target, with the push and damage.
   * What the pack gives it: `crowd` is the push away from packmates (separation), mixed into its steering. `slot` is its
   * own spot in the ring round the target, chased instead of the target itself so a pack surrounds you. `told` means a
   * packmate tracking the target warned it, so it hunts even out of sight. `loud`: the target runs or fights.
   * `wade`: how hard the snow is to walk in, 0 to 1. `nose`: where footprints of the squad lead from a spot.
   */
  step(dt: number, target: { x: number; y: number } | undefined, t: DogTuning, onHit: (push: Vec, damage: number) => void, { crowd = { x: 0, y: 0 }, slot, told = false, turn = true, loud = false, wade = 0, nose }: { crowd?: Vec; slot?: Vec; told?: boolean; turn?: boolean; loud?: boolean; wade?: number; nose?: (p: Vec) => Vec | undefined } = {}) {
    const s = this.sprite, b = this.breed;
    // Hit immunity and the hit flash stay in real time, so Christian's fast combos still connect in slow-mo.
    this.health.tick(dt);
    this.flashT = Math.max(0, this.flashT - dt);
    this.chillT = Math.max(0, this.chillT - dt);
    this.frozenT = Math.max(0, this.frozenT - dt * this.timeScale);
    if (this.frozen) return void s.body.setVelocity(0, 0); // its brain's clock stops too: a bite it was winding up waits
    const ts = this.timeScale * (this.chillT > 0 ? this.chillSlow : 1);
    dt *= ts;
    this.staggerGuard = Math.max(0, this.staggerGuard - dt);
    if (this.out) return void (this.ko += dt);
    const feet = this.feet;
    const to = target && { x: target.x - feet.x, y: target.y - feet.y };
    const dist = to ? Math.hypot(to.x, to.y) : null;
    const eye = (p: Vec) => ({ x: p.x, y: p.y - EYES });
    // While it hunts it knows what is round it. Before that it sees only what it looks at. The line of sight comes last: it takes the longest.
    const own = this.senses, after = HUNTING.has(this.brain.state), looks = !own || after || (!this.asleep && !!target && inView(this.gaze.at, own.half, angleTo(feet, target)));
    const visible = !!target && looks && (this.iso ? dist !== null && dist <= b.brain.lose && this.iso.nav.sees(feet, target) : !this.sight || lineOfSight(this.sight, eye(s), eye(target)));
    this.seesTarget = visible && dist !== null && dist <= b.brain.lose && (after || this.brain.state === 'search');
    const hears = !!own && dist !== null && (dist <= TOUCH || (loud && dist <= own.ears));
    this.dustT = Math.max(0, this.dustT - dt);
    this.comingT = this.seesTarget ? 0 : Math.max(0, this.comingT - dt);
    told ||= this.comingT > 0;
    if (target && (this.seesTarget || told || hears || (visible && dist !== null && dist <= b.brain.sight))) this.lastSeen = { x: target.x, y: target.y };
    if (!after && !this.asleep && nose && (this.sniffT -= dt) <= 0) (this.sniffT = SNIFF), (this.smelt = nose(feet));
    const trail = !!this.smelt && !after && !this.asleep && !this.seesTarget;
    if (trail) this.lastSeen = this.smelt;
    const arrived = !!this.lastSeen && Math.hypot(this.lastSeen.x - feet.x, this.lastSeen.y - feet.y) <= ARRIVED;
    // Recheck at impact: a target can leave the landing during windup.
    const canBite = !this.iso || (!!target && dist !== null && dist <= Math.max(b.brain.reach, b.lunge.reach + b.lunge.radius) && this.iso.nav.melee(feet, target));
    const entered = think(this.brain, b.brain, { dist, visible, told, arrived, canBite: canBite && turn, hears, trail }, dt);
    const state = this.brain.state;
    if (state !== 'idle') this.asleep = false;
    this.wait = state === 'chase' && canBite && dist !== null && dist <= b.brain.reach ? this.wait + dt : 0;

    if (to && dist && (entered === 'windup' || entered === 'alert')) this.aim = { x: to.x / dist, y: to.y / dist }; // aim locks at windup: you can sidestep it
    if (entered === 'attack') this.landed = false;
    if (entered === 'alert') sfx(this.scene, 'bark', this.display);

    let move = { x: 0, y: 0 };
    if (entered === 'idle') this.patrol?.resume(feet); // your trail went cold: back to its round
    const stroll = state === 'idle' && !this.asleep ? this.patrol?.step(feet, dt) : undefined;
    this.strolling = !!stroll;
    const heading = state === 'chase' && target ? slot ?? target : state === 'search' || (state === 'suspect' && this.brain.t > STARE) ? this.lastSeen : stroll;
    if (heading) {
      const goal = this.pursuit ? this.pursuit.steer(feet, heading, dt, state === 'chase' ? target : undefined) : this.steer(heading, dt);
      const gx = goal.x - feet.x, gy = goal.y - feet.y, gd = Math.hypot(gx, gy);
      if (gd > 0.5) move = { x: gx / gd, y: gy / gd };
    } else {
      this.path = [];
      this.pursuit?.reset();
    }
    // Leave room to dodge after a lunge, including when the target is pinned
    // against a bank. Never back up over a cliff or through a packmate.
    if (this.iso && to && dist && dist < 18 && (state === 'recover' || (state === 'chase' && !turn && canBite))) {
      move = { x: -to.x / dist * 0.65, y: -to.y / dist * 0.65 };
    }
    // Packmates push apart in every state, the lunge too: they all aim at you, so without it they'd land in one spot.
    const apart = { x: crowd.x * t.packPush, y: crowd.y * t.packPush };
    move = { x: move.x + apart.x, y: move.y + apart.y };
    const p = { maxSpeed: t.walkSpeed * b.speed * (stroll || state === 'suspect' ? (trail ? TRAILS : STROLL) : 1) * (1 - WADE * wade), accel: t.accel * b.accel, decel: t.decel * b.accel };
    const v = this.knockT > 0 ? (this.knockT = Math.max(0, this.knockT - dt), { x: this.knock.x * (this.knockT / KNOCK), y: this.knock.y * (this.knockT / KNOCK) })
      : state === 'attack' ? { x: this.aim.x * b.lunge.speed + apart.x * p.maxSpeed, y: this.aim.y * b.lunge.speed + apart.y * p.maxSpeed } : stepVelocity({ x: s.body.velocity.x / ts, y: s.body.velocity.y / ts }, move, dt, p);
    s.body.setVelocity(v.x * ts, v.y * ts); // the body moves in real time, so slow-mo scales its speed
    const face = heading ? move : state === 'idle' || state === 'lost' || state === 'suspect' ? { x: 0, y: 0 } : this.aim;
    if (own) {
      const still = !heading || !(move.x || move.y);
      if (HUNTING.has(state)) (this.toward = angleTo({ x: 0, y: 0 }, still ? this.aim : move)), (this.gaze.at = this.toward);
      else {
        if (state === 'suspect' && this.lastSeen && !arrived) this.toward = angleTo(feet, this.lastSeen);
        else if (!still) this.toward = angleTo({ x: 0, y: 0 }, move);
        else if (state === 'idle' && !this.patrol?.roams) this.toward = own.look;
        this.gaze.step(dt, this.toward, !this.asleep && still && (state === 'lost' || (state === 'idle' && (own.sweeps || !!this.patrol?.roams))));
      }
      this.face(this.gaze.at);
    } else this.dir = snapDir(this.dir, this.iso ? worldToScreenDir(face) : face);

    if (state === 'attack' && !this.landed && target && biteHits(feet, this.aim, target, b.lunge, canBite)) {
      this.landed = true;
      onHit({ x: this.aim.x * b.lunge.knockback, y: this.aim.y * b.lunge.knockback }, b.lunge.damage);
    }
  }

  /** Where to head now: straight at the target if the way is clear, else the furthest path cell in plain sight. */
  private steer(target: { x: number; y: number }, dt: number) {
    const s = this.sprite, nav = this.nav;
    // Clear way: no path needed, and the next time it's blocked it searches straight away.
    if (!nav || clearLine(nav, s, target, BODY)) return (this.path = []), (this.repath = 0), target;
    this.repath -= dt;
    // Only every REPATH seconds, also after a failed search: retrying a failed one every step made big packs crawl.
    if (this.repath <= 0) {
      const cell = (p: { x: number; y: number }) => ({ x: toTile(p.x), y: toTile(p.y - BODY.h / 2) });
      this.path = findPath(nav, cell(s), cell(target)) ?? [];
      this.repath = REPATH;
    }
    while (this.path.length > 1 && clearLine(nav, s, cellFeet(this.path[1], BODY.h), BODY)) this.path.shift();
    return this.path.length ? cellFeet(this.path[0], BODY.h) : target; // no way there: push straight at it
  }

  /** Per rendered frame: animation, y-sort, the telegraph and the debug label. */
  update(now: number, showDebug: boolean) {
    const s = this.display, state = this.brain.state;
    // In slow-mo (timeScale < 1) dogs are lifted over the darkening with Christian, still sorted by feet, so he can't hide one.
    if (this.iso) {
      const { x, y, depth } = this.iso.view.projectFeet(this.feet);
      this.iso.view.casters.set(s,surfaceZ(this.iso.view.grid,this.feet.x,this.feet.y));
      s.setPosition(x, y).setDepth(depth);
      this.marks.setDepth(depth + 1e-7);
      if (showDebug && !this.out && (state === 'chase' || state === 'search'))
        this.iso.view.drawRoute(this.feet, this.pursuit?.path ?? []);
    } else s.setDepth(this.timeScale < 1 ? DEPTH.effects - 2.5 + s.y * 1e-5 : DEPTH.actors + s.y);
    const squash = this.flashT > 0 && !this.out; // squashed by the hit for a moment (flashT stops counting once knocked out)
    s.setScale(squash ? 1.2 : 1, squash ? 0.85 : 1);
    if (this.out) return this.knockedOut(now);
    if (this.frozen) return this.iced();
    s.anims.resume(); // thawed
    const speed = this.sprite.body.velocity.length();
    this.tread(speed, now);
    const anim = speed > 5 && (state === 'chase' || state === 'search' || state === 'suspect' || this.strolling) ? 'walk' : 'idle';
    const { dir, flip } = animDir(this.dir);
    const key = `dog-${this.kind}/${anim}-${dir}`;
    if (!this.scene.anims.exists(key)) {
      const frames = (this.scene.cache.json.get(`dog-${this.kind}-anims`) as Record<string, number[]>)[`${anim}-${dir}`];
      if (frames) this.scene.anims.create({ key, frames: this.scene.anims.generateFrameNumbers(`dog-${this.kind}`, { frames }), frameRate: 8, repeat: -1 });
    }
    s.setFlipX(flip);
    if (this.scene.anims.exists(key)) s.play(key, true);
    const ts = this.timeScale * (this.chillT > 0 ? this.chillSlow : 1);
    s.anims.timeScale = (anim === 'walk' ? Phaser.Math.Clamp(speed / ts / 50, 0.5, 2) : 1) * ts;

    // Windup telegraph: flash white, faster as the hit gets close.
    const t = this.brain.t, w = this.breed.brain.windup;
    if (this.flashT > 0) s.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (state === 'windup' && Math.floor(now / (t > w * 0.6 ? 50 : 100)) % 2 === 0) s.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (this.chillT > 0) s.setTint(0xc0d8ff).setTintMode(Phaser.TintModes.MULTIPLY); // chilled: a light blue cast (a stronger one turns brown fur green)
    else s.clearTint();

    const g = this.marks.clear();
    // Speech bubbles: "!" while it tells the pack it has seen you, "?" when your trail has gone cold.
    if (state === 'alert' || state === 'lost' || state === 'suspect') this.bubble(g, Math.round(s.x), Math.round(s.y - (this.health.fraction < 1 ? 33 : 30)), state === 'alert' ? '!' : '?', this.brain.t, state === 'suspect' ? this.brain.sure : 0);
    if (this.asleep) this.snore(g, now);
    if (state === 'attack') this.swipe(g);
    if (this.dustT > 0) this.dust(g, 1 - this.dustT / POOF);
    // Chilled: frost under its feet and specks of frost drifting down its sides, flickering as the chill wears off.
    if (this.chillT > 0 && (this.chillT > 0.3 || Math.floor(now / 60) % 2 === 0)) {
      g.fillStyle(0xd8f4ff, 0.7).fillRect(Math.round(s.x - 3), Math.round(s.y), 6, 1);
      for (let i = 0; i < 2; i++) {
        const p = (now / 600 + i / 2) % 1;
        g.fillStyle(i ? 0x7fe3ff : 0xf0fdff, 1 - p).fillRect(Math.round(s.x + (i ? 6 : -7) + Math.sin(now / 200 + i) * 1.5), Math.round(s.y - 20 + p * 14), 1, 1);
      }
    }
    const hp = this.health.fraction;
    if (hp < 1) {
      // A small bar over the head once hurt, so you can see a fight going your way.
      const x = Math.round(s.x - 6), y = Math.round(s.y - 31);
      g.fillStyle(0x241520).fillRect(x - 1, y - 1, 14, 4);
      g.fillStyle(0xb4443a).fillRect(x, y, Math.max(1, Math.round(12 * hp)), 2);
    }

    this.label.setVisible(showDebug).setText(`${state} ${this.health.hp}`).setPosition(Math.round(s.x), Math.round(s.y - 35));
  }

  /** Its paws are heard while it is in the picture, so one behind you gives itself away. */
  private tread(speed: number, now: number) {
    const { worldView: v } = this.scene.cameras.main, { x, y } = this.display;
    this.stride += (speed * Math.min(100, now - this.trod)) / 1000;
    this.trod = now;
    if (this.stride < STRIDE) return;
    this.stride = 0;
    if (speed > 5 && v.contains(x, y)) sfx(this.scene, 'paws', this.display);
  }
  private stride = 0;
  private trod = 0;

  /** Frozen solid: still, blue, in a pale block of ice that cracks in its last half second. */
  private iced() {
    const s = this.display, g = this.marks.clear(), left = this.frozenT;
    s.anims.pause();
    s.setTint(this.flashT > 0 ? 0xffffff : 0x8fd8ff).setTintMode(this.flashT > 0 ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY);
    const x = Math.round(s.x - 9), y = Math.round(s.y - 22);
    g.fillStyle(0xc8f2ff, 0.28).fillRect(x, y, 18, 23);
    g.lineStyle(1, 0xe6faff, 0.85).strokeRect(x + 0.5, y + 0.5, 17, 22);
    g.fillStyle(0xffffff, 0.8).fillRect(x + 2, y + 2, 1, 6).fillRect(x + 3, y + 2, 3, 1); // glint
    if (left < 0.5) g.lineStyle(1, 0xffffff, 0.9).lineBetween(x + 4, y + 6, x + 9, y + 12).lineBetween(x + 9, y + 12, x + 7, y + 18).lineBetween(x + 9, y + 12, x + 14, y + 10);
    this.label.setVisible(false);
  }

  /** Knocked out: spin in place with stars over the head, then poof into a ring of dust and disappear. */
  private knockedOut(now: number) {
    const s = this.display, g = this.marks.clear(), t = this.ko;
    this.label.setVisible(false);
    s.anims.stop();
    if (t < DIZZY) {
      s.setFlipX(Math.floor(now / 90) % 2 === 0).setTint(0xffffff).setTintMode(t < FLASH ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY);
      for (let i = 0; i < 3; i++) {
        const a = now / 150 + (i * Math.PI * 2) / 3;
        g.fillStyle(i % 2 ? 0xe6faf6 : 0xf2a846).fillRect(Math.round(s.x + Math.cos(a) * 7), Math.round(s.y - 31 + Math.sin(a) * 2), 2, 2);
      }
      return;
    }
    s.setVisible(false);
    const p = (t - DIZZY) / POOF;
    if (p < 1) this.dust(g, p);
  }

  /** A ring of dust, `p` of the way out: a dog leaves the fight in one, and a group comes in with one. */
  private dust(g: Phaser.GameObjects.Graphics, p: number) {
    const s = this.display;
    const r = 4 + p * 10;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.fillStyle(0xe6faf6, 1 - p).fillRect(Math.round(s.x + Math.cos(a) * r), Math.round(s.y - 10 + Math.sin(a) * r * 0.6), 2, 2);
    }
  }

  /** Asleep: small Zs that rise from its head and fade. */
  private snore(g: Phaser.GameObjects.Graphics, now: number) {
    const s = this.display;
    for (let i = 0; i < 2; i++) {
      const p = (now / 2400 + i / 2) % 1, x = Math.round(s.x + 4 + p * 6), y = Math.round(s.y - 24 - p * 12);
      g.fillStyle(0xe6faf6, 1 - p).fillRect(x, y, 4, 1).fillRect(x + 2, y + 1, 1, 1).fillRect(x + 1, y + 2, 1, 1).fillRect(x, y + 3, 4, 1);
    }
  }

  /**
   * A small speech bubble with its tail on (x, y): a pale 7×9 box with a dark outline, holding a red "!" or a dark "?".
   * It pops up a pixel for its first moment, so it catches the eye. `full`: how much of it is gold, as the dog gets surer that it is you.
   */
  private bubble(g: Phaser.GameObjects.Graphics, x: number, y: number, glyph: '!' | '?', age: number, full = 0) {
    if (age < 0.08) y -= 1;
    const l = x - 4, top = y - 12;
    g.fillStyle(0x241520).fillRect(l, top, 9, 11).fillRect(x - 1, top + 11, 3, 1).fillRect(x, top + 12, 1, 1); // outline and tail
    g.fillStyle(0xe6faf6).fillRect(l + 1, top + 1, 7, 9).fillRect(x, top + 10, 1, 1);
    const gold = Math.round(9 * full);
    if (gold) g.fillStyle(0xf2a846).fillRect(l + 1, top + 10 - gold, 7, gold);
    if (glyph === '!') g.fillStyle(0xb4443a).fillRect(x, top + 2, 1, 4).fillRect(x, top + 7, 1, 1);
    else g.fillStyle(0x241520).fillRect(x - 1, top + 2, 2, 1).fillRect(x + 1, top + 3, 1, 1).fillRect(x, top + 4, 1, 1).fillRect(x, top + 7, 1, 1);
  }

  /** Placeholder for the club: a short pale arc where the hit circle is. */
  private swipe(g: Phaser.GameObjects.Graphics) {
    const s = this.display, l = this.breed.lunge;
    const dir = this.iso ? worldToScreenDir(this.aim) : this.aim;
    const cx = s.x + dir.x * l.reach, cy = s.y - 8 + dir.y * l.reach, a = Math.atan2(dir.y, dir.x);
    g.lineStyle(2, 0xe6faf6, 0.9).beginPath().arc(cx, cy, l.radius, a - 1.1, a + 1.1).strokePath();
  }

  destroy() {
    if (this.iso) {
      this.iso.view.casters.delete(this.display);
      this.display.destroy();
    }
    this.sprite.destroy();
    this.marks.destroy();
    this.label.destroy();
  }
}
