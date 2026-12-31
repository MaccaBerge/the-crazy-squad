import { boxOf, framed } from '../world/painterly/turn';
import { isoRun, syncGate } from '../world/isoRun';
import { advanceShot, chestZ, clearRay, elevate } from '../combat/isoShots';
import { DOG_FEET, IsoNavigation } from '../ai/isoNavigation';
import { cellFeet } from '../ai/path';
import { IsoView } from '../world/isoView';
import { PainterlyView } from '../world/painterlyView';
import type { RoomSpot } from '../world/rooms';
import { type Acting, Actions, type Feet, LEAN, REACH as THING_REACH, type Remembered, SLIDE } from '../world/painterly/actions';
import { blocks, flora } from '../world/painterly/pack';
import type { Gift } from '../library/extras';
import { atCabinDoor, cabinDoor, doorTile } from '../world/cabin';
import { chosenLevel } from '../world/chosenLevel';
import { isPainterly, useLook } from '../world/look';
import { denseView } from '../view';
import { isoTestLevel, type IsoLevel } from '../world/isoTestLevel';
import { Limits, steer, type Limit } from '../world/limits';
import { alignCrossing, fitsFeet, glideFeet, moveFeet, screenToWorldDir, stairPace, surfaceZ, tileAt, worldToScreenDir } from '../world/iso';
import { openWater, ThinIce } from '../world/ice';
import { type Tracks, WADE } from '../world/painterly/tracks';
import * as Phaser from 'phaser';
import { type Dir, sheetDir, snapDir } from '../art/facing';
import { characterTexture, FRAME, makePlaceholderTextures } from '../art/placeholders';
import { type AnimsFile, createAnims } from '../art/sprites';
import { defaultStamina } from '../party/stamina';
import { CameraRig } from '../camera/cameraRig';
import { nextZoom, wholePixels } from '../camera/wholePixels';
import { SQUAD } from '../characters';
import type { CharacterDef } from '../characters/types';
import { cornerNudge, rectFree, type SolidAt } from '../collision/cornerAssist';
import { toTile } from '../world/grid';
import { LocalController } from '../input/localController';
import { defaultMove, stepVelocity } from '../movement';
import { Party, SWAP_ACTIONS, type SwapAction } from '../party/party';
import { DEFAULT_WEATHER, isWeather, WEATHER } from '../nature/weather';
import { TurningWind } from '../world/turning';
import { DEFAULT_SKY, readWeather, windOf, type LevelWeather } from '../world/levelWeather';
import { readLight } from '../world/lighting';
import { Fog } from '../nature/fog';
import { Waterfalls } from '../nature/waterfall';
import { footForce } from '../nature/forces';
import { bladesFromMap, Grass, scatter } from '../nature/grass';
import { Hanging } from '../nature/hanging';
import { WeatherLook } from '../nature/weatherLook';
import { FallingLeaves } from '../nature/leaves';
import { Trees } from '../nature/trees';
import { gust, windAt } from '../nature/wind';
import { DEPTH, TILE, TILE_LAYERS } from '../world/constants';
import { loadMap } from '../world/loadMap';
import { props, spawnEntities } from '../world/spawner';
import { DOG_KINDS, Dogs, isDogKind } from '../dogs/dogs';
import { BREEDS, withSight } from '../dogs/breeds';
import { Arrivals, BARK, room, sensesOf } from '../world/enemies';
import { DogAI } from '../dogs/dogAI';
import { Patrol } from '../ai/patrol';
import type { Vec } from '../movement';
import { aimPull, BODY_PAD, inCone, pickTarget, toward } from '../combat/aim';
import { comboStep, inArc, type Swing, swingPhase } from '../combat/swing';
import { meleeTurn, ringSlots, separation } from '../ai/separation';
import { HUNTING } from '../ai/dogBrain';
import { crossesRect, lineOfSight } from '../ai/path';
import { lightning, type Lightning, px, SLOWMO } from '../abilities/slowmo';
import { Drone, DRONE } from '../abilities/drone';
import { bounceMove, fire, ICE, iceBall, onGuard, type Shot, SHOT, sendBack } from '../combat/shots';
import { BLADE, Cooldown, Guard } from '../combat/blade';
import { Minigun, MINIGUN, scrapShot } from '../abilities/minigun';
import { type Door, isDoorLook, isPuzzleVerb, open as openDoors, type Puzzle, PUZZLE_REACH, puzzleAt, solve, tryWork, VERB_COLOR, Work } from '../world/puzzles';
import { type LevelDef, levelById, LEVELS, nextLevel } from '../levels';
import { completeLevel, loadSave, newSave, settings, writeSave } from '../save/storage';
import { type Checkpoint, inside, readZones, reviveHp, type Zone } from '../world/zones';
import { HEAL, isPickupKind, type PickupKind, pickupTexture, REACH, treatIds } from '../world/pickups';
import { Ambience } from '../audio/ambience';
import { Mood } from '../audio/mood';
import { mixSound, playMusic, restSound, sfx, type Sfx, whisper } from '../audio/sound';
import { footDown, stepOn } from '../audio/steps';
import { Whisper } from '../audio/theme';
import { DEFAULT_SOUND, readSound, type LevelSound } from '../world/levelSound';
import { note, text } from '../ui/font';
import { lastDevice } from '../input/gamepad';
import { CUTSCENES, riverStops } from '../story/cutscenes';
import { letterbox } from '../story/letterbox';
import { type CutsceneStep, Runner } from '../story/runner';
import { showTitle, SpeechBox } from '../story/words';
import { edgeOf, middleOf, type SecretSpot, POWER, Secrets } from '../world/secrets';
import { startStory, type Start, type StoryRun } from '../world/story';
import { SpeedFx } from '../abilities/speedFx';
import { registerFilters } from '../fx/filters';
import { Shimmer } from '../fx/shimmer';
import { Shockwave, shockwaveAt } from '../fx/shockwave';

// Dev: ?grass=20000 covers the map in that many blades, with an fps readout (nature blueprint §8, step 2).
const FAR_OFF = 60 * TILE; // much further than a screen shows or a dog sees
const BIRDS_SEE = 24; // tiles: birds in view notice a dog this near to the squad
const STRESS_BLADES = Number(new URLSearchParams(location.search).get('grass')) || 0;
const NUDGE_SPEED = 0.6; // corner assist sideways speed, as a share of top speed
const SKIP_CALM = 400; // ms without a press before a press counts towards skipping a cutscene
const READING = -1000; // cutscene ids below this are something that is read
const DOOR = 180; // ms the screen takes to go dark, and to come back, on the way through a door
const HURT = 0.18; // seconds a hit pushes you around before your input counts again
const SABER = { glow: 0x2a63ff, edge: 0x6fa8ff, core: 0xf2f7ff }; // Marcus' blade: his blue
const ZAP = 140; // ms a drone zap stays on screen
const SPARK = 140; // ms a hit spark lasts
const DEFLECT_ANIM = 0.25; // s the deflect animation plays
const COLD = 15; // what falling through the ice takes from their health
const BURST = 350; // ms a freeze burst's ring takes to grow and fade
const TRUNK_PAD = 3; // px shots treat a tree trunk as wider than its body, to bounce off the trunk you see
const GUARD_UP = 0.12; // s the guard animation takes to raise the blade, then it holds the last frame
const FADE_OUT = 120; // ms the slow-mo look takes to fade when it ends
const SLOW_IN = 0.12; // s for the world to ease down into slow-mo (it snaps back at the end)
const ATTACK_SLOW = 0.4; // share of walking speed while swinging: you can creep, not run (combat blueprint §3)

/** Live-tunable values (T panel). Character stats multiply the movement values. */
// Walking is the default; holding sprint raises speed to sprintSpeed while stamina lasts.
// animSpeed: multiplier on walk/run playback, to match feet to ground.
export const tuning = {
  walkSpeed: 62, sprintSpeed: 115, accel: defaultMove.accel, decel: defaultMove.decel, ...defaultStamina,
  cameraLerp: 0.15, lookahead: 24, swapCooldown: 4, animSpeed: 1,
  iframes: 0.8, swapSafe: 0.3, // s: can't be hit again after a hit / right after swapping in
  hitstop: 50, heavyHitstop: 80, // ms the world freezes when a hit lands (combat blueprint §5)
  packSpace: 22, packPush: 1.5, // px dogs keep between them, and how hard they steer apart
  warnRange: BARK * TILE, // px a dog that's after you warns packmates across, even ones that can't see you
  packRing: 18, // px from you to each hunting dog's spot in the ring (inside their reach, so they can still bite)
  slowmo: 0.3, // world speed during Christian's slow-mo (everything but him)
  slowmoAttack: 1.6, // and his attacks play this much faster then: a flurry, same damage per hit
  lunge: 0, // share of each swing's own step forward (Christian's 3/3/6 px); 0 = punches and kicks stay put
  slowmoSpeed: 1.6, // and his own speed and acceleration then, so he looks even faster next to the slowed world
  speedLightning: 0, // 1: lightning off his body and along his trail during slow-mo; 0: afterimages only (testing)
  fxShockwave: 1, waveRadius: 160, waveStrength: 4, waveMs: 450, // shader ring when slow-mo starts and ends (shader blueprint §6)
  fxShimmer: 1, shimmerStrength: 1, // heat haze behind Christian while he runs in slow-mo
  boltGrow: 240, boltLinger: 160, boltEvery: 70, // edge lightning: ms to grow (big ones 1.5×), ms it lingers after (to 2×), ms between new ones (to ~2×)
  aimHelp: 1, aimCone: 35, aimRange: 10, aimPull: 10, // attacks snap to a dog within aimCone° of facing and aimRange px past reach, stepping in up to aimPull px in the windup
  ghostAlpha: 0.35, // how see-through the afterimages are (was 0.5); copies closer than 5 px apart get fainter still
  ghostGap: 2, // px between afterimages: 2 blends them into one smooth streak, 10 or 14 shows separate figures
  ...WEATHER[DEFAULT_WEATHER], // replaced by the map's weather on load
};

type CharSprite = Phaser.Physics.Arcade.Sprite & { body: Phaser.Physics.Arcade.Body };

function onStage(s: CharSprite, x: number, y: number) {
  s.enableBody(true, x, y, true, true);
  s.body.debugShowBody = s.body.debugShowVelocity = true;
}

function offStage(s: CharSprite) {
  s.disableBody(true, true);
  s.body.debugShowBody = s.body.debugShowVelocity = false; // Phaser still draws disabled bodies otherwise
}

/** Water Jonas can freeze: a glint of frost until he has, then a sheet of ice on the tile. */
function drawCrossing(g: Phaser.GameObjects.Graphics, p: Vec, frozen: boolean, now: number) {
  if (!frozen) {
    for (let i = 0; i < 5; i++) {
      const on = Math.sin(now / 500 + i * 2.1);
      if (on > 0) g.fillStyle(0xe6f8ff, on * 0.9).fillRect(Math.round(p.x + [-8, -2, 5, 1, -4][i]), Math.round(p.y + [0, -4, -1, 3, 2][i]), i % 2 ? 1 : 2, 1);
    }
    return;
  }
  const at = ([x, y]: number[]) => new Phaser.Math.Vector2(p.x + x, p.y + y);
  g.fillStyle(0xc4e8f7).fillPoints([[0, -8], [16, 0], [0, 8], [-16, 0]].map(at), true);
  g.fillStyle(0xe6f8ff).fillPoints([[0, -7], [10, -2], [-4, 5], [-14, 0]].map(at), true);
  for (const [x1, y1, x2, y2] of [[-7, -1, -1, 1], [-1, 1, 2, 5], [-1, 1, 7, 0]]) g.lineStyle(1, 0x8fc6e0).lineBetween(p.x + x1, p.y + y1, p.x + x2, p.y + y2);
}

/** Just short of a solid thing, coming from `from`. */
function beside(to: Vec, from: Vec): Vec {
  const d = Math.hypot(from.x - to.x, from.y - to.y) || 1, k = Math.min(1, 7 / d);
  return { x: to.x + (from.x - to.x) * k, y: to.y + (from.y - to.y) * k };
}

export class LevelScene extends Phaser.Scene {
  private iso?: IsoView | PainterlyView;
  private ambience?: Ambience;
  private mood = new Mood();
  private theme = new Whisper();
  private spent = false; // out of breath, and heard so
  private foot = { key: '', at: 0 }; // the walk or run that plays, and its last frame
  private music?: LevelSound['music']; // what the level's file asks for
  private sky: LevelWeather = DEFAULT_SKY;
  private gale?: TurningWind; // the wind, once the level editor has changed it
  private isoName = '';
  private entrances: { door: Vec; room: number }[] = []; // cabin doors, and the room behind each: -1 is the painted one (CabinScene)
  private rooms: readonly RoomSpot[] = []; // the insides of buildings
  private going?: Phaser.Time.TimerEvent; // the squad is on its way through a door
  private biteGap = 0;
  private isoNav?: IsoNavigation;
  private readonly travelled = new Phaser.Math.Vector2();
  private party!: Party;
  private controller = new LocalController();
  private sprites: CharSprite[] = [];
  private rig!: CameraRig;
  private solid!: SolidAt;
  private facing = { x: 0, y: 1 };
  private dir: Dir = 'down';
  private sprinting = false;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private sweat: { x: number; y: number; vx: number; vy: number; age: number }[] = [];
  private nextSweat = 0;
  private facingDot!: Phaser.GameObjects.Image;
  private attackView!: Phaser.GameObjects.Sprite; // the active member's bigger attack sheet, shown over his spot while it plays
  private bakedSwing = false; // the swing's blade is in the animation, so the code doesn't draw one
  private windView!: Phaser.GameObjects.Graphics;
  private grass?: Grass;
  private trees!: Trees;
  private leaves!: FallingLeaves;
  private hanging!: Hanging;
  private look!: WeatherLook;
  private fog!: Fog;
  private waterfalls!: Waterfalls;
  private dogs!: Dogs;
  private brains: DogAI[] = [];
  private pack: Phaser.GameObjects.GameObject[] = []; // thinking dogs' sprites; colliders read this array live, so spawned dogs just join it
  private nav?: SolidAt;
  private sight?: SolidAt;
  private wallSight?: SolidAt; // walls only: the player's sight tests trunks by their real shape, not whole tiles
  private spawned = 0;
  private hurt = 0;
  private swing?: { def: Swing; step: number; t: number; hit: Set<DogAI | SecretSpot | Acting>; pull: number; pulled: number; fired?: boolean }; // fired: its ice ball has left; pull: px aim help steps you in during the windup
  private aimed?: DogAI; // the dog the combo is on, so its next steps stay on it
  private combo = { step: -1, since: 0 }; // the last combo step swung, and s since it ended
  private sparks: { x: number; y: number; at: number; big: boolean }[] = []; // hit sparks, drawn for SPARK ms
  private drones: Drone[] = []; // Marcus' drone buddies, while they're out
  private droneFx!: Phaser.GameObjects.Graphics;
  private zaps: { bolt: Lightning; at: number }[] = []; // the drone's zaps, drawn for ZAP ms
  private swingFx!: Phaser.GameObjects.Graphics;
  private guardT?: number; // s since the guard went up, while it's held (this.guard.up)
  private guard = new Guard();
  private spinCd = new Cooldown(); // after a spin, before the next can charge
  private dashCd = new Cooldown(); // after a thrust, before the next
  private minigun?: Minigun; // Kristian's gun, while it runs
  private gunFx!: Phaser.GameObjects.Graphics;
  private puzzles: Puzzle[] = [];
  private doors: Door[] = [];
  private doorBodies = new Map<number, Phaser.Physics.Arcade.StaticBody>();
  private puzzleFx = new Map<number, Phaser.GameObjects.Graphics>(); // puzzle or door id → its drawing
  private work?: Work; // a puzzle action under way
  private prompt!: Phaser.GameObjects.BitmapText; // the interact key over a puzzle the active member can work
  private mapSize = { w: 0, h: 0 }; // in tiles, to rebuild the nav grid when a door opens
  private deflectT = 0; // s left of the deflect animation
  private charge = 0; // s the attack button has been held (spin slash)
  private shots: Shot[] = [];
  private bursts: { x: number; y: number; at: number; r: number }[] = []; // deep freeze bursts, drawn for BURST ms
  private chips: { x: number; y: number; vx: number; vy: number; at: number; life: number; c: number }[] = []; // ice chips and shards
  private droneLayers: Phaser.GameObjects.Graphics[] = [];
  private flightLayers: Phaser.GameObjects.Graphics[] = [];
  private shotFx!: Phaser.GameObjects.Graphics;
  private shooting = false; // dev: dogs that see you shoot (G)
  private reload = new Map<DogAI, number>(); // s until each dog's next shot
  private frozenUntil = 0;
  private frozenAt = 0; // when the current freeze began
  private knock: Vec = { x: 0, y: 0 };
  private readout?: HTMLDivElement;
  private slowmo = false; // Christian's slow-mo is running
  private slow = 1; // world speed now: eases down to tuning.slowmo while slow-mo runs
  private slowLook = { k: 0, endedAt: -Infinity }; // the look's strength when it ended, so it fades out instead of popping
  private worldT = 0; // s of world time, the clock nature runs on: slowed in slow-mo
  private shade!: Phaser.GameObjects.Rectangle; // darkens the world, but not the lightning drawn above it
  private vignette!: Phaser.Filters.Vignette;
  private baseZoom = 1;
  private speedFx!: SpeedFx;
  private wave?: Shockwave; // undefined without WebGL: no shaders then
  private shimmer?: Shimmer;
  private waveFrom = { x: 0, y: 0, at: -Infinity, size: 1 }; // world point, start time, and 1 = full size

  private level?: LevelDef = LEVELS[0]; // undefined when playing a bare map (dev ?map=): then nothing is saved
  private mapKey = LEVELS[0].map ?? 'iso'; // 'iso': an isometric level, from the editor or built in code
  private zones: Zone[] = [];
  private checkpoint?: Checkpoint; // the last one reached this run (game flow blueprint §4)
  private flags = new Map<number, Phaser.GameObjects.Graphics>(); // checkpoint id → its flag
  private runTime = 0; // s played this run, counted only while the level runs (not paused), carried over from a checkpoint
  private reached = new Set<number>(); // checkpoints reached this run: each counts once, so walking back can't undo a later one
  private done = false; // reached the exit
  private riverIntro=false;
  private scenes: StoryRun['scenes'] = []; // cutscenes made in the level editor
  private arrivals?: Arrivals<DogAI>; // the groups of a level from the editor
  private secrets?: Secrets; // the hidden paths, cracked walls and chests of a level from the editor
  private actions?: Actions; // what the squad can break, open, push, read and pick up in it
  private lean = 0; // s of walking against something that can be pushed
  private toldChest?: number; // the shut chest that has just said how many treats are missing
  private nextGleam = 0; // when the golden power sheds its next spark
  private queue: number[] = []; // scenes about to play, by id
  private speech?: SpeechBox;
  private limits?: Limits; // no-go areas
  private ice?: ThinIce; // a level of the Painterly Twilight
  private cracks = new Map<number, Phaser.GameObjects.Graphics>(); // on thin ice, by tile
  private firm?: Vec; // where the squad last stood on something that carries them
  private wading = 0; // how deep they are in snow that nobody has trodden, 0 to 1
  private halted = false; // standing before one that they were sent into
  private warned?: { by: Limit; box: SpeechBox; left: number }; // what is said at the edge of one, and for how many ms more
  private title?: () => void; // takes the cutscene title off the screen
  private runner?: Runner; // the cutscene playing, if any (cutscene blueprint §3)
  private endCutscene?: () => void;
  private skipNote?: Phaser.GameObjects.BitmapText;
  private cutsceneFrom = 0; // when the cutscene started
  private cutsceneAt = 0; // when the cutscene started or the last skip press came, for the skip guard
  private cutsceneZone = 0; // the trigger the cutscene came from // shown after the first skip press; the second skips
  private played = new Set<number>(); // triggers already played: kept through restarts, so a death doesn't replay them
  private spots = new Map<number, Vec>(); // map object id → its centre, for cutscenes to look at
  private pickups: { id: number; kind: PickupKind; world?: Vec; img: Phaser.GameObjects.Image }[] = [];
  private taken = new Set<number>(); // pickups taken this run, kept by checkpoints
  private treats: string[] = []; // the map's cat treats, by object id

  constructor() {
    super('level');
  }

  private get playerFeet(): Vec {
    const s = this.active;
    return this.iso ? { x: s.body.center.x, y: s.body.bottom } : s;
  }

  private get active() {
    return this.sprites[this.party.activeIndex];
  }

  /**
   * What to play: a level from the title (or a bare map, dev ?map=), and the checkpoint to start from. Level and map
   * are kept across restarts, which reuse this object; the checkpoint only comes from the restart that asks for it.
   */
  init(data?: { level?: string; map?: string; checkpoint?: Checkpoint; played?: number[] }) {
    const level = data?.level ? levelById(data.level) : undefined;
    if (level) (this.level = level), (this.mapKey = level.map ?? 'iso');
    else if (data?.map) (this.level = undefined), (this.mapKey = data.map);
    this.checkpoint = data?.checkpoint;
    this.played = new Set(data?.played);
  }

  /** Playing a level from the list, not a bare dev map. */
  get inLevel() {
    return !!this.level;
  }

  get isometric() {
    return !!this.iso;
  }

  get hasCheckpoint() {
    return !!this.checkpoint;
  }

  /** Starts the run again: from the last checkpoint by default, or with `data` (another level, from the start). */
  restartRun(data: { level?: string; checkpoint?: Checkpoint; played?: number[] } = { checkpoint: this.checkpoint, played: [...this.played] }) {
    this.scene.stop('hud');
    this.scene.restart(data);
  }

  create() {
    this.controller.clearPresses(); // restarts reuse this scene: presses and buttons held from the menu that restarted it are old
    // A restart (whole squad down) reuses this scene object, so everything per-run starts fresh here.
    this.party = new Party(SQUAD, tuning);
    this.party.activeIndex = Math.max(0, SQUAD.findIndex((c) => c.attack)); // start with someone who can fight back
    this.brains = [];
    this.biteGap = 0;
    this.hurt = 0;
    this.swing = undefined;
    this.combo = { step: -1, since: 0 };
    this.sparks = [];
    this.chips = [];
    this.drones = [];
    this.zaps = [];
    this.shots = [];
    this.flightLayers = [];
    this.droneLayers = [];
    this.bursts = [];
    this.cracks.clear();
    this.firm = undefined;
    this.wading = 0;
    this.reload.clear();
    this.guardT = undefined;
    this.guard = new Guard();
    this.spinCd = new Cooldown();
    this.dashCd = new Cooldown();
    this.minigun = undefined;
    this.work = undefined;
    this.puzzles = [];
    this.doors = [];
    this.doorBodies.clear();
    this.puzzleFx.clear();
    this.scenes = [];
    this.arrivals = undefined;
    this.secrets = undefined;
    this.actions = undefined;
    this.lean = 0;
    this.toldChest = undefined;
    this.nextGleam = 0;
    this.queue = [];
    this.going = undefined;
    this.halted = false;
    this.speech = this.title = this.warned = undefined; // they went with the HUD
    this.deflectT = 0;
    this.charge = 0;
    this.frozenUntil = 0;
    this.slowmo = false;
    this.slow = 1;
    this.slowLook = { k: 0, endedAt: -Infinity };
    this.worldT = 0;
    this.grass = undefined;
    this.sprinting = false;
    this.dir = 'down';
    this.facing = { x: 0, y: 1 };
    this.sweat = [];
    makePlaceholderTextures(this, SQUAD);
    createAnims(this, SQUAD);
    denseView(this.game, this.mapKey === 'iso');
    if (this.mapKey === 'iso') this.createIso();
    else this.createTopDown();
    this.facingDot = this.add.image(0, 0, 'dot');
    this.attackView = this.add.sprite(0, 0, '__DEFAULT').setVisible(false);
    this.staminaBar = this.add.graphics().setDepth(DEPTH.effects);
    this.swingFx = this.add.graphics().setDepth(DEPTH.effects);
    this.droneFx = this.add.graphics().setDepth(DEPTH.effects);
    this.shotFx = this.add.graphics().setDepth(DEPTH.effects);
    this.gunFx = this.add.graphics();
    for (const t of [...this.puzzles, ...this.doors]) this.puzzleFx.set(t.id, this.add.graphics().setAlpha('open' in t && t.open && t.look === 'gate' ? 0 : 1)); // a gate opened before the checkpoint is gone
    this.prompt = text(this, 0, 0, 'F').setDepth(DEPTH.ui).setVisible(false);

    const painterly = this.iso instanceof PainterlyView ? this.iso : undefined, artScale = this.iso && !painterly ? 2 : 1;
    if (painterly) painterly.also = this.attackView;
    this.cameras.main.setZoom(artScale);
    wholePixels(this.cameras.main);
    this.rig = new CameraRig(this.cameras.main, tuning);
    this.rig.follow(this.iso?.sprite ?? this.active);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.controller.attach());
    // Gameplay runs in fixed physics steps, not per rendered frame (players blueprint §3).
    this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, (dt: number) => this.step(dt));

    if (import.meta.env.DEV && !this.iso) {
      // Dev: B toggles the hitbox overlay (collision blueprint §11).
      this.input.keyboard!.on('keydown-B', () => {
        const world = this.physics.world;
        world.drawDebug = !world.drawDebug;
        if (world.drawDebug && !world.debugGraphic) world.createDebugGraphic();
        if (!world.drawDebug) world.debugGraphic?.clear();
      });
    }

    const cam = this.cameras.main;
    this.speedFx = new SpeedFx(this);
    // Slow-mo's look: the world darkens under the lightning and the screen edges glow orange. Off until it runs
    // (filters cleared first: a restart reuses the camera).
    this.shade = this.add.rectangle(0, 0, 1, 1, 0xffffff).setOrigin(0).setDepth(DEPTH.effects - 3).setBlendMode(Phaser.BlendModes.MULTIPLY).setVisible(false);
    cam.filters.internal.clear();
    this.vignette = cam.filters.internal.addVignette(0.5, 0.5, 0.9, 0, SLOWMO.orange, Phaser.BlendModes.ADD).setActive(false);
    cam.filters.external.clear();
    this.wave = this.shimmer = undefined;
    this.waveFrom.at = -Infinity;
    if (registerFilters(this.game)) {
      painterly?.finish(cam);
      this.shimmer = cam.filters.external.add(new Shimmer(cam)) as Shimmer;
      this.wave = cam.filters.external.add(new Shockwave(cam)) as Shockwave;
    }
    if (import.meta.env.DEV) {
      // Dev: the mouse wheel or -/+ zooms the view out and in by whole sizes, 0 resets. For testing only: below 1× the pixels shimmer.
      const zoomTo = (z: number) => { if(!this.runner) cam.setZoom(z); };
      const zoomBy = (step: 1 | -1) => zoomTo(nextZoom(cam.zoom, step, 3 * artScale));
      let turned = 0, turnedAt = 0;
      this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
        if (this.time.now - turnedAt > 300) turned = 0; // a brush over the trackpad now and then doesn't add up to a step
        (turned += dy), (turnedAt = this.time.now);
        if (Math.abs(turned) >= 100) zoomBy(turned < 0 ? 1 : -1), (turned = 0);
      });
      this.input.keyboard!.on('keydown-MINUS', () => zoomBy(-1));
      this.input.keyboard!.on('keydown-PLUS', () => zoomBy(1));
      this.input.keyboard!.on('keydown-ZERO', () => zoomTo(artScale));
    }

    if (!this.iso) this.windView = this.add.graphics().setDepth(DEPTH.effects).setVisible(false);
    if (import.meta.env.DEV && !this.iso) {
      // Dev: N drops a fighting dog near you, cycling through the breeds.
      this.input.keyboard!.on('keydown-N', (e: KeyboardEvent) => !e.repeat && this.spawnDog()); // holding N spawns one, not a stream
      // Dev: V shows the wind as arrows, one per tile (nature blueprint §8, step 1).
      this.input.keyboard!.on('keydown-V', () => this.windView.setVisible(!this.windView.visible));
    }

    this.shooting = false;
    // Dev: G makes the dogs shoot, or stop.
    if (import.meta.env.DEV) this.input.keyboard!.on('keydown-G', (e: KeyboardEvent) => { if (!e.repeat) this.shooting = !this.shooting; });
    this.scene.launch('hud', { party: this.party });
    playMusic(this, this.level?.music ?? (this.music === 'none' ? undefined : this.music));

    // Pause: Esc / P, and on its own when the window loses focus or the tab is hidden (game flow blueprint §7).
    // In the level editor's frame a click on the panel beside the game takes the focus, and the game should run on.
    const away = () => this.openPause(), blur = () => { if (window.parent === window || !window.parent.document.hasFocus()) away(); };
    this.game.events.on(Phaser.Core.Events.BLUR, blur).on(Phaser.Core.Events.HIDDEN, away);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, blur).off(Phaser.Core.Events.HIDDEN, away));
    this.events.on(Phaser.Scenes.Events.RESUME, () => this.controller.clearPresses()); // menu presses (J picks too) mustn't attack on return; held keys stay
  }

  private createSquad(spawn: Vec) {
    // All four exist, but only the active one is enabled; the others are off stage (players blueprint §2).
    this.sprites = SQUAD.map((def) => {
      const s = this.physics.add.sprite(spawn.x, spawn.y, characterTexture(def)).setOrigin(0.5, 1) as CharSprite;
      s.body.setSize(def.body.w, def.body.h, false).setOffset((FRAME - def.body.w) / 2, FRAME - def.body.h);
      s.setCollideWorldBounds(true);
      // Phaser only snaps unflipped sprites to whole pixels; mirrored (left-facing) ones landed between pixels and sampled wrong columns.
      s.setVertexRoundMode('full');
      offStage(s);
      return s;
    });
  }

  /** Dev: URL parameters that start the test level at one of its review spots. */
  private reviewSpots(level: IsoLevel) {
    const river = new URLSearchParams(location.search).get('river');
    const grassTest=new URLSearchParams(location.search).get('grassTest');
    if(grassTest==='path' || grassTest==='verge') {
      const x=grassTest==='path'?8:7;
      level.spawn=cellFeet({x,y:18},this.party.active.body.h);
      level.dogs=[{kind:'k9-cop',tx:x,ty:15}];
    }
    if (river === 'reflection' || river === 'crowd') {
      level.spawn=cellFeet({x:18,y:20},this.party.active.body.h);
      if(river==='reflection') level.dogs=[];
      else level.dogs.forEach((dog,i)=>Object.assign(dog,{tx:[17,19,20][i],ty:20}));
    }
    if (river === 'bridge' || river === 'falls') {
      level.spawn = cellFeet(river === 'bridge' ? { x: 16, y: 20 } : { x: 11, y: 17 }, this.party.active.body.h);
      level.dogs = [];
    }
    if (new URLSearchParams(location.search).get('terrace') === '1') {
      level.spawn = cellFeet({ x: 8, y: 17 }, this.party.active.body.h);
      level.dogs = [];
    }
    const cabin = new URLSearchParams(location.search).get('cabin');
    const home = level.cabins?.[0];
    if (!home) return;
    if (cabin === 'rear') {
      level.spawn=cellFeet({x:home.x+1,y:home.y-1},this.party.active.body.h);
      level.dogs=[];
    }
    if (cabin === '1' || cabin === 'door') {
      const y = home.y + (cabin === 'door' ? 1 : 4);
      level.spawn = cellFeet({ x: home.x + 3, y }, this.party.active.body.h);
      level.dogs = [];
    }
  }

  /** The level editor plays its draft in a frame and can change the light, the weather and the sound while it runs (editor/main.ts). */
  private listenToEditor() {
    if (window.parent === window) return;
    this.sound.pauseOnBlur = false; // a click on the panel beside the game takes the focus, and the sound should go on
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== location.origin || !e.data?.light) return;
      const weather = readWeather(e.data.weather);
      (this.gale ??= new TurningWind(windOf(this.sky))).turn(windOf(weather));
      this.iso?.weather.tune(readLight(e.data.light), (this.sky = weather));
      const sound = readSound(e.data.sound);
      this.ambience?.tune(sound);
      playMusic(this, sound.music === 'none' ? undefined : sound.music);
    };
    window.addEventListener('message', hear);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('message', hear));
  }

  private createIso() {
    const chosen = chosenLevel(this.level?.file), level: IsoLevel = chosen ?? isoTestLevel();
    useLook(level.look);
    this.isoName = level.name;
    this.rooms = level.rooms ?? [];
    this.entrances = (level.cabins ?? []).map((c) => { const d = doorTile(c); return { door: cabinDoor(c), room: this.rooms.findIndex((r) => r.door.x === d.x && r.door.y === d.y) }; });
    if (!chosen) this.reviewSpots(level);
    this.travelled.set(0, 0);
    (this.gale = undefined), Object.assign(tuning, windOf(level.weather ?? DEFAULT_SKY), { mix: undefined });
    this.sky = level.weather ?? DEFAULT_SKY;
    if (isPainterly()) denseView(this.game, false); // its art has one px for each px of the world
    this.iso = isPainterly() ? new PainterlyView(this, level) : new IsoView(this, level);
    this.ambience = new Ambience(this, level);
    this.mood = new Mood();
    this.theme = new Whisper();
    const rest = () => restSound(this);
    this.events.on(Phaser.Scenes.Events.PAUSE, rest).once(Phaser.Scenes.Events.SHUTDOWN, () => (this.events.off(Phaser.Scenes.Events.PAUSE, rest), rest()));
    this.music = (level.sound ?? DEFAULT_SOUND).music;
    if (chosen) this.listenToEditor();
    if (import.meta.env.DEV) this.input.keyboard!.on('keydown-B', () => this.iso?.toggleFootprint());
    this.limits = level.limits && new Limits(level.limits, (level.yard ?? level.grid).w, (level.yard ?? level.grid).h);
    this.physics.world.setBounds(0, 0, level.grid.w * TILE, level.grid.h * TILE);
    const cp = this.checkpoint, spawn = cp ?? level.spawn;
    const story = level.run?.story, run = level.run ? { ...level.run, puzzles: story?.puzzles ?? [], doors: story?.doors ?? [] } : isoRun(level.grid, cp?.solved);
    if (story) {
      startStory(story, level.grid, cp?.solved, this.played);
      this.scenes = story.scenes;
      // The level editor's Watch plays one scene right away (&scene=<id>).
      const watch = Number(new URLSearchParams(location.search).get('scene'));
      if (this.scenes.some((c) => c.id === watch) && !this.played.has(watch)) this.queue.push(watch);
      else if (!cp) this.startScenes('begin');
    }
    this.secrets = new Secrets(level.secrets ?? [], level.grid, cp?.secrets);
    for (const id of this.secrets.done) this.iso.dropWall(id), this.iso.openChest(id);
    this.zones = run.zones;
    this.puzzles = run.puzzles;
    this.doors = run.doors;
    this.taken = new Set(cp?.taken);
    this.reached = new Set(cp?.reached);
    this.treats = run.pickups.filter(p => p.kind === 'treat').map(p => String(p.id));
    const found = this.foundBefore();
    this.pickups = [];
    for (const p of run.pickups) {
      if (this.taken.has(p.id)) continue;
      const at = this.iso.projectFeet(p);
      const img = this.add.image(at.x, at.y, pickupTexture(p.kind)).setOrigin(0.5, 1).setDepth(at.depth).setAlpha(found.has(String(p.id)) ? 0.45 : 1);
      this.tweens.add({ targets: img, y: at.y - 2, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.pickups.push({ id: p.id, kind: p.kind, world: p, img });
    }
    this.spots.clear();
    this.riverIntro=!cp && !chosen && new URLSearchParams(location.search).get('reveal')==='river';
    if(this.riverIntro) for(const stop of riverStops) {
      const p=this.iso.projectFeet({x:stop.x*TILE,y:stop.y*TILE});
      this.spots.set(stop.id,{x:p.x,y:p.y-12});
    }
    this.useThings(level, cp?.acts);
    this.drawZones();
    if (cp) {
      this.party.activeIndex = cp.active;
      reviveHp(cp.hp, this.party.health.map(h => h.max)).forEach((hp, i) => this.party.health[i].hp = hp);
    }
    this.createSquad(spawn);
    onStage(this.active, spawn.x, spawn.y);
    this.active.setVisible(false);
    this.iso.setCharacter(characterTexture(this.party.active));
    this.ice = level.grid.soil && new ThinIce(level.grid);
    const nav = this.isoNav = new IsoNavigation(level.grid, this.iso.trunks);
    for (const { kind, tx, ty, ...plan } of level.dogs) {
      const { sees, walk, round } = plan, senses = sensesOf(plan), breed = sees ? withSight(BREEDS[kind], sees * TILE) : BREEDS[kind];
      const [p, ...stops] = [[tx, ty], ...(walk ?? [])].map(([x, y]) => cellFeet({ x, y }, DOG_FEET.h));
      const dog = new DogAI(this, kind, plan.wary ? { ...breed, brain: { ...breed.brain, wary: true } } : breed, p.x, p.y, { view: this.iso, nav });
      dog.patrol = new Patrol([p, ...stops], round);
      if (senses) dog.notice(senses);
      this.brains.push(dog);
    }
    this.arrivals = new Arrivals(level.run?.groups ?? [], cp?.beaten);
    // What a group waits for may have happened before the checkpoint, or in a scene that won't play again.
    for (const id of [...(cp?.solved ?? []), ...(cp?.beaten ?? []), ...this.scenes.filter((c) => c.start !== 'walk' && this.played.has(c.id)).map((c) => c.id)]) this.arrivals.after(id);
    this.pack = this.brains.map(d => d.sprite);
    this.physics.add.collider(this.sprites, this.pack, undefined, () => !this.swing?.def.dash);
    this.physics.add.collider(this.pack, this.pack);
    this.iso.show(this.iso.placeOf(spawn));
    this.iso.place(spawn, this.party.active.body, 0);
    this.facing = screenToWorldDir({ x: 0, y: 1 });
    this.done = false;
    this.runner = this.skipNote = undefined;
    this.runTime = cp?.time ?? 0;
  }

  private createTopDown() {
    this.iso = this.ambience = this.music = undefined;
    this.entrances = [];
    this.rooms = [];
    this.isoNav = undefined;
    const { map, layers, colliders } = loadMap(this, this.mapKey);
    const weather = (map.properties as { name: string; value: unknown }[]).find((p) => p.name === 'weather')?.value;
    Object.assign(tuning, WEATHER[isWeather(weather) ? weather : DEFAULT_WEATHER]);
    this.solid = (tx, ty) => colliders.some((l) => l.getTileAt(tx, ty)?.collides);


    // Water doors (puzzles) are water too, frozen or not: no grass in them.
    const pools = (map.getObjectLayer('Entities')?.objects ?? []).filter((o) => o.type === 'Door' && props(o).look === 'water').map((o) => ({ x: o.x ?? 0, y: o.y ?? 0, w: o.width ?? 0, h: o.height ?? 0 }));
    const blades = STRESS_BLADES
      ? scatter({ x: 0, y: 0, w: map.widthInPixels, h: map.heightInPixels }, STRESS_BLADES, 1)
      : bladesFromMap(map.getObjectLayer('Grass')?.objects ?? []).filter((b) => !this.solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE)) && !pools.some((r) => b.x >= r.x && b.x <= r.x + r.w && b.y >= r.y && b.y <= r.y + r.h)); // no grass in water or walls
    if (blades.length) this.grass = new Grass(this, blades, map.widthInPixels, DEPTH.actors);
    if (STRESS_BLADES) {
      this.readout = document.body.appendChild(document.createElement('div'));
      this.readout.style.cssText = 'position:fixed;bottom:8px;right:8px;padding:4px 8px;background:#000a;color:#fff;font:13px monospace;border-radius:4px;pointer-events:none';
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.readout?.remove());
    }

    let spawn = { x: map.widthInPixels / 2, y: map.heightInPixels / 2 };
    this.dogs = new Dogs(this);
    this.pickups = [];
    this.taken = new Set(this.checkpoint?.taken);
    this.treats = treatIds(this.cache.tilemap.get(this.mapKey).data);
    const found = this.foundBefore();
    this.waterfalls = new Waterfalls(this);
    spawnEntities(map, {
      Waterfall: (o) => this.waterfalls.add(o.id, Math.round(o.x ?? 0), Math.round(o.y ?? 0), Math.round(o.width ?? 0), Math.round(o.height ?? 0)),
      PlayerSpawn: (o) => (spawn = { x: o.x ?? spawn.x, y: o.y ?? spawn.y }),
      CameraPoint: () => {}, // only looked at by cutscenes (this.spots)
      Pickup: (o, p) => {
        if (!isPickupKind(p.kind)) return console.warn(`Pickup ${o.id}: unknown kind "${p.kind}"`);
        if (this.taken.has(o.id)) return;
        const img = this.add.image(o.x ?? 0, o.y ?? 0, pickupTexture(p.kind)).setOrigin(0.5, 1).setDepth(DEPTH.actors + (o.y ?? 0));
        if (found.has(String(o.id))) img.setAlpha(0.45); // found before: still there to take, but you can see it counts already
        this.tweens.add({ targets: img, y: img.y - 2, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.pickups.push({ id: o.id, kind: p.kind, img });
      },
      Puzzle: (o, p) => {
        if (!isPuzzleVerb(p.verb)) return console.warn(`Puzzle ${o.id}: unknown verb "${p.verb}"`);
        this.puzzles.push({ id: o.id, verb: p.verb, x: o.x ?? 0, y: o.y ?? 0, opens: typeof p.opens === 'number' ? [p.opens] : [], done: false });
      },
      Door: (o, p) => this.doors.push({ id: o.id, look: isDoorLook(p.look) ? p.look : 'gate', x: o.x ?? 0, y: o.y ?? 0, w: o.width ?? 0, h: o.height ?? 0, open: false }),
      Dog: (o, p) => {
        if (!isDogKind(p.kind)) return console.warn(`Dog ${o.id}: unknown kind "${p.kind}"`);
        if (p.ai === true) this.brains.push(new DogAI(this, p.kind, BREEDS[p.kind], o.x ?? 0, o.y ?? 0));
        else this.dogs.add(p.kind, o.x ?? 0, o.y ?? 0, typeof p.anim === 'string' ? { anim: p.anim, dir: String(p.dir ?? 'south') } : undefined);
      },
    });

    this.createSquad(spawn);
    // Back at a checkpoint: there, with whoever was out then, and its health (the downed back up at half).
    this.zones = readZones(map.getObjectLayer('Zones')?.objects ?? []);
    this.spots = new Map(map.objects.flatMap((l) => l.objects.map((o) => [o.id, { x: (o.x ?? 0) + (o.width ?? 0) / 2, y: (o.y ?? 0) + (o.height ?? 0) / 2 }] as const)));
    this.done = false;
    this.runner = this.skipNote = undefined;
    // The dev key list shows only in the level, and only in dev builds; players get the controls in the pause menu.
    const help = document.getElementById('help');
    help?.style.setProperty('display', import.meta.env.DEV ? '' : 'none');
    help?.style.setProperty('visibility', '');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => help?.style.setProperty('display', 'none'));
    const cp = this.checkpoint;
    if (cp) {
      spawn = { x: cp.x, y: cp.y };
      this.party.activeIndex = cp.active;
      reviveHp(cp.hp, this.party.health.map((h) => h.max)).forEach((hp, i) => (this.party.health[i].hp = hp));
    }
    for (const p of this.puzzles) if (cp?.solved?.includes(p.id)) solve(p, this.doors); // solved before the checkpoint: stays solved
    this.runTime = cp?.time ?? 0;
    this.reached = new Set(cp?.reached);
    this.drawZones();
    onStage(this.active, spawn.x, spawn.y);
    this.trees = new Trees(this, map.getObjectLayer('Trees')?.objects ?? [], tuning);
    this.fog = new Fog(this);
    this.pack = this.brains.map((d) => d.sprite);
    for (const d of this.doors) {
      const body = this.physics.add.staticBody(d.x, d.y, d.w, d.h);
      body.enable = !d.open;
      this.doorBodies.set(d.id, body);
    }
    const blockers = [...colliders, ...this.trees.bodies, ...this.dogs.sprites, ...this.doorBodies.values()];
    this.physics.add.collider(this.sprites, [...blockers]);
    this.physics.add.collider(this.sprites, this.pack, undefined, () => !this.swing?.def.dash); // a dash goes through dogs
    this.physics.add.collider(this.pack, blockers);
    this.physics.add.collider(this.pack, this.pack); // dogs bump into each other: nobody gets pushed, the overlap is split
    // What dogs can't see through: tiles with blocksSight (default: colliding Walls tiles, see the world blueprint) and
    // trees whose type has blocksSight.
    const tileBlocksSight: SolidAt = (tx, ty) => TILE_LAYERS.some((name) => {
      const tile = layers[name]?.getTileAt(tx, ty);
      const own = (tile?.properties as { blocksSight?: boolean } | undefined)?.blocksSight;
      return !!tile && (own ?? (name === 'Walls' && tile.collides));
    });
    this.sight = this.navGrid(map.width, map.height, this.trees.sightBlocks, tileBlocksSight);
    this.wallSight = this.navGrid(map.width, map.height, [], tileBlocksSight);
    this.mapSize = { w: map.width, h: map.height };
    this.buildNav();
    for (const d of this.brains) d.sight = this.sight;
    this.leaves = new FallingLeaves(this, this.trees.sources);
    this.hanging = new Hanging(this, map.getObjectLayer('Hanging')?.objects ?? []);
    this.look = new WeatherLook(this, tuning.light);
  }

  /** Treats found in an earlier run. */
  private foundBefore() {
    return new Set(this.level && loadSave()?.completed[this.level.id]?.collectibles);
  }

  private openPause() {
    if (!this.scene.isActive() || !this.active?.active) return; // already paused, or the squad is down and restarting
    this.scene.pause();
    this.scene.pause('hud');
    this.scene.launch('pause');
  }

  /** Camera shake, scaled by the screen shake setting. */
  private shake(ms: number, intensity: number) {
    const k = { full: 1, reduced: 0.4, off: 0 }[settings.shake];
    if (k) this.cameras.main.shake(ms, intensity * k);
  }

  private moveParams(def: CharacterDef, sprint = false) {
    return { maxSpeed: (sprint ? tuning.sprintSpeed : tuning.walkSpeed) * def.stats.speed, accel: tuning.accel * def.stats.accel, decel: tuning.decel * def.stats.accel };
  }

  // WORLD_STEP runs after Arcade integrates, before it copies body positions back
  // to sprites. Read and correct the body for every tick, even on multi-tick frames.
  private resolveTerrain(view: IsoView | PainterlyView, dt: number, dog?: DogAI) {
    const b = (dog?.sprite ?? this.active).body;
    const body = dog ? DOG_FEET : this.party.active.body;
    const from = { x: b.prev.x + b.halfWidth, y: b.prev.y + b.height };
    const dx = b.x - b.prev.x, dy = b.y - b.prev.y;
    const delta = dog || this.swing || this.hurt ? { x: dx, y: dy } : alignCrossing(view.grid, from, dx, dy, body);
    const walks = !dog && !this.swing && !this.hurt, move = walks ? glideFeet : moveFeet, limits = dog ? undefined : this.limits;
    let p = move(view.grid, from, delta.x, delta.y, body, view.trunks, limits), pace = 1;
    // Walking only: a lunge, a dash or a knockback keeps its reach in the world.
    if (dog ? dog.walking : walks) pace = stairPace(view.grid, from, delta, { x: p.x - from.x, y: p.y - from.y });
    if (pace < 1) p = move(view.grid, from, delta.x * pace, delta.y * pace, body, view.trunks, limits);
    // The next input step can push into a wall again. Animate only the distance
    // actually covered, including sliding along the wall or into a stair lane.
    // On stairs it counts as on the ground, so the legs and the camera don't slow down.
    if (!dog) this.travelled.set((p.x - from.x) / (dt * pace), (p.y - from.y) / (dt * pace));
    // Who glides keeps pushing the way they steer, or each step along an edge would start from standing.
    const glides = walks && (p.x !== from.x || p.y !== from.y);
    if (!glides && Math.abs(p.x - from.x) < 1e-6) b.velocity.x = 0;
    if (!glides && Math.abs(p.y - from.y) < 1e-6) b.velocity.y = 0;
    b.position.set(p.x - b.halfWidth, p.y - b.height);
    b.updateCenter();
  }

  /** Someone is sent into a no-go area. What is said there stays while they are, and long enough to be read after. */
  private warn(by: Limit) {
    if (!by.says.trim()) return;
    if (this.warned?.by !== by) this.warned?.box.destroy(), (this.warned = { by, box: new SpeechBox(this.scene.get('hud'), by.who ?? this.party.active.id, by.says, true), left: 0 });
    this.warned.left = Math.max(1200, by.says.length * 35);
  }
  private tickWarned(ms: number) {
    const w = this.warned;
    if (!w) return;
    w.box.tick(ms);
    if (w.box.full) w.left -= ms;
    if (w.left <= 0 || this.runner) this.warned = w.box.destroy() as undefined;
  }

  private step(dt: number) {
    if (!this.active.active) return;
    if (this.iso) {
      this.resolveTerrain(this.iso, dt);
      for (const dog of this.brains) if (!dog.out) this.resolveTerrain(this.iso, dt, dog);
    }
    // In a cutscene the squad stands still, can't be hurt and nothing counts down (cutscene blueprint §6).
    const intent = this.runner ? { move: { x: 0, y: 0 }, sprint: false, attackHeld: false, guard: false, pressed: new Set() } : this.controller.getIntent(performance.now());
    // Only drain while actually moving: holding Shift against a wall shouldn't tire you out.
    const moving = !!(intent.move.x || intent.move.y) && (this.iso ? this.travelled : this.active.body.velocity).length() > 5;
    this.sprinting = !this.runner && this.party.tick(dt, intent.sprint && moving && !this.swing); // attacking you only creep: no sprint drain
    const swap = SWAP_ACTIONS.find((a) => intent.pressed.has(a));
    if (swap) this.trySwap(swap);
    const ability = this.party.abilities[this.party.activeIndex];
    // A press on the cooldown stays buffered, like swapping; one with no ability to use is dropped.
    if (intent.pressed.has('ability1') && (!ability || ability.start())) {
      this.controller.consume('ability1');
      if (ability?.def.id === 'slowmo') this.startSlowmo();
      if (ability?.def.id === 'freeze') this.shots.push(this.iso ? this.isoIce(true) : iceBall(this.stick(), this.facing, true)), sfx(this, 'ice');
      if (ability?.def.id === 'drone') this.drones.push(...Array.from({ length: DRONE.count }, (_, i) => new Drone(this.playerFeet, i / DRONE.count))), sfx(this, 'drone');
      if (ability?.def.id === 'minigun') (this.minigun = new Minigun()), (this.swing = undefined), sfx(this, 'minigun');
    }
    if (this.minigun && !(ability?.active && ability.def.id === 'minigun')) this.minigun = undefined; // ran out
    if (this.slowmo && !this.party.abilities.some((a) => a?.active)) this.endSlowmo();
    this.slow = this.slowmo ? this.slow + (tuning.slowmo - this.slow) * Math.min(1, dt / SLOW_IN) : 1;
    for (const d of this.brains) d.timeScale = this.slow;

    this.stepDogs(dt, this.playerFeet);
    if (!this.active.active) return; // squad wiped, restarting
    // Guard (Marcus): while held and not swinging. It stays up through a shove, so a blocked bite doesn't open a fresh deflect window.
    // Blocks cost stamina; winded (the bar ran dry), the guard drops until it's back to recoverAt.
    this.controller.consume('ability2');
    const guard = intent.guard && !!this.party.active.block && !this.swing && !this.party.stamina[this.party.activeIndex].winded;
    this.guard.tick(dt, guard);
    if (guard && this.guardT === undefined) sfx(this, 'guard');
    this.guardT = this.guard.up;
    this.spinCd.tick(dt), this.dashCd.tick(dt);
    this.deflectT = Math.max(0, this.deflectT - dt);
    // Spin slash: held long enough, letting go spins (the press that started the hold still swung its slash meanwhile).
    // After a spin it can't charge again for BLADE.spinCooldown, so it's a move to time, not one to spam.
    const spin = this.party.active.spin, ready = this.charge >= BLADE.spinHold;
    this.charge = spin && intent.attackHeld && this.spinCd.ready ? this.charge + dt : 0;
    if (spin && ready && !intent.attackHeld && !this.swing && this.guardT === undefined)
      (this.swing = { def: spin, step: -1, t: 0, hit: new Set(), pull: 0, pulled: 0 }), (this.combo = { step: -1, since: 0 }), sfx(this, this.party.active.block ? 'blade' : 'swing');
    // Jonas keeps firing while the button is held, not only on key repeat.
    const autoFire = intent.attackHeld && !!this.party.active.attack?.[0]?.ball;
    if (this.going) return void this.active.body.setVelocity(0, 0);
    const way = this.wayThrough();
    if (way && intent.pressed.has('interact') && !this.swing && !this.minigun && !this.work) {
      this.controller.consume('interact');
      this.active.body.setVelocity(0, 0);
      if (way.to) return this.goThrough(way.to);
      this.scene.pause();
      this.scene.pause('hud');
      this.scene.launch('cabin', { controller: this.controller, texture: characterTexture(this.party.active) });
      return;
    }
    this.interact(intent.pressed.has('interact'), intent.move, dt);
    this.attack((intent.pressed.has('attack') || autoFire) && this.guardT === undefined && !this.minigun && !this.work, dt);
    if (!this.runner) this.fireMinigun(dt), this.flyDrone(dt), this.flyShots(dt);
    if (this.work) return void this.active.body.setVelocity(0, 0); // working a puzzle: he stands at it
    this.movePlayer(this.iso ? { ...intent, move: screenToWorldDir(intent.move) } : intent, dt);
    if (this.iso) this.pushThings(screenToWorldDir(intent.move), dt);
  }

  /** The door the squad stands at: from outside a building or, on its doormat, from inside. `to`: the tile behind it. */
  private wayThrough(): { at: Vec; to?: Vec; out?: boolean } | undefined {
    const feet = this.playerFeet, mat = this.rooms.find((r) => Math.floor(feet.x / TILE) === r.mat.x && Math.floor(feet.y / TILE) === r.mat.y);
    if (mat) return { at: { x: (mat.mat.x + 0.5) * TILE, y: (mat.mat.y + 0.5) * TILE }, to: mat.door, out: true };
    const e = this.entrances.find((o) => atCabinDoor(o.door, feet));
    return e && { at: e.door, to: this.rooms[e.room]?.mat };
  }

  /** Through a door: dark for a moment, then the squad stands on the other side. */
  private goThrough(to: Vec) {
    const cam = this.cameras.main;
    this.going = this.time.delayedCall(DOOR, () => {
      this.going = undefined;
      const def = this.party.active, p = cellFeet(to, def.body.h), from = this.playerFeet, b = this.active.body;
      // What flies stays behind, but Marcus' drones come along.
      this.shots = [];
      for (const d of this.drones) (d.pos.x += p.x - from.x), (d.pos.y += p.y - from.y);
      b.reset(p.x, p.y);
      this.travelled.set(0, 0);
      this.iso!.show(this.iso!.placeOf(p));
      this.iso!.place(p, def.body, 0);
      cam.centerOn(this.iso!.sprite.x, this.iso!.sprite.y);
      cam.fadeIn(DOOR, 20, 14, 24);
    });
    cam.fadeOut(DOOR, 20, 14, 24);
  }

  private stepDogs(dt: number, s: Vec) {
    const nav = this.isoNav;
    nav?.tick(dt);
    // Those in another room can't get to you, and those far off can't be seen: they stand still. One that hunts you keeps coming.
    const here = (d: DogAI) => !this.iso || (this.iso.placeOf(d.feet) === this.iso.placeOf(s) && (HUNTING.has(d.state) || Math.hypot(d.feet.x - s.x, d.feet.y - s.y) < FAR_OFF));
    for (const d of this.brains) if (!d.out && !here(d)) d.sprite.body.setVelocity(0);
    const pack = this.brains.filter((d) => !d.out && here(d)), feet = pack.map((d) => d.feet);
    // Every dog that's after you gets its own spot round you. The closest ones that fit (packSpace apart) take the inner
    // ring, within biting reach; the rest wait in an outer ring and step in as spots free up (dog AI blueprint §5).
    const hunters = pack.filter((d) => HUNTING.has(d.state)).sort((a, b) => Phaser.Math.Distance.BetweenPoints(a.feet, s) - Phaser.Math.Distance.BetweenPoints(b.feet, s));
    const fit = nav ? 2 : Math.max(1, Math.floor((Math.PI * 2 * tuning.packRing) / tuning.packSpace));
    this.biteGap = Math.max(0, this.biteGap - dt);
    const turn = nav && meleeTurn(pack, this.biteGap, d => Phaser.Math.Distance.BetweenPoints(d.feet, s), d => d.canStartBite(s));
    const slots = new Map<DogAI, Vec>();
    for (const [ring, group] of [[tuning.packRing, hunters.slice(0, fit)], [tuning.packRing + tuning.packSpace, hunters.slice(fit)]] as const)
      ringSlots(s, group.map((d) => d.feet), ring).forEach((p, i) => slots.set(group[i], p));
    // The nav grid also counts off-map tiles, trunks and standing dogs as blocked: a spot there would send a dog searching for nowhere.
    const open = (p?: Vec) => {
      if (!p) return;
      if (this.isoNav) return this.isoNav.fits(p) && this.isoNav.melee(p, s) ? p : undefined;
      return this.nav && !this.nav(toTile(p.x), toTile(p.y - 3)) ? p : undefined;
    };
    // Dogs that can see you warn every packmate within warnRange, so the whole gang comes, not only the ones with you in
    // sight. A warned dog passes it on only once it sees you itself, so the news never spreads further than the eyes.
    const trackers = pack.filter((d) => d.calls);
    const told = (d: DogAI) => trackers.some((o) => o !== d && Phaser.Math.Distance.BetweenPoints(o.feet, d.feet) <= tuning.warnRange);
    const loud = this.sprinting || !!this.swing || !!this.minigun; // walking is quiet
    const deep = this.deepSnow, nose = deep && ((p: Vec) => deep.scent(p));
    if (this.runner) for (const d of this.brains) d.sprite.body.setVelocity(0); // dogs hold still: no sight, no bites
    else {
      pack.forEach((d, i) => {
        // Neighbours on opposite sides of a cliff must not push each other.
        const near = nav ? feet.filter((p, j) => i === j ||
          (Math.hypot(p.x - feet[i].x, p.y - feet[i].y) < tuning.packSpace && nav.melee(feet[i], p))) : feet;
        const crowd = separation(near, near.indexOf(feet[i]), tuning.packSpace);
        d.step(dt, s, tuning, (push, damage) => this.hit(push, damage), { crowd, slot: open(slots.get(d)), told: told(d), turn: !nav || d === turn, loud, wade: deep?.heavy(feet[i]), nose });
        if (d === turn && d.state === 'windup') this.biteGap = 0.25;
      });
      for (const d of this.brains) if (d.out) d.step(dt, s, tuning, () => {}); // knocked out: only its timers run
      this.stepGroups(dt * this.slow, s);
    }
  }

  /** Groups come in when the squad walks onto their spot, one dog after another, and what waits for them goes on once they are beaten. */
  private stepGroups(dt: number, s: Vec) {
    const nav = this.isoNav, iso = this.iso, groups = this.arrivals;
    if (!nav || !iso || !groups || this.done) return;
    groups.reach(s);
    const beaten = groups.step(dt, (g, kind, n) => {
      const at = cellFeet(room(iso.grid, g.from, g.who.length, (c) => nav.fits(cellFeet(c, DOG_FEET.h)))[n], DOG_FEET.h);
      const dog = new DogAI(this, kind, BREEDS[kind], at.x, at.y, { view: iso, nav });
      dog.arrive();
      this.brains.push(dog);
      this.pack.push(dog.sprite); // the colliders read it live
      return dog;
    });
    for (const id of beaten) this.startScenes('beaten', id);
  }

  /** The snow of a Painterly Twilight level, which has a depth. */
  private get deepSnow(): Tracks | undefined { return this.iso instanceof PainterlyView ? this.iso.snow : undefined; }

  /** Thin ice cracks under whoever lingers on it, and breaks. Then the squad climbs out where they came from, cold and hurt, and a dog is out of the fight. */
  private onIce(dt: number) {
    const { ice, iso } = this;
    if (!ice || !(iso instanceof PainterlyView) || this.runner) return;
    const at = this.playerFeet, live = this.brains.filter((d) => !d.out);
    // A dog that isn't after anyone steps carefully, or a patrol would drown itself before the squad gets there.
    for (const p of [at, ...live.filter((d) => HUNTING.has(d.state)).map((d) => d.feet)]) {
      const crack = ice.bear(p, dt);
      if (!crack) continue;
      const { tx, ty, how } = crack, k = ty * iso.grid.w + tx;
      sfx(this, how === 'breaks' ? 'crumble' : 'crack', iso.projectFeet(p));
      if (how !== 'breaks') { this.crack(k, iso.projectFeet({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }), iso.floorDepth(tx, ty), how); continue; }
      this.cracks.get(k)?.destroy(), this.cracks.delete(k);
      iso.thaw([{ x: tx, y: ty }], true);
      this.chip(iso.projectFeet(p), { x: 0, y: -1 }, 12, Math.PI, 70, 260);
    }
    for (const d of live) if (openWater(iso.grid, d.feet)) d.takeHit(Infinity, { x: 0, y: 0 });
    if (!openWater(iso.grid, at)) { if (tileAt(iso.grid, Math.floor(at.x / TILE), Math.floor(at.y / TILE))?.ice !== 1) this.firm = at; return; }
    if (!this.firm) return;
    this.active.body.reset(this.firm.x, this.firm.y);
    this.travelled.set(0, 0);
    this.guard.drop(), (this.guardT = undefined);
    this.hit({ x: 0, y: 0 }, COLD);
  }
  /** White cracks over a tile of ice, and more of them. */
  private crack(k: number, p: Vec, depth: number, how: 1 | 2) {
    const g = this.cracks.get(k) ?? this.add.graphics().setDepth(depth);
    this.cracks.set(k, g);
    for (const [x1, y1, x2, y2] of how === 1 ? [[0, 0, -7, -2], [0, 0, 4, 4], [0, 0, 5, -4]] : [[-7, -2, -11, 1], [-7, -2, -8, -4], [4, 4, 1, 7], [4, 4, 9, 2], [5, -4, 1, -6], [5, -4, 12, -1]])
      g.lineStyle(1, 0xf0fdff).lineBetween(Math.round(p.x + x1), Math.round(p.y + y1), Math.round(p.x + x2), Math.round(p.y + y2));
  }

  private movePlayer(intent: { move: Vec; attackHeld: boolean }, dt: number) {
    const s = this.active;
    if (this.hurt > 0) {
      // Knocked back: the push fades out and your input waits, so the hit reads.
      this.hurt = Math.max(0, this.hurt - dt);
      s.body.setVelocity(this.knock.x * (this.hurt / HURT), this.knock.y * (this.hurt / HURT));
      return;
    }
    const p = this.moveParams(this.party.active, this.sprinting && !this.swing);
    if (this.slowmo) (p.maxSpeed *= tuning.slowmoSpeed), (p.accel *= tuning.slowmoSpeed); // legs speed up too: animation follows speed
    if (this.swing) p.maxSpeed *= this.swing.def.slow ?? ATTACK_SLOW;
    if (this.guardT !== undefined) p.maxSpeed *= SHOT.guardSlow;
    if (this.minigun) p.maxSpeed *= MINIGUN.walk;
    // Deep snow: what lies ahead counts, as their own feet press down what they stand in. Along a trail it is easy again.
    const deep = this.deepSnow, far = Math.hypot(intent.move.x, intent.move.y) || 1, ahead = { x: this.playerFeet.x + (7 * intent.move.x) / far, y: this.playerFeet.y + (7 * intent.move.y) / far };
    this.wading += ((deep?.heavy(ahead) ?? 0) - this.wading) * Math.min(1, dt * 8);
    p.maxSpeed *= 1 - WADE * this.wading;
    // Exhausted (bar just ran dry): walk slower. Animation speed still compares to the normal walk, so the legs look heavy.
    p.maxSpeed *= this.party.stamina[this.party.activeIndex].speedFactor;
    // Before a no-go area they slow down and stand, looking at it, or walk on beside it. Whoever stands there needs a clear way to set off again, so they don't creep.
    const { velocity: had } = s.body, len = Math.hypot(intent.move.x, intent.move.y), on = len ? Math.max(0, (had.x * intent.move.x + had.y * intent.move.y) / len) : 0;
    const by = this.limits && steer(this.limits, this.playerFeet, intent.move, on ** 2 / (2 * p.decel) + (this.halted ? 8 : 3));
    this.halted = !!by && !by.go;
    if (by?.go) intent = { ...intent, move: by.go };
    else if (by) this.warn(by.limit);
    const v = stepVelocity(had, this.halted ? { x: 0, y: 0 } : intent.move, dt, p);
    // Swinging, nothing carries over from the aim pull or the lunge: you creep at most (else a lunge slid on into recovery).
    const fast = Math.hypot(v.x, v.y);
    if (this.swing && fast > p.maxSpeed) (v.x *= p.maxSpeed / fast), (v.y *= p.maxSpeed / fast);
    const b = s.body;
    const nudge = this.iso ? undefined : cornerNudge({ x: b.x, y: b.y, w: b.width, h: b.height }, intent.move, b.blocked, this.solid);
    if (nudge?.x) v.x = nudge.x * p.maxSpeed * NUDGE_SPEED;
    if (nudge?.y) v.y = nudge.y * p.maxSpeed * NUDGE_SPEED;
    b.setVelocity(v.x, v.y);
    const sw = this.swing;
    const phase = sw && swingPhase(sw.def, sw.t);
    // Aim help's pull happens in the windup, so you're in reach when the arc opens; the swing's own lunge in its active part.
    // By distance, not time: the swing's clock is a frame ahead of the first move, so a time-spread pull fell short.
    if (sw && sw.pulled < sw.pull && phase === 'windup') {
      const v = (sw.pull - sw.pulled) / Math.max(dt, (sw.def.windup - sw.t) / this.swingRate());
      sw.pulled += v * dt;
      b.setVelocity(this.facing.x * v, this.facing.y * v);
    }
    const lunge = ((sw?.def.lunge ?? 0) * tuning.lunge + (sw?.def.dash ?? 0)) * this.swingRate();
    if (sw && lunge > 0 && phase === 'active') b.setVelocity((this.facing.x * lunge) / sw.def.active, (this.facing.y * lunge) / sw.def.active);

    // Facing is locked from windup to the end of recovery, so a swing can't turn mid-arc; and while guarding, so he can back off with the blade up.
    // Holding Jonas' shot keeps his facing too, so he can back away from a dog and keep shooting at it.
    if (this.swing || this.guardT !== undefined || (intent.attackHeld && this.party.active.attack?.[0]?.ball)) return;
    if (intent.move.x || intent.move.y) {
      const len = Math.hypot(intent.move.x, intent.move.y), to = { x: intent.move.x / len, y: intent.move.y / len };
      // The mini-gun is heavy: he swings it round at MINIGUN.turn rad/s instead of snapping to where he walks.
      if (this.minigun) {
        const a = Math.atan2(this.facing.y, this.facing.x), d = Phaser.Math.Angle.Wrap(Math.atan2(to.y, to.x) - a), step = Phaser.Math.Clamp(d, -MINIGUN.turn * dt, MINIGUN.turn * dt);
        this.facing = { x: Math.cos(a + step), y: Math.sin(a + step) };
        return void (this.dir = snapDir(this.dir, this.visualFacing));
      }
      this.facing = to;
    }
    this.dir = snapDir(this.dir, this.iso ? worldToScreenDir(intent.move) : intent.move);
  }

  /** The active character's basic attack (combat blueprint §3): start it on a press, hit dogs in the arc while it's active. */
  private attack(pressed: boolean, dt: number) {
    const steps = this.party.active.attack;
    if (!this.swing) this.combo.since += dt;
    if (pressed && !this.swing && this.hurt <= 0) {
      // A few ice balls out at a time: one more melts the oldest, so the button always answers.
      const balls = steps?.[0]?.ball ? this.shots.filter((x) => x.ice === 'ball') : [];
      if (balls.length >= ICE.out) this.melt(this.shotPoint(this.shots.splice(this.shots.indexOf(balls[0]), 1)[0]));
      this.controller.consume('attack'); // while swinging the press stays buffered, so mashing chains swings
      const dash = this.sprinting && this.dashCd.ready && this.party.active.dash; // sprinting into a press: the dash thrust instead of the combo
      const step = steps && comboStep(steps.length, this.combo.step, this.combo.since);
      if (dash) (this.swing = this.aim(dash, -1)), (this.combo = { step: -1, since: 0 }), sfx(this, this.party.active.block ? 'blade' : 'swing'), this.party.stamina[this.party.activeIndex].spend(dash.stamina ?? 0);
      else if (steps && step !== undefined) (this.swing = this.aim(steps[step], step)), sfx(this, this.party.active.block ? 'blade' : 'swing');
    }
    const sw = this.swing;
    if (!sw) return;
    sw.t += dt * this.swingRate();
    const phase = swingPhase(sw.def, sw.t);
    if (phase === 'done') {
      if (sw.def === this.party.active.spin) this.spinCd.start(BLADE.spinCooldown);
      if (sw.def === this.party.active.dash) this.dashCd.start(BLADE.dashCooldown);
      this.combo = { step: sw.step, since: 0 };
      return void (this.swing = undefined);
    }
    if (sw.def.ball && phase !== 'windup' && !sw.fired) {
      sw.fired = true;
      if (this.iso) {
        const shot = this.isoIce(false);
        this.shots.push(shot);
        this.chip(this.shotPoint(shot), worldToScreenDir(this.facing), 4, 0.9, 50, 90);
        sfx(this, 'ice');
        return;
      }
      const at = this.stick(), ball = iceBall(at, this.facing);
      if (this.blocked(at.x, at.y)) {
        // Pressed against a wall or trunk: the ball leaves from his own spot already bounced back, instead of dying in it.
        (ball.pos = { x: this.active.x, y: this.active.y - 8 }), (ball.vel.x *= -ICE.keep), (ball.vel.y *= -ICE.keep), (ball.bounces = 1);
      }
      this.shots.push(ball), sfx(this, 'ice');
      this.chip(ball.pos, this.facing, 4, 0.9, 50, 90); // a puff of ice off the stick
    }
    if (phase !== 'active' || sw.def.ball) return;
    const s = this.playerFeet, f = this.facing;
    this.hitWalls(sw, s, f);
    for (const d of this.brains) {
      if (d.out || sw.hit.has(d) || !inArc(sw.def, s, f, d.feet, BODY_PAD) || !this.seen(d)) continue;
      sw.hit.add(d);
      // A full spin pushes each dog straight away from him; other swings push along the facing.
      const away = { x: d.feet.x - s.x, y: d.feet.y - s.y }, l = Math.hypot(away.x, away.y) || 1;
      const push = sw.def.arc >= 360 ? { x: away.x / l, y: away.y / l } : f;
      if (!d.takeHit(sw.def.damage * this.might, { x: push.x * sw.def.knockback, y: push.y * sw.def.knockback })) continue;
      sfx(this, 'hit');
      this.freeze((sw.def.hitstop ?? (sw.def.heavy ? tuning.heavyHitstop : tuning.hitstop)) / this.swingRate()); // faster swings, shorter stops: the flurry blurs instead of stuttering
      const impact = this.iso?.projectFeet(d.feet) ?? d.feet;
      this.sparks.push({ x: impact.x - f.x * 5, y: impact.y - 10 - f.y * 3, at: this.time.now, big: !!sw.def.shake });
      if (sw.def.shake) this.shake(90, 0.006);
    }
  }

  /** Marcus' drones: each hunts a dog of its own near him and zaps it; when the ability ends they fly off screen and are gone. */
  private flyDrone(dt: number) {
    const on = this.party.abilities.some((a) => a?.active && a.def.id === 'drone');
    const live = this.brains.filter((d) => !d.out), feet = live.map((d) => d.sprite);
    const iso = this.iso;
    const fighting = this.drones.filter((d) => !d.away);
    for (const drone of this.drones) {
      if (!on) drone.leave(this.playerFeet);
      const taken = fighting.filter((o) => o !== drone && o.target).map((o) => o.target!);
      const others = fighting.filter((o) => o !== drone).map((o) => o.pos);
      const i = drone.tick(dt, this.playerFeet, feet, j => iso ?
        clearRay(iso, drone.pos, surfaceZ(iso.grid, drone.pos.x, drone.pos.y) + DRONE.height, live[j].feet) : this.seen(live[j]), taken, others);
      if (i < 0 || !live[i].takeHit(DRONE.damage * this.might, { x: 0, y: 0 })) continue;
      const origin = iso?.projectFeet(drone.pos) ?? drone.pos, target = iso?.projectFeet(live[i].feet) ?? live[i].sprite;
      const from = { x: origin.x, y: origin.y - DRONE.height }, to = { x: target.x, y: target.y - 8 };
      this.zaps.push({ bolt: lightning(from, to, { depth: 3, jag: 0.25, fork: 0.2 }), at: this.time.now });
      sfx(this, 'zap');
    }
    const view = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(this.cameras.main.worldView), 24, 24 + DRONE.height);
    this.drones = this.drones.filter(d => { const p = iso?.projectFeet(d.pos) ?? d.pos; return !d.away || view.contains(p.x, p.y); }); // gone once off screen
  }

  /**
   * Aim help (combat blueprint §3): a new swing points straight at the best dog roughly in front (or, mid-combo, keeps
   * to the dog it's on), and you step in to close a short gap during the windup, so you snap onto the dog instead of missing it.
   */
  private aim(def: Swing, step: number) {
    const swing = { def, step, t: 0, hit: new Set<DogAI | SecretSpot | Acting>(), pull: 0, pulled: 0 };
    if (!(tuning.aimHelp > 0)) return swing;
    if (def.ball && this.iso) return swing; // Aim at release using current world feet.
    if (def.ball) {
      // A shot turns him toward the best dog roughly in front within the ball's range, and never steps him in.
      const s = this.active, live = this.brains.filter((d) => !d.out && this.seen(d));
      const target = live[pickTarget(s, this.facing, live.map((d) => d.sprite), { cone: tuning.aimCone, range: ICE.aim })];
      if (target) {
        // Lead it: aim where the dog will be when the ball gets there, so a dog crossing in front still gets hit.
        const v = (target.sprite.body as Phaser.Physics.Arcade.Body).velocity, t = Phaser.Math.Distance.BetweenPoints(s, target.sprite) / ICE.speed;
        (this.facing = toward(s, { x: target.sprite.x + v.x * t, y: target.sprite.y + v.y * t }, this.facing)), (this.dir = snapDir(this.dir, this.visualFacing));
      }
      return swing;
    }
    // Only dogs you could step in and reach (pull keeps 2 px to land inside), that you can see (not through walls).
    const s = this.playerFeet, reach = def.radius + BODY_PAD, help = { cone: tuning.aimCone, range: reach + Math.min(tuning.aimRange, tuning.aimPull - 2) };
    const far = (d: DogAI) => Phaser.Math.Distance.BetweenPoints(s, d.feet);
    const live = this.brains.filter((d) => !d.out && this.seen(d));
    // Mid-combo it keeps to its dog, but only while that dog is still in front: never spins you round onto one behind.
    const kept = step > 0 && this.aimed && live.includes(this.aimed) && inCone(s, this.facing, this.aimed.feet, help) ? this.aimed : undefined;
    const target = kept ?? live[pickTarget(s, this.facing, live.map((d) => d.feet), help)];
    this.aimed = target;
    if (!target) return swing;
    this.facing = toward(s, target.feet, this.facing);
    this.dir = snapDir(this.dir, this.visualFacing); // the body turns with the attack
    return { ...swing, pull: aimPull(far(target) - reach + 2, tuning.aimPull) }; // +2: land just inside
  }

  /** How fast swings play: faster in slow-mo, so the speedster's punches speed up with his legs (same damage per hit). */
  private swingRate() {
    return this.slowmo ? tuning.slowmoAttack : 1;
  }

  /** Whether nothing solid is between the active character and this dog: attacks and aim help don't go through walls. */
  private seen(d: DogAI) {
    if (this.isoNav) return this.isoNav.melee(this.playerFeet, d.feet);
    const a = this.active, b = d.sprite;
    return !this.wallSight || (lineOfSight(this.wallSight, a, b) && !this.trees.sightBlocks.some((r) => crossesRect(a, b, r)));
  }

  /**
   * Hit freeze: a few ms where nothing moves, so a hit lands with weight.
   * shortcut: pauses the whole physics world, not only the two involved; fine while fights are small.
   */
  private freeze(ms: number) {
    const world = this.physics.world;
    if (!world.isPaused) this.frozenAt = this.time.now;
    this.frozenUntil = Math.max(this.frozenUntil, this.time.now + ms);
    world.pause(); // update() resumes it
  }

  /** Christian's slow-mo starts: a beat of freeze, then the camera pushes in while the world winds down. */
  private startSlowmo() {
    this.slowmo = true;
    this.freeze(80);
    const cam = this.cameras.main;
    if (!this.tweens.isTweening(cam)) this.baseZoom = cam.zoom; // mid zoom-out, keep the old base so the zoom can't creep
    this.tweens.killTweensOf(cam);
    this.tweens.add({ targets: cam, zoom: this.baseZoom * SLOWMO.zoom, duration: 250, ease: 'Cubic.Out' });
    this.shockwave(this.active, 1);
    sfx(this, 'slowmo');
  }

  /** A shader ring from a character's chest; `size` 1 is the full slow-mo start, smaller for lesser moments. */
  private shockwave(s: CharSprite, size: number) {
    const actor = this.iso?.sprite ?? s;
    this.waveFrom = { x: actor.x, y: actor.y - 13, at: this.time.now, size };
  }

  /** Time snaps back (ran out, or swapped out): the camera snaps out with a shake. */
  private endSlowmo() {
    sfx(this, 'slowmo-end');
    this.slowmo = false;
    this.slowLook.endedAt = this.time.now;
    this.slow = 1;
    for (const a of this.party.abilities) a?.end();
    for (const d of this.brains) d.timeScale = 1;
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    this.tweens.add({ targets: cam, zoom: this.baseZoom, duration: 160, ease: 'Cubic.In' });
    this.shake(100, 0.004);
    this.shockwave(this.active, 0.6); // time snapping back: smaller and quicker
  }

  /** The nav grid dogs path on: walls, trunks, standing dogs and closed doors. Rebuilt when a door opens. */
  private buildNav() {
    const closed = this.doors.filter((d) => !d.open).map((d) => ({ x: d.x, y: d.y, width: d.w, height: d.h }));
    const nav = (this.nav = this.navGrid(this.mapSize.w, this.mapSize.h, [...this.trees.bodies, ...this.dogs.sprites.map((d) => d.body as Phaser.Physics.Arcade.Body), ...closed]));
    for (const d of this.brains) d.nav = nav;
  }

  /**
   * Puzzle actions (characters blueprint §3): interact at a puzzle. The member whose verb it is works it, standing still
   * for its WORK time (moving or a hit stops it); anyone else is told who to swap to.
   */
  private interact(pressed: boolean, move: Vec, dt: number) {
    if (pressed) this.controller.consume('interact');
    const s = this.playerFeet, w = this.work;
    if (w && (move.x || move.y || this.swing || this.minigun)) this.work = undefined; // walked off: start again next time
    else if (w && w.tick(dt)) (this.work = undefined), this.solvePuzzle(w.puzzle);
    if (!pressed || this.work || this.swing || this.runner) return;
    const p = puzzleAt(this.puzzles, s);
    if (!p) return this.useThing(s);
    const what = tryWork(p, this.party.active.verb);
    if (what === 'work') return void ((this.work = new Work(p)), sfx(this, 'work'));
    const who = this.party.members.find((m) => m.verb === p.verb);
    const at = this.iso?.projectFeet(p) ?? p;
    this.note(at.x, at.y - 30, who ? `${who.name}'s job` : 'Nobody can yet', VERB_COLOR[p.verb]);
  }

  /** A puzzle is done: its door opens (a gate slides away, water freezes over), and dogs can path through. */
  private solvePuzzle(p: Puzzle) {
    const opened = solve(p, this.doors);
    sfx(this, 'solved');
    const at = this.iso?.projectFeet(p) ?? p;
    this.note(at.x, at.y - 30, { hack: 'Hacked', repair: 'Repaired', freeze: 'Frozen', speed: 'Done' }[p.verb], VERB_COLOR[p.verb]);
    this.shockwave(this.active, 0.25);
    this.openDoors(opened);
    this.startScenes('solved', p.id);
    this.arrivals?.after(p.id);
  }

  /** These doors just opened: the way is free, and it shows. */
  private openDoors(opened: Door[]) {
    for (const door of opened) {
      const g = this.puzzleFx.get(door.id)!;
      if (door.look === 'gate') this.tweens.add({ targets: g, alpha: 0, duration: 400, ease: 'Cubic.In' }); // shuts off
      if (this.iso) {
        syncGate(this.iso.grid, door);
        if (door.look === 'water') this.tweens.add({ targets: g.setAlpha(0), alpha: 1, duration: 500 }); // freezes over
      } else this.doorBodies.get(door.id)!.enable = false;
    }
    if (opened.length && !this.iso) this.buildNav();
  }

  /**
   * Jonas' ice reaching a freeze puzzle freezes it, from range. Top-down, ice balls fly about 8 px over the ground;
   * isometric, `at` is the spot under them.
   */
  private iceOnPuzzle(at: Vec, reach = PUZZLE_REACH / 2) {
    const lift = this.iso ? 0 : 8;
    for (const p of this.puzzles) if (!p.done && p.verb === 'freeze' && Math.hypot(p.x - at.x, p.y - lift - at.y) <= reach) this.solvePuzzle(p);
  }

  /** A short note rising over a spot and fading. */
  private note(x: number, y: number, str: string, color: number) {
    const n = note(this, x, y, str, color).setDepth(DEPTH.ui); // outlined, so it reads on sand and fences
    this.tweens.add({ targets: n, y: n.y - 12, alpha: 0, delay: 600, duration: 400, onComplete: () => n.destroy() });
  }

  /** Only assist shots with a clear trajectory to the target's chest. */
  private rangedTarget(range: number) {
    const iso = this.iso;
    if (!iso || !tuning.aimHelp) return;
    const p = this.playerFeet;
    const live = this.brains.filter(d => !d.out && Phaser.Math.Distance.BetweenPoints(p, d.feet) <= range && clearRay(iso, p, chestZ(iso, p), d.feet));
    return live[pickTarget(p, this.facing, live.map(d => d.feet), { cone: tuning.aimCone, range })];
  }

  private isoIce(big: boolean) {
    const p = this.playerFeet, target = this.rangedTarget(big ? ICE.bigRange : ICE.aim);
    let aim: Vec | undefined;
    if (target) {
      const v = target.sprite.body.velocity, q = target.feet;
      const t = Math.hypot(q.x - p.x, q.y - p.y) / (big ? ICE.bigSpeed : ICE.speed);
      const lead = { x: q.x + v.x * t, y: q.y + v.y * t };
      aim = this.isoNav!.clear(q, lead) && clearRay(this.iso!, p, chestZ(this.iso!, p), lead) ? lead : q;
      this.facing = toward(p, aim, this.facing);
      this.dir = snapDir(this.dir, worldToScreenDir(this.facing));
    }
    return elevate(this.iso!, iceBall(p, this.facing, big), aim);
  }

  private shotPoint(shot: Shot): Vec {
    return this.iso ? this.iso.projectFeet(shot.pos, shot.flight!.z) : shot.pos;
  }

  private get visualFacing() {
    return this.iso ? worldToScreenDir(this.facing) : this.facing;
  }

  private gunHand() {
    const s = this.iso?.sprite ?? this.active, f = this.visualFacing;
    return { x: s.x + f.x * 3, y: s.y - 8 + f.y * 2 };
  }

  private muzzle() {
    const h = this.gunHand(), f = this.visualFacing;
    return { x: h.x + f.x * 9, y: h.y + f.y * 5 };
  }

  /** Kristian's mini-gun: spins up, then sprays scrap along his facing, bending toward a dog roughly in front. */
  private fireMinigun(dt: number) {
    const gun = this.minigun;
    if (!gun) return;
    const n = gun.tick(dt);
    if (!n) return;
    if (this.iso) {
      const p = this.playerFeet, target = this.rangedTarget(MINIGUN.aim)?.feet;
      const dir = target ? toward(p, target, this.facing) : this.facing;
      for (let i = 0; i < n; i++) this.shots.push(elevate(this.iso, scrapShot(p, dir, Math.random()), target));
    } else {
      const s = this.active, live = this.brains.filter((d) => !d.out && this.seen(d));
      const target = tuning.aimHelp > 0 ? live[pickTarget(s, this.facing, live.map((d) => d.sprite), { cone: tuning.aimCone, range: MINIGUN.aim })] : undefined;
      const dir = target ? toward(this.muzzle(), { x: target.sprite.x, y: target.sprite.y - 8 }, this.facing) : this.facing;
      for (let i = 0; i < n; i++) this.shots.push(scrapShot(this.muzzle(), dir, Math.random()));
    }
    this.chip(this.muzzle(), { x: -this.facing.y, y: this.facing.x }, 1, 0.3, 50, 260, 0xc8a060); // a spent casing
    if (Math.floor(gun.t * MINIGUN.rate) % 3 === 0) sfx(this, 'minigun');
  }

  /** The mini-gun in his hands while it runs: a steel barrel block, spinning bands, and a muzzle flash once it fires. */
  private drawMinigun(s: Phaser.GameObjects.Sprite) {
    const gun = this.minigun;
    this.gunFx.clear();
    if (!gun) return;
    // Its own layer, just behind him when he aims up (his body hides the gun) and in front otherwise.
    const f = this.visualFacing, g = this.gunFx.setDepth(s.depth + (f.y < 0 ? -1 : 1) * (this.iso ? 1e-7 : 0.1)), hand = this.gunHand(), m = this.muzzle();
    g.lineStyle(4, 0x241520).lineBetween(hand.x, hand.y, m.x, m.y);
    g.lineStyle(2, MINIGUN.steel).lineBetween(hand.x, hand.y, m.x, m.y);
    const spin = Math.floor(gun.t * (gun.spinning ? 20 + 60 * (gun.t / MINIGUN.spinUp) : 80)) % 3; // the bands race faster as it spins up
    for (let i = 0; i < 3; i++) {
      const k = (i + spin / 3) / 3;
      g.fillStyle(0xd8dee8).fillRect(Math.round(hand.x + (m.x - hand.x) * k), Math.round(hand.y + (m.y - hand.y) * k), 1, 1);
    }
    if (gun.spinning || Math.floor(this.time.now / 40) % 2) return;
    const a = Math.atan2(f.y, f.x);
    g.fillStyle(MINIGUN.glow, 0.7).fillCircle(m.x + f.x * 2, m.y + f.y * 2, 3);
    for (const d of [-0.5, 0, 0.5]) g.fillStyle(MINIGUN.core).fillRect(Math.round(m.x + Math.cos(a + d) * 4), Math.round(m.y + Math.sin(a + d) * 4), 1, 1);
  }

  /**
   * Puzzles and doors, placeholders drawn in code until there's art: a terminal (hack), a broken machine (repair), a
   * coolant valve (freeze) and a switch (speed), each blinking in its verb's colour until done, then a calm green.
   * Gates are dark posts with glowing bars; water ripples, then freezes over pale. The interact key shows over a puzzle
   * the active member can work, with a bar while it's worked.
   */
  private drawPuzzles(s: Vec) {
    const now = this.time.now, blink = Math.floor(now / 400) % 2 === 0, done = 0x9bd36a;
    for (const d of this.doors) {
      const g = this.puzzleFx.get(d.id)!.clear().setDepth(DEPTH.actors + d.y + d.h);
      if (this.iso) {
        const p = this.iso.projectFeet({ x: d.x + d.w / 2, y: d.y + d.h / 2 });
        if (d.look === 'water') {
          g.setDepth(this.iso.floorDepth(d.x / TILE, d.y / TILE));
          drawCrossing(g, p, d.open, now);
          continue;
        }
        if (d.open && g.alpha === 0) continue;
        g.setDepth(p.depth + 1e-6);
        const turn = (d as { flip?: boolean }).flip ? -1 : 1, bar = VERB_COLOR[this.puzzles.find((q) => q.opens.includes(d.id))?.verb ?? 'hack'];
        for (const k of [-8, 8]) g.fillStyle(0x241520).fillRect(p.x + k - 2, p.y - turn * k / 2 - 19, 4, 20);
        for (const h of [6, 13]) g.lineStyle(2, bar, blink ? 1 : 0.7).lineBetween(p.x - 8, p.y + turn * 4 - h, p.x + 8, p.y - turn * 4 - h);
        continue;
      }
      if (d.look === 'gate') {
        if (d.open && g.alpha === 0) continue;
        g.fillStyle(0x1d1a24).fillRect(d.x, d.y, d.w, d.h);
        for (let x = d.x + 2; x < d.x + d.w - 1; x += 4) g.fillStyle(0x3a3340).fillRect(x, d.y + 1, 2, d.h - 2);
        const c = VERB_COLOR[this.puzzles.find((p) => p.opens.includes(d.id))?.verb ?? 'hack'];
        for (let y = d.y + 4; y < d.y + d.h - 2; y += 8) g.fillStyle(c, d.open ? 0.3 : 0.6 + 0.3 * Math.sin(now / 200 + y)).fillRect(d.x + 1, y, d.w - 2, 1);
        continue;
      }
      g.setDepth(DEPTH.Decor + 1); // water lies on the ground, under everyone
      if (d.open) {
        g.fillStyle(0xd6f3ff).fillRect(d.x, d.y, d.w, d.h).lineStyle(1, 0x9fd8f0);
        for (let i = 0; i < 4; i++) g.lineBetween(d.x + (i * 9) % d.w, d.y + (i * 13) % d.h, d.x + ((i * 9 + 7) % d.w), d.y + ((i * 13 + 6) % d.h)); // cracks
        continue;
      }
      g.fillStyle(0x2f6fb0).fillRect(d.x, d.y, d.w, d.h);
      for (let y = d.y + 3; y < d.y + d.h; y += 6)
        for (let x = d.x + ((y / 6) % 2) * 4; x < d.x + d.w - 3; x += 8) g.fillStyle(0x7fc4ee, 0.6).fillRect(Math.round(x + 2 * Math.sin(now / 500 + y)), y, 3, 1);
    }
    let shown = false;
    for (const p of this.puzzles) {
      const at = this.iso?.projectFeet(p);
      const g = this.puzzleFx.get(p.id)!.clear().setDepth(at?.depth ?? DEPTH.actors + p.y), c = VERB_COLOR[p.verb], x = at?.x ?? Math.round(p.x), y = at?.y ?? Math.round(p.y);
      const light = p.done ? done : blink ? c : 0x3a3340;
      g.fillStyle(0x000000, 0.25).fillEllipse(x, y, 14, 4);
      if (p.verb === 'hack') {
        g.fillStyle(0x1d1a24).fillRect(x - 6, y - 14, 12, 14).fillStyle(0x2a3140).fillRect(x - 5, y - 13, 10, 12);
        g.fillStyle(p.done ? done : c, p.done ? 0.9 : 0.6 + 0.4 * Math.sin(now / 150)).fillRect(x - 4, y - 12, 8, 5); // the screen
        for (let i = 0; i < 3; i++) g.fillStyle(0x6b7a90).fillRect(x - 4 + i * 3, y - 5, 2, 1); // keys
      } else if (p.verb === 'repair') {
        g.fillStyle(0x1d1a24).fillRect(x - 7, y - 11, 14, 11).fillStyle(0x6b4a3a).fillRect(x - 6, y - 10, 12, 9);
        g.fillStyle(0x3a3340).fillCircle(x - 1, y - 6, 3).fillStyle(0x8a93a3).fillRect(x - 2, y - 7, 2, 2); // a cog
        g.fillStyle(light).fillRect(x + 3, y - 9, 2, 2);
        if (!p.done && Math.random() < 0.06) this.chip({ x: x + 4, y: y - 10 }, { x: 0, y: -1 }, 2, 1, 40, 150, 0xffe9a0); // sparks off it
      } else if (p.verb === 'freeze') {
        g.fillStyle(0x1d1a24).fillRect(x - 2, y - 12, 4, 12).fillRect(x - 6, y - 12, 12, 3);
        g.fillStyle(0x8a93a3).fillRect(x - 1, y - 11, 2, 11).fillRect(x - 5, y - 11, 10, 1);
        g.fillStyle(p.done ? 0xd6f3ff : light).fillCircle(x, y - 14, 2); // the valve: blinking hot, frosted once done
      } else {
        g.fillStyle(0x1d1a24).fillRect(x - 3, y - 8, 6, 8).fillStyle(light).fillRect(x - 2, y - 7, 4, 3);
      }
      const near = !p.done && Math.hypot(p.x - s.x, p.y - s.y) <= PUZZLE_REACH;
      if (this.work?.puzzle === p) {
        const w = 14, k = this.work.fraction;
        g.fillStyle(0x241520).fillRect(x - w / 2 - 1, y - 22, w + 2, 4).fillStyle(c).fillRect(x - w / 2, y - 21, Math.round(w * k), 2);
      } else if (near && !shown && !this.runner && (this.iso || this.party.active.verb === p.verb)) {
        shown = true;
        this.prompt.setText(this.party.active.verb !== p.verb ? this.party.members.find((m) => m.verb === p.verb)!.name : lastDevice.pad ? 'B' : 'F').setTint(c).setPosition(x, y - 24 + (blink ? 0 : -1)).setVisible(true);
      }
    }
    const way = this.iso && !this.runner && !this.going && this.wayThrough();
    if (this.iso && way && !(way.out && shown)) {
      const door = this.iso.projectFeet(way.at);
      this.prompt.setText(`${lastDevice.pad ? 'B' : 'F'} ${way.out ? 'GO OUT' : 'ENTER'}`).setTint(0xffdf8b)
        .setPosition(door.x, door.y - 38).setVisible(true);
      shown = true;
    }
    const thing = !shown && this.iso && !this.runner && this.actions && this.usable(s);
    if (thing) {
      const a = flora(thing.kind), at = this.iso!.projectFeet(this.actions!.foot(thing));
      this.prompt.setText(`${lastDevice.pad ? 'B' : 'F'} ${this.actions!.can(thing)!.does === 'read' ? 'READ' : 'OPEN'}`).setTint(0xffdf8b)
        .setPosition(at.x, at.y - Math.min(56, -boxOf(framed(a, thing.t.flip), thing.t.turn)[1]) - 10 + (blink ? 0 : -1)).setVisible(true);
      shown = true;
    }
    if (!shown || this.work) this.prompt.setVisible(false);
  }

  /** Dev spawn: the next breed, on the first free spot about 4 tiles from you. */
  private spawnDog() {
    const kind = DOG_KINDS[this.spawned++ % DOG_KINDS.length], breed = BREEDS[kind];
    const s = this.active, bounds = this.physics.world.bounds;
    // Each spawn starts the search one step further round, so several dogs don't land in a pile.
    const at = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i + this.spawned * 3) * Math.PI / 4).map((a) => ({ x: s.x + Math.cos(a) * 64, y: s.y + Math.sin(a) * 64 }))
      .find((p) => bounds.contains(p.x, p.y) && rectFree({ x: p.x - 6, y: p.y - 6, w: 12, h: 6 }, this.solid));
    if (!at) return this.flash(s, 0xff4040); // boxed in: nowhere to put one
    const d = new DogAI(this, kind, breed, at.x, at.y);
    Object.assign(d, { nav: this.nav, sight: this.sight });
    this.pack.push(d.sprite);
    this.brains.push(d);
  }

  private trySwap(action: SwapAction) {
    const from = this.active;
    const feet = this.iso ? { x: from.body.center.x, y: from.body.bottom } : from;
    const result = this.party.trySwap(this.party.targetFor(action), (def) => this.fits(def, feet.x, feet.y));
    // A press that lands on the cooldown stays buffered, so pressing just before it ends still swaps.
    if (result !== 'cooldown') this.controller.consume(action);
    if (result === 'no-room' || result === 'downed') this.flash(from, 0xff4040);
    if (result === 'ok') this.swapIn(from);
  }

  /**
   * A tile grid of `base` tiles plus any tile one of `bodies` touches: what dogs path around (trunks, standing dogs) or
   * can't see through (sight blockers).
   * shortcut: built once, so it doesn't know about things that move or appear later; rebuild it when they exist.
   */
  private navGrid(w: number, h: number, bodies: { x: number; y: number; width: number; height: number }[], base: SolidAt = this.solid): SolidAt {
    const blocked = new Uint8Array(w * h);
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) blocked[ty * w + tx] = base(tx, ty) ? 1 : 0;
    for (const b of bodies)
      for (let ty = toTile(b.y); ty <= toTile(b.y + b.height - 0.001); ty++)
        for (let tx = toTile(b.x); tx <= toTile(b.x + b.width - 0.001); tx++) if (tx >= 0 && ty >= 0 && tx < w && ty < h) blocked[ty * w + tx] = 1;
    return (tx, ty) => tx < 0 || ty < 0 || tx >= w || ty >= h || blocked[ty * w + tx] === 1;
  }

  /** The party already switched members: put the new one where `from` stood. */
  private swapIn(from: CharSprite) {
    sfx(this, 'swap');
    const to = this.active;
    const { x: vx, y: vy } = from.body.velocity;
    this.swing = undefined; // swapping cancels whatever the old one was doing
    this.guard.drop();
    this.guardT = undefined;
    this.minigun = undefined;
    this.work = undefined;
    this.charge = 0;
    this.deflectT = 0;
    if (this.slowmo) this.endSlowmo(); // slow-mo is Christian's alone
    for (const a of this.party.abilities) a?.end(); // and the drone Marcus'
    this.combo = { step: -1, since: 0 };
    const feet = this.iso ? { x: from.body.center.x, y: from.body.bottom } : from;
    offStage(from);
    onStage(to, feet.x, feet.y);
    if (this.iso) {
      // enableBody resets to the texture corner. Apply the smaller foot offset
      // immediately so this frame's projection and any catch-up steps use it.
      to.body.updateFromGameObject();
      to.body.prevFrame.copy(to.body.position);
      to.setVisible(false);
      this.iso.setCharacter(characterTexture(this.party.active));
    }
    to.body.setVelocity(vx, vy);
    if (!this.iso) this.rig.follow(to);
    this.flash(to, 0xffffff);
  }

  /** Whether `def`'s feet hitbox has room with its feet at (x, y). */
  private fits(def: CharacterDef, x: number, y: number) {
    if (this.iso) return fitsFeet(this.iso.grid, { x, y }, def.body, this.iso.trunks);
    const r = { x: x - def.body.w / 2, y: y - def.body.h, w: def.body.w, h: def.body.h };
    const w = this.physics.world.bounds;
    return r.x >= w.x && r.x + r.w <= w.right && r.y >= w.y && r.y + r.h <= w.bottom && rectFree(r, this.solid);
  }

  /** Dev shooting dogs (G), and every shot's flight: into Marcus' guard, into him, or back into the dogs. */
  private flyShots(dt: number) {
    const s = this.playerFeet, chest = this.iso ? s : { x: s.x, y: s.y - 10 };
    if (this.shooting)
      for (const d of this.brains) {
        if (d.out || d.frozen || !d.seesTarget) continue;
        if (this.iso) {
          const p = this.iso.projectFeet(d.feet);
          if (!this.cameras.main.worldView.contains(p.x, p.y)) continue;
        }
        const t = (this.reload.get(d) ?? SHOT.every * Math.random()) - dt * this.slow; // the first shot comes at a random moment, so a pack doesn't fire as one
        this.reload.set(d, t > 0 ? t : SHOT.every);
        if (t <= 0 && Phaser.Math.Distance.BetweenPoints(d.feet, s) > SHOT.minRange) {
          if (this.iso) this.shots.push(elevate(this.iso, fire(d.feet, chest, d), chest));
          else this.shots.push(fire({ x: d.sprite.x, y: d.sprite.y - 8 }, chest, d));
          sfx(this, 'shot');
        }
      }
    const near = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y) <= SHOT.radius;
    this.shots = this.shots.filter((shot) => {
      shot.t += dt * this.slow;
      let dog: DogAI | undefined;
      if (this.iso) {
        const live = shot.back ? this.brains.filter(d => !d.out) : [];
        const result = shot.t > (shot.life ?? SHOT.life) ? 'wall' :
          advanceShot(this.iso, shot, dt * this.slow, shot.back ? live.map(d => d.feet) : [chest], this.iso.water?.ice);
        if (shot.ice) this.iceOnPuzzle(shot.pos);
        if (result === 'flying') return true;
        const at = this.shotPoint(shot);
        const wall = (result === 'bounce' || result === 'wall') && shot.back ? this.secrets?.wallBeside(shot.pos) : undefined;
        if (wall) this.strikeWall(wall, shot.ice ? ICE.damage : shot.damage ?? SHOT.backDamage);
        const thing = (result === 'bounce' || result === 'wall') && shot.back ? this.actions?.at(shot.pos, ['break'], 3) : undefined;
        if (thing) this.strikeThing(thing, shot.ice ? ICE.damage : shot.damage ?? SHOT.backDamage);
        if (result === 'bounce') {
          this.chip(at, worldToScreenDir(shot.vel), 3, 0.8, 40, 110);
          return true;
        }
        if (result === 'wall') {
          if (shot.ice === 'big') this.burst(shot);
          else if (shot.ice) this.melt(at);
          else if (shot.scrap) this.chip(at, worldToScreenDir(shot.vel), 2, 0.6, 40, 90, MINIGUN.core);
          return false;
        }
        dog = live[result];
      } else {
        if (shot.ice === 'ball') {
          // Ice balls bounce off walls and trunks, losing a little speed each time, and shatter on one bounce too many.
          if (bounceMove(shot, dt * this.slow, (x, y) => this.blocked(x, y))) {
            if (++shot.bounces! > ICE.bounces) return this.chip(shot.pos, shot.vel, 6, Math.PI, 45, 160), false; // shatters
            (shot.vel.x *= ICE.keep), (shot.vel.y *= ICE.keep);
            this.chip(shot.pos, shot.vel, 3, 0.8, 40, 110);
          }
        } else (shot.pos.x += shot.vel.x * dt * this.slow), (shot.pos.y += shot.vel.y * dt * this.slow);
        if (shot.ice) this.iceOnPuzzle(shot.pos);
        if (shot.t > (shot.life ?? SHOT.life) || this.blocked(shot.pos.x, shot.pos.y)) {
          if (shot.ice === 'big') this.burst(shot); // the big ball bursts wherever it ends
          if (shot.scrap && shot.t <= shot.life!) this.chip(shot.pos, { x: -shot.vel.x, y: -shot.vel.y }, 2, 0.6, 40, 90, MINIGUN.core); // a ricochet off the wall
          if (shot.ice === 'ball') this.melt(shot.pos);
          return false; // fizzles, or hits a wall
        }
        if (shot.back) dog = this.brains.find(d => !d.out && near(shot.pos, { x: d.sprite.x, y: d.sprite.y - 8 }));
        else if (!near(shot.pos, chest)) return true;
      }
      const impact = this.shotPoint(shot);
      if (shot.back) {
        const d = dog;
        if (!d) return true;
        if (shot.ice === 'big') return this.burst(shot), false;
        const k = (shot.ice ? 80 : shot.scrap ? MINIGUN.push : 60) / Math.hypot(shot.vel.x, shot.vel.y);
        if (shot.ice) this.freeze(20); // a small pop per hit, short enough that a stream doesn't stutter
        if (d.takeHit((shot.ice ? ICE.damage : shot.damage ?? SHOT.backDamage) * this.might, { x: shot.vel.x * k, y: shot.vel.y * k })) sfx(this, 'hit');
        if (shot.scrap) return this.sparks.push({ x: impact.x, y: impact.y, at: this.time.now, big: false }), false;
        if (shot.ice) d.chill(ICE.chill * (this.inDeep(d.feet) ? ICE.deepChill : 1), ICE.slow);
        if (shot.ice) this.chip(impact, this.iso ? worldToScreenDir(shot.vel) : shot.vel, 6, Math.PI / 3, 60, 150); // ice shards thrown on through the dog
        else this.sparks.push({ x: impact.x, y: impact.y, at: this.time.now, big: true });
        return false;
      }
      // Mid spin, every shot that reaches him is knocked away, from any side.
      const sw = this.swing, spinning = !!sw && sw.def.arc >= 360 && swingPhase(sw.def, sw.t) === 'active';
      const what = spinning ? 'deflect' : onGuard(shot, this.facing, this.guard.meetT, this.party.stamina[this.party.activeIndex], SHOT.blockShot);
      if (what === 'hit') {
        const l = Math.hypot(shot.vel.x, shot.vel.y) / 80;
        this.hit({ x: shot.vel.x / l, y: shot.vel.y / l }, SHOT.damage);
        return false;
      }
      this.sparks.push({ x: impact.x, y: impact.y, at: this.time.now, big: what === 'deflect' });
      if (what === 'block') return void sfx(this, 'block'), false;
      // Deflect: back at the dog that fired it, or the nearest one if it's gone, with a beat of freeze so it feels earned.
      const from = shot.from instanceof DogAI && !shot.from.out ? shot.from : this.brains.filter((d) => !d.out)
        .sort((a, b) => Phaser.Math.Distance.BetweenPoints(a.sprite, shot.pos) - Phaser.Math.Distance.BetweenPoints(b.sprite, shot.pos))[0];
      if (this.iso) {
        sendBack(shot, from?.feet);
        elevate(this.iso, shot, from?.feet);
      } else sendBack(shot, from && { x: from.sprite.x, y: from.sprite.y - 8 });
      if (!spinning) this.deflectT = DEFLECT_ANIM;
      this.freeze(60);
      sfx(this, 'deflect');
      return true;
    });
  }

  /**
   * Whether a shot flying at (x, y) is in a wall or a tree trunk. Shots fly about 8 px over their ground spot. Trunks count
   * TRUNK_PAD px fatter than their bodies, which are only the narrow foot of the trunk you see.
   */
  private blocked(x: number, y: number) {
    const gy = y + 8, p = TRUNK_PAD;
    return this.solid(toTile(x), toTile(gy)) || this.trees.bodies.some((b) => x >= b.x - p && x <= b.right + p && gy >= b.y - p && gy <= b.bottom + p)
      || this.doors.some((d) => !d.open && d.look === 'gate' && x >= d.x && x <= d.x + d.w && gy >= d.y && gy <= d.y + d.h); // shots fly over water
  }

  /** Throws `n` 1 px ice chips from `at` along `dir`, spread ± `spread` rad, at about `speed` px/s, lasting `life` ms. */
  private chip(at: Vec, dir: Vec, n: number, spread: number, speed: number, life: number, color?: number) {
    const a0 = Math.atan2(dir.y, dir.x);
    for (let i = 0; i < n; i++) {
      const a = a0 + (n > 1 ? (i / (n - 1) - 0.5) * 2 * spread : 0), v = speed * (0.6 + 0.4 * Math.random());
      this.chips.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: this.time.now, life, c: color ?? (i % 2 ? ICE.glow : ICE.core) });
    }
  }

  /** An ice ball melting away: a small ring of pale specks. */
  private melt(at: Vec) {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.chips.push({ x: at.x, y: at.y, vx: x * 30, vy: y * 20, at: this.time.now, life: 90, c: ICE.core });
  }

  /** Where Jonas' ball leaves his stick: a little ahead of him, at knee height. */
  private stick() {
    const s = this.iso?.sprite ?? this.active, f = this.visualFacing;
    return { x: s.x + f.x * 7, y: s.y - 6 + f.y * 4 };
  }

  /** In deep snow Jonas' ice does more. */
  private inDeep(p: Vec) { return (this.deepSnow?.deep(p) ?? 0) > 0.9; }

  /** Jonas' deep freeze bursts: every dog round `at` freezes solid. */
  private burst(shot: Shot) {
    const at = this.shotPoint(shot), snow = this.iso?.snow, reach = ICE.burst * (this.inDeep(shot.pos) ? ICE.deepBurst : snow?.lies(shot.pos) ? ICE.snowBurst : 1);
    if (this.iso) {
      // The burst sheds one visible shard. Only its landing disturbs the pool.
      if(shot.flight && shot.flight.z>surfaceZ(this.iso.grid,shot.pos.x,shot.pos.y)+1)
        this.iso.water?.ice(shot.pos,shot.flight.z);
      snow?.freeze(shot.pos, reach);
      const again = this.ice?.mend(shot.pos, reach);
      if (again?.length && this.iso instanceof PainterlyView) this.iso.thaw(again);
      for (const d of this.brains) {
        const p = d.feet, z = shot.flight!.z;
        if (!d.out && Math.hypot(p.x - shot.pos.x, p.y - shot.pos.y, chestZ(this.iso, p) - z) <= reach + BODY_PAD &&
          clearRay(this.iso, shot.pos, z, p)) d.freeze(ICE.freeze);
      }
    } else for (const d of this.brains) if (!d.out && Math.hypot(d.sprite.x - at.x, d.sprite.y - 8 - at.y) <= ICE.burst + BODY_PAD) d.freeze(ICE.freeze);
    this.iceOnPuzzle(this.iso ? shot.pos : at, reach + PUZZLE_REACH);
    this.bursts.push({ x: at.x, y: at.y, at: this.time.now, r: reach });
    this.shake(120, 0.005);
    sfx(this, 'freeze');
  }

  private drawShots() {
    const g = this.shotFx.clear(), s = this.iso?.sprite ?? this.active;
    // The spin slash is charged: a pulsing blue ring round his feet says letting go will spin.
    if (this.charge >= BLADE.spinHold && !this.swing)
      for (const [w, a] of [[3, 0.25], [1, 0.8]] as const) g.lineStyle(w, 0x6fa8ff, a * (0.7 + 0.3 * Math.sin(this.time.now / 60))).strokeEllipse(s.x, s.y - 1, 26, 10);
    // Freeze bursts: a ring of frost growing to the burst's size and fading.
    this.bursts = this.bursts.filter((b) => this.time.now - b.at < BURST);
    for (const b of this.bursts) {
      const p = (this.time.now - b.at) / BURST, r = (b.r + BODY_PAD) * (0.3 + 0.7 * p);
      g.fillStyle(ICE.glow, 0.25 * (1 - p)).fillEllipse(b.x, b.y + 6, r * 2, r);
      g.lineStyle(2, ICE.core, 1 - p).strokeEllipse(b.x, b.y + 6, r * 2, r);
    }
    // Each airborne object sorts independently against cliff faces and tree canopies.
    for (const layer of this.flightLayers) layer.clear();
    let index = 0;
    for (const shot of this.shots) {
      const { back, ice, scrap } = shot;
      const projected = this.iso?.projectFeet(shot.pos, shot.flight!.z);
      const pos = projected ?? shot.pos;
      const vel = this.iso ? worldToScreenDir(shot.vel) : shot.vel;
      if (shot.flight) vel.y -= shot.flight.vz;
      const g = projected ? (this.flightLayers[index] ??= this.add.graphics()).setDepth(projected.depth) : this.shotFx;
      index++;
      if (scrap) {
        // A short hot tracer with a red glow: Kristian's, not Marcus' blue.
        const l = Math.hypot(vel.x, vel.y) || 1, tail = { x: pos.x - (vel.x / l) * 5, y: pos.y - (vel.y / l) * 5 };
        g.lineStyle(3, MINIGUN.glow, 0.45).lineBetween(tail.x, tail.y, pos.x, pos.y).lineStyle(1, MINIGUN.core).lineBetween(tail.x, tail.y, pos.x, pos.y);
        continue;
      }
      if (ice) {
        // A round ice ball: a shadow on the ground under it, a short fading trail, a dark rim so it reads on sand and grass,
        // solid ice and a white glint.
        const r = ice === 'big' ? 4 : 2, l = Math.hypot(vel.x, vel.y) || 1;
        const shadow = this.iso?.projectFeet(shot.pos) ?? { x: pos.x, y: pos.y + 8 };
        g.fillStyle(0x1a1c24, 0.35).fillEllipse(shadow.x, shadow.y, r * 2 + 1, Math.max(1, r / 2) + 1);
        for (let i = 1; i <= 3; i++) {
          const d = (r + 1) * i + 1, w = i === 1 ? 2 : 1;
          g.fillStyle(i === 3 ? 0x3b78c4 : ICE.glow, 0.8 - i * 0.2).fillRect(Math.round(pos.x - (vel.x / l) * d - w / 2), Math.round(pos.y - (vel.y / l) * d - w / 2), w, w);
        }
        g.fillStyle(0x1c3a6e).fillCircle(pos.x, pos.y, r + 1).fillStyle(ICE.glow).fillCircle(pos.x, pos.y, r);
        g.fillStyle(ICE.core).fillRect(Math.round(pos.x - r / 2), Math.round(pos.y - r / 2), Math.max(1, r / 2), Math.max(1, r / 2));
        continue;
      }
      const l = Math.hypot(vel.x, vel.y), tail = { x: pos.x - (vel.x / l) * 6, y: pos.y - (vel.y / l) * 6 };
      // A short glowing bolt: red from the dogs, Marcus' blue once sent back.
      for (const [w, c, a] of [[5, back ? 0x2a63ff : 0xb4202a, 0.35], [3, back ? 0x6fa8ff : 0xff4a3a, 0.8], [1, 0xfff4f0, 1]] as const)
        g.lineStyle(w, c, a).lineBetween(tail.x, tail.y, pos.x, pos.y);
    }
  }

  /** A dog's attack reached the active character (collision blueprint §7): damage, knockback, flash, maybe going down. */
  private hit(push: Vec, damage: number) {
    // A bite from the front into Marcus' guard only shoves him back a little.
    if (this.guardT !== undefined && onGuard({ vel: push }, this.facing, Infinity, this.party.stamina[this.party.activeIndex], SHOT.blockBite) === 'block') {
      this.knock = { x: push.x * 0.4, y: push.y * 0.4 };
      this.hurt = HURT * 0.5;
      this.sparks.push({ x: (this.iso?.sprite ?? this.active).x + this.visualFacing.x * 6, y: (this.iso?.sprite ?? this.active).y - 10 + this.visualFacing.y * 4, at: this.time.now, big: false });
      return void sfx(this, 'block');
    }
    const i = this.party.activeIndex, health = this.party.health[i];
    if (!health.take(damage, tuning.iframes)) return; // invincible: no push either
    sfx(this, 'hurt');
    this.freeze(tuning.hitstop);
    this.swing = undefined; // a hit interrupts your attack, and its combo
    this.work = undefined; // and a puzzle action
    this.combo = { step: -1, since: 0 };
    this.hurt = HURT;
    this.knock = push;
    this.flash(this.active, 0xb4443a);
    if (!health.down) return;
    // Down: forced swap to the next one standing, ignoring the cooldown (players blueprint §2). Nobody left: start over.
    const from = this.active;
    this.hurt = 0;
    if (this.party.forceSwap()) return this.swapIn(from);
    // All four down: the squad down screen, which restarts from the last checkpoint (or the start). Dogs come back too (game flow blueprint §4).
    offStage(from);
    this.time.delayedCall(800, () => (this.scene.pause(), this.scene.pause('hud'), this.scene.launch('down'))); // a beat to see it happen
  }

  /** Flags for checkpoints (grey, gold once reached) and a glowing frame round the exit. Placeholders until there's art. */
  private drawZones() {
    this.flags.clear();
    for (const z of this.zones) {
      if (this.iso) {
        const p = this.iso.projectFeet({ x: z.x + z.w / 2, y: z.y + z.h / 2 });
        this.spots.set(z.id, p);
        if (z.kind === 'Checkpoint') {
          const flag = this.add.graphics().setPosition(p.x + 8, p.y).setDepth(p.depth);
          this.flags.set(z.id, flag);
          this.drawFlag(flag, this.reached.has(z.id));
        } else if (z.kind === 'LevelExit') {
          const g = this.add.graphics().setDepth(p.depth - 1e-7);
          const points = [[0,-8],[16,0],[0,8],[-16,0]].map(([x,y]) => new Phaser.Math.Vector2(p.x+x,p.y+y));
          g.lineStyle(3, 0x241520).strokePoints(points, true).lineStyle(1, SLOWMO.gold).strokePoints(points, true);
          text(this, p.x, p.y - 14, 'Exit', { color: SLOWMO.gold }).setDepth(p.depth);
        }
        continue;
      }
      const foot = z.y + z.h, g = this.add.graphics().setDepth(DEPTH.actors + foot);
      if (z.kind === 'Checkpoint') {
        this.flags.set(z.id, g.setPosition(z.x + z.w - 2, foot)); // at the side, so whoever stands in it doesn't hide it
        this.drawFlag(g, this.reached.has(z.id));
      } else if (z.kind === 'LevelExit') {
        // A dark edge round the gold, so it reads on light sand as well as grass.
        g.lineStyle(3, 0x3a3340).strokeRect(z.x + 0.5, z.y + 0.5, z.w - 1, z.h - 1).lineStyle(1, SLOWMO.gold).strokeRect(z.x + 0.5, z.y + 0.5, z.w - 1, z.h - 1);
        this.tweens.add({ targets: g, alpha: 0.6, duration: 600, yoyo: true, repeat: -1 });
        text(this, z.x + z.w / 2, z.y + z.h / 2, 'Exit', { color: SLOWMO.gold }).setDepth(DEPTH.actors + foot);
      }
    }
  }

  /** A 24 px pole with an outlined pennant: red until reached, gold after. */
  private drawFlag(g: Phaser.GameObjects.Graphics, reached: boolean) {
    g.clear().fillStyle(0x3a3340).fillRect(-1, -24, 2, 24).fillTriangle(0, -25, 12, -20, 0, -15)
      .fillStyle(reached ? SLOWMO.gold : SLOWMO.red).fillTriangle(1, -23, 9, -20, 1, -17);
  }

  /** The active character's feet in a zone: a new checkpoint is remembered, the exit ends the level. */
  private checkZones() {
    const s = this.active;
    if (this.done || !s?.active) return;
    for (const z of this.zones) {
      if (!inside(z, s)) {
        if (z.kind === 'Trigger' && z.props.once === false) this.played.delete(z.id); // replayable: again on the next walk in
        continue;
      }
      if (z.kind === 'LevelExit') {
        if (this.runner) return;
        this.startScenes('end');
        return this.queue.length ? undefined : this.complete();
      }
      if (z.kind === 'Trigger') {
        if (!this.runner && !this.played.has(z.id)) this.playCutscene(z);
        else if (!this.runner) this.arrivals?.after(z.id); // it played before the restart: who comes after it comes now
        continue;
      }
      if (this.reached.has(z.id)) continue;
      this.reached.add(z.id);
      sfx(this, 'checkpoint');
      this.checkpoint = { id: z.id, x: s.x, y: s.y, active: this.party.activeIndex, hp: this.party.health.map((h) => h.hp), time: this.runTime, reached: [...this.reached], taken: [...this.taken], solved: this.puzzles.filter((p) => p.done).map((p) => p.id), beaten: [...(this.arrivals?.beaten ?? [])], secrets: [...(this.secrets?.done ?? [])], acts: this.actions?.remember() };
      this.drawFlag(this.flags.get(z.id)!, true);
      const actor = this.iso?.sprite ?? s;
      const label = note(this, actor.x, actor.y - 36, 'Checkpoint', SLOWMO.gold).setDepth(DEPTH.ui);
      this.tweens.add({ targets: label, y: label.y - 12, alpha: 0, delay: 600, duration: 500, onComplete: () => label.destroy() });
    }
  }

  /** Queues the level's scenes that start on this and haven't played. They play one after another (update). */
  private startScenes(when: Start, cause?: number) {
    for (const c of this.scenes) if (c.start === when && c.cause === cause && !this.played.has(c.id) && !this.queue.includes(c.id)) this.queue.push(c.id);
  }

  /** A Trigger's cutscene: a scene from the level editor, or one of CUTSCENES. */
  private playCutscene(z: Zone) {
    const scene = this.scenes.find((c) => c.id === z.id), steps = scene?.steps ?? CUTSCENES[z.props.cutscene as string];
    if (!steps) return console.warn(`Trigger ${z.id}: unknown cutscene "${z.props.cutscene}"`);
    // shortcut: a reference to a dog looks where it stood on the map, not where it is now.
    this.playSteps(z.id, steps, (to) => this.spots.get(z.props[to] as number));
  }

  /**
   * Plays a cutscene: the camera lets go of the squad, bars come in, the steps play. Attack or interact goes on from a
   * line of text; attack, interact or pause twice skips the rest. `ref`: where a `pan` step's target is.
   */
  private playSteps(id: number, steps: CutsceneStep[], ref: (to: string) => Vec | undefined = () => undefined) {
    const cam = this.cameras.main, hud = this.scene.get('hud');
    if (this.slowmo) this.endSlowmo(); // it zooms and darkens the view, and its clock can't run through the cutscene
    this.swing = undefined; // a swing or knockback under way stops, so nothing hits or slides while it plays
    this.work = undefined;
    this.hurt = 0;
    this.controller.clearPresses(); // a press still buffered from fighting mustn't count as the first skip press
    this.cutsceneFrom = this.cutsceneAt = this.time.now;
    const actor = this.iso?.sprite ?? this.active;
    const spot = (st: CutsceneStep): (Vec & { place?: number }) | undefined => {
      if (st.do === 'pan') return ref(st.to);
      if (st.do === 'back') return { x: actor.x, y: actor.y - 10 };
      if (st.do !== 'look' || !this.iso) return;
      const dog = st.at.dog === undefined ? undefined : this.brains[st.at.dog], p = this.iso.projectFeet(dog && !dog.out ? dog.feet : st.at);
      return { x: p.x, y: p.y - 10, place: this.iso.placeOf(dog && !dog.out ? dog.feet : st.at) };
    };
    /** A room and the level outside are far apart: from one to the other the camera jumps. */
    const reach = (st: CutsceneStep, p: Vec & { place?: number }) => {
      const place = st.do === 'back' ? this.iso?.placeOf(this.playerFeet) : p.place;
      if (place === undefined || !this.iso || place === this.iso.shown) return;
      this.iso.show(place);
      cam.centerOn(p.x, p.y);
    };
    cam.stopFollow();
    this.endCutscene = letterbox(hud);
    this.cutsceneZone = id;
    this.runner = new Runner(steps, {
      play: (st) => {
        const p = spot(st);
        if (p) reach(st, p), cam.stopFollow().pan(p.x, p.y, st.ms, 'Sine.easeInOut', true);
        if (st.do === 'say') this.speech = new SpeechBox(hud, st.who, st.text);
        if (st.do === 'title') this.title = showTitle(hud, st.text, st.ms);
        if (st.do === 'shake') this.shake(st.ms, 0.008);
        if (st.do === 'open') this.openDoors(openDoors(st.doors, this.doors)), sfx(this, 'solved');
      },
      finish: (st) => {
        const p = spot(st);
        if (p) reach(st, p), cam.panEffect.reset(), cam.centerOn(p.x, p.y);
        if (st.do === 'back') this.rig.follow(actor);
        if (st.do === 'say') this.speech = this.speech?.destroy() as undefined;
        if (st.do === 'title') this.title = this.title?.() as undefined;
        if (st.do === 'open') this.openDoors(openDoors(st.doors, this.doors)); // skipped: they open all the same
      },
    });
  }

  /** Per frame while a cutscene plays: the presses, then the steps. */
  private tickCutscene(runner: Runner, ms: number) {
    const press = (['attack', 'interact', 'pause'] as const).find((a) => this.controller.getIntent(performance.now()).pressed.has(a));
    this.speech?.tick(ms);
    if (press) {
      this.controller.consume(press);
      const hud = this.scene.get('hud');
      // A press counts only after a calm moment (since the start or the last press): mashing attack from a fight into a
      // trigger never skips, two deliberate presses do.
      const calm = this.time.now - this.cutsceneAt >= SKIP_CALM;
      this.cutsceneAt = this.time.now;
      if (this.speech && press !== 'pause') {
        // Reading: the first press shows the whole line, the next goes on.
        if (this.time.now - this.cutsceneFrom < SKIP_CALM) return;
        if (this.speech.full) runner.next();
        else this.speech.finish();
      } else if (calm && this.skipNote) runner.skip();
      else if (calm) this.skipNote = text(hud, hud.scale.width - 28, hud.scale.height - 8, 'Skip >', { color: SLOWMO.gold });
    }
    runner.tick(ms);
    if (!runner.done) return;
    this.arrivals?.after(this.cutsceneZone);
    this.played.add(this.cutsceneZone); // only once it played or was skipped: a restart halfway shows it again
    this.runner = undefined;
    this.skipNote = this.skipNote?.destroy() as undefined;
    this.endCutscene?.();
    this.controller.clearPresses(); // presses made during it don't fire afterwards
  }

  /** The active character's feet reach a pickup: a cat treat is found, a dog treat heals (left lying if already at full health). */
  private checkPickups() {
    const s = this.active, health = this.party.health[this.party.activeIndex];
    if (this.done || this.runner || !s?.active) return;
    for (const p of this.pickups) {
      const pos = p.world ?? p.img;
      if (Phaser.Math.Distance.BetweenPoints(s, pos) > REACH || (this.isoNav && !this.isoNav.melee(s, pos))) continue;
      if (p.kind === 'heal' && health.hp >= health.max) continue;
      if (p.kind === 'heal') health.hp = Math.min(health.max, health.hp + HEAL);
      this.taken.add(p.id);
      this.pickups = this.pickups.filter((q) => q !== p);
      sfx(this, 'pickup');
      this.tweens.killTweensOf(p.img);
      this.tweens.add({ targets: p.img, y: p.img.y - 10, alpha: 0, scale: 1.5, duration: 250, onComplete: () => p.img.destroy() });
      const got = this.treats.filter((id) => this.taken.has(Number(id))).length;
      const actor = this.iso?.sprite ?? s;
      const label = note(this, actor.x, actor.y - 36, p.kind === 'treat' ? (got === this.treats.length ? 'Every treat found!' : `Treat ${got}/${this.treats.length}`) : `+${HEAL}`, p.kind === 'treat' ? 0xf2a846 : 0x9bd36a).setDepth(DEPTH.ui);
      this.tweens.add({ targets: label, y: label.y - 12, alpha: 0, delay: 500, duration: 400, onComplete: () => label.destroy() });
      if (p.kind === 'treat' && got === this.treats.length) this.startScenes('treats');
    }
  }

  /** How many times harder the squad hits: more with the golden power from a chest. */
  private get might() { return this.actions?.golden ? POWER : this.secrets?.power ?? 1; }

  /** A melee swing also cracks the walls in its arc, from the ground they stand on. */
  private hitWalls(sw: NonNullable<LevelScene['swing']>, s: Vec, f: Vec) {
    const iso = this.iso;
    if (!iso) return;
    for (const w of this.secrets?.walls ?? []) {
      const p = middleOf(w), edge = edgeOf(w, s);
      if (sw.hit.has(w) || !inArc(sw.def, s, f, p, TILE / 2) || !this.isoNav!.melee(s, edge)) continue;
      if (Math.abs(surfaceZ(iso.grid, edge.x, edge.y) - surfaceZ(iso.grid, p.x, p.y)) > 4) continue;
      sw.hit.add(w);
      this.strikeWall(w, sw.def.damage);
      this.freeze((sw.def.hitstop ?? tuning.hitstop) / this.swingRate());
    }
    for (const a of this.actions?.with('break') ?? []) {
      const p = this.actions!.nearest(a, s);
      if (sw.hit.has(a) || !inArc(sw.def, s, f, p, TILE / 2) || !this.actions!.level(a, s) || !this.isoNav!.melee(s, this.actions!.beside(a, s))) continue;
      sw.hit.add(a);
      this.strikeThing(a, sw.def.damage);
      this.freeze((sw.def.hitstop ?? tuning.hitstop) / this.swingRate());
    }
  }

  // ---------- things from the asset library that do something (painterly/actions.ts) ----------

  /** Everything in the level that something can be done with, as it was at the checkpoint. */
  private useThings(level: IsoLevel, before: readonly Remembered[] = []) {
    const { iso } = this;
    if (!(iso instanceof PainterlyView)) return;
    this.actions = new Actions(level.flora ?? [], level.grid, iso.trunks, before);
    for (const a of this.actions.changed) {
      this.showThing(a);
      if (a.drop && !this.taken.has(-1 - a.id)) this.layTreat(a, a.drop);
    }
  }
  /** Draws it as it is now, and lets it be heard from there. */
  private showThing(a: Acting, slides = false) {
    (this.iso as PainterlyView).change(a.id, a.gone ? undefined : a.kind, a.t, slides);
    const hum = a.gone ? undefined : flora(a.kind).card?.sound, at = this.actions!.foot(a);
    this.ambience?.replace(a.id, hum && { ...hum, x: at.x / TILE, y: at.y / TILE });
  }
  private get feetOfAll(): Feet[] { return [{ ...this.playerFeet, w: this.party.active.body.w, h: this.party.active.body.h }, ...this.brains.filter((d) => !d.out).map((d) => ({ ...d.feet, ...DOG_FEET }))]; }

  /** What there is to open or read right here. */
  private usable(s: Vec): Acting | undefined { const a = this.actions?.at(s, ['open', 'read'], THING_REACH.use); return a && this.isoNav!.melee(s, this.actions!.beside(a, s)) ? a : undefined; }
  private useThing(s: Vec) {
    const a = this.usable(s), { actions } = this;
    if (!a || !actions) return;
    if (actions.can(a)!.does === 'read') return this.playSteps(READING - a.id, [...actions.text(a).map((text) => ({ do: 'say' as const, who: '', text, ms: Infinity })), { do: 'back', ms: 1 }]);
    if (actions.jams(a, this.feetOfAll)) { const at = this.iso!.projectFeet(actions.foot(a)); return this.note(at.x, at.y - 30, 'Something is in the way', 0xffdf8b); }
    this.finishThing(a, 'chest');
  }
  /** It takes a hit: bits fly off it, until it breaks. */
  private strikeThing(a: Acting, damage: number) {
    const { actions, iso } = this, tall = flora(a.kind).anchor[1] - flora(a.kind).bounds[1], at = iso!.projectFeet(actions!.nearest(a, this.playerFeet));
    for (const c of (iso as PainterlyView).coloursOf(a.kind)) this.chip({ x: at.x, y: at.y - Math.min(14, tall / 2) }, { x: Math.random() - 0.5, y: -0.8 }, 2, 1.2, 55, 260, c);
    if (!actions!.strike(a, damage * this.might)) return sfx(this, 'crack');
    this.shake(120, 0.004);
    this.finishThing(a, 'crumble');
  }
  /** It broke, opened or was picked up: it changes, and what it held comes out. */
  private finishThing(a: Acting, sound: Sfx) {
    const actions = this.actions!, broke = actions.can(a)!.does === 'break', out = actions.finish(a), foot = actions.foot(a);
    if (broke) (this.iso as PainterlyView).shatter(a.id);
    this.showThing(a);
    sfx(this, sound);
    if (out.gift !== 'treat') return this.give(out.gift, foot);
    const at = a.gone || !blocks(flora(a.kind)) ? foot : actions.beside(a, this.playerFeet);
    actions.drops(a, at), this.layTreat(a, at);
  }
  /** Health for everyone, or the golden power. */
  private give(gift: Gift | undefined, foot: Vec) {
    if (!gift) return;
    const at = this.iso!.projectFeet(foot);
    if (gift === 'health') for (const h of this.party.health) h.hp = h.max;
    this.chip({ x: at.x, y: at.y - 12 }, { x: 0, y: -1 }, 18, 1.2, 70, 600, SLOWMO.gold);
    this.shockwave(this.active, 0.25);
    this.note(at.x, at.y - 24, gift === 'power' ? 'Golden power!' : 'Everyone is healed!', SLOWMO.gold);
  }
  /** A dog treat that came out of something lies on the ground. */
  private layTreat(a: Acting, p: Vec) {
    const at = this.iso!.projectFeet(p), img = this.add.image(at.x, at.y, pickupTexture('heal')).setOrigin(0.5, 1).setDepth(at.depth);
    this.tweens.add({ targets: img, y: at.y - 2, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.pickups.push({ id: -1 - a.id, kind: 'heal', world: { x: p.x, y: p.y }, img });
  }
  /** Walking up to something picks it up. A treat stays when whoever is out is at full health. */
  private checkThings() {
    const { actions } = this, s = this.playerFeet;
    if (!actions || this.done || this.runner || !this.active.active) return;
    const a = actions.at(s, ['take'], THING_REACH.take), health = this.party.health[this.party.activeIndex];
    if (!a || !this.isoNav!.melee(s, actions.beside(a, s)) || actions.jams(a, this.feetOfAll)) return;
    const heals = !a.gave && actions.can(a)!.gives === 'treat', name = flora(a.kind).card!.name;
    if (heals && health.hp >= health.max) return;
    const foot = actions.foot(a), at = this.iso!.projectFeet(foot), out = actions.finish(a);
    this.showThing(a);
    sfx(this, 'pickup');
    if (heals) health.hp = Math.min(health.max, health.hp + HEAL);
    if (out.gift === 'treat' || !out.gift) this.note(at.x, at.y - 24, heals ? `+${HEAL}` : name, heals ? 0x9bd36a : 0xffdf8b); else this.give(out.gift, foot);
  }
  /** Walking against something that can be pushed moves it a tile, when there is room behind it. */
  private pushThings(move: Vec, dt: number) {
    const { actions } = this, feet = this.feetOfAll, on = actions && !this.swing && !this.hurt ? actions.leaning(feet[0], move) : undefined;
    if (!on) return void (this.lean = 0);
    if ((this.lean += dt) < LEAN) return;
    this.lean = -SLIDE; // the next tile comes after this one
    if (!actions!.free(on.a, on.dir, feet.slice(1))) return;
    actions!.push(on.a, on.dir);
    this.showThing(on.a, true);
    sfx(this, 'work');
  }

  /** A wall takes a hit: stone flies and the cracks grow, until it falls and the way is open. */
  private strikeWall(w: SecretSpot, damage: number) {
    const iso = this.iso!, secrets = this.secrets!, at = iso.projectFeet(middleOf(w)), hit = secrets.strike(w, damage * this.might);
    const stone = (n: number, speed: number, life: number) => {
      for (const [i, c] of [0x4b5a64, 0x8a9896, 0x5a7a2c].entries())
        for (let k = 0; k < 3; k++) this.chip({ x: at.x + (k - 1) * 8, y: at.y - 6 - i * 6 }, { x: k - 1, y: -0.6 }, n, 1.4, speed, life, c);
    };
    if ('cracks' in hit) return iso.crackWall(w.id, hit.cracks), stone(1, 45, 220), sfx(this, 'crack');
    iso.dropWall(w.id);
    stone(5, 80, 480);
    this.shake(160, 0.006);
    sfx(this, 'crumble');
    if (hit.found) this.foundSecret();
  }

  private foundSecret() {
    const [found, all] = this.secrets!.count, actor = this.iso!.sprite;
    sfx(this, 'secret');
    this.note(actor.x, actor.y - 36, `Secret ${found}/${all}`, SLOWMO.gold);
  }

  /** Walking into a hidden path finds it. Walking up to a chest opens it, once every treat is found. */
  private checkSecrets() {
    const { iso, secrets } = this;
    if (!iso || !secrets || this.done || this.runner || !this.active.active) return;
    const s = this.playerFeet;
    if (secrets.walk(s)) this.foundSecret();
    if (this.might > 1 && this.time.now >= this.nextGleam) {
      this.nextGleam = this.time.now + 120;
      this.chip({ x: iso.sprite.x + (Math.random() - 0.5) * 14, y: iso.sprite.y - Math.random() * 16 }, { x: 0, y: -1 }, 1, 0, 18, 500, SLOWMO.gold);
    }
    // A small glint now and then on what hides a path, and on a chest that is ready to open.
    const got = this.treats.filter((id) => this.taken.has(Number(id))).length, ready = !!this.treats.length && got === this.treats.length;
    for (const p of secrets.spots) {
      if (secrets.done.has(p.id) || !(p.hint || (p.kind === 'chest' && ready)) || Math.random() > (p.kind === 'chest' ? 0.12 : 0.012)) continue;
      const at = iso.projectFeet(middleOf(p));
      this.chip({ x: at.x + (Math.random() - 0.5) * 16, y: at.y - 4 - Math.random() * 18 }, { x: 0, y: -1 }, 1, 0, 6, 450, 0xfff1bd);
    }
    const chest = secrets.chestAt(s), c = chest && middleOf(chest);
    if (!chest || !c || !this.isoNav!.melee(s, beside(c, s))) return void (this.toldChest = undefined);
    const at = iso.projectFeet(c);
    if (!ready) {
      if (this.toldChest !== chest.id) this.note(at.x, at.y - 24, `Treats ${got}/${this.treats.length}`, 0xf2a846);
      return void (this.toldChest = chest.id);
    }
    secrets.open(chest);
    iso.openChest(chest.id);
    if (chest.holds === 'health') for (const h of this.party.health) h.hp = h.max;
    this.chip({ x: at.x, y: at.y - 12 }, { x: 0, y: -1 }, 18, 1.2, 70, 600, SLOWMO.gold);
    this.shockwave(this.active, 0.25);
    sfx(this, 'chest');
    this.note(at.x, at.y - 24, chest.holds === 'power' ? 'Golden power!' : 'Everyone is healed!', SLOWMO.gold);
  }

  /** Reached the exit: progress saved (best time, next level unlocked), then the results over the paused level. */
  private complete() {
    this.done = true;
    sfx(this, 'complete');
    const time = this.runTime, level = this.level;
    const next = level && nextLevel(level);
    let best: number | undefined, saved = true;
    const foundNow = this.treats.filter((id) => this.taken.has(Number(id)));
    let treats = foundNow.length;
    if (level) {
      const save = loadSave() ?? newSave(LEVELS[0].id);
      best = completeLevel(save, level.id, time, next?.id, foundNow);
      treats = save.completed[level.id].collectibles.filter((id) => this.treats.includes(id)).length; // found over every finished run
      saved = writeSave(save);
    }
    this.scene.pause();
    this.scene.pause('hud');
    this.scene.launch('complete', { name: level?.name ?? (this.iso ? this.isoName : this.mapKey), level: level?.id, next: next?.id, time, best, saved, treats: this.treats.length ? [treats, this.treats.length] : undefined, secrets: this.secrets?.count[1] ? this.secrets.count : undefined });
  }

  private flash(s: CharSprite, color: number) {
    const target = this.iso?.sprite ?? s;
    target.setTint(color).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(80, () => target.clearTint());
  }

  update(_time: number, delta: number) {
    if (this.iso && this.riverIntro && this.scene.isActive('hud')) {
      this.riverIntro=false;
      const props:Zone['props']={cutscene:'river'};
      for(const {id} of riverStops) props[String(id)]=id;
      this.playCutscene({id:100,kind:'Trigger',x:0,y:0,w:0,h:0,props});
    }
    if (!this.runner && !this.done && this.active.active && this.scene.isActive('hud')) {
      if (this.brains.length && !this.arrivals?.waiting && this.brains.every((d) => d.out)) this.startScenes('clear');
      const id = this.queue.shift(), next = this.scenes.find((c) => c.id === id);
      if (next) this.playSteps(next.id, next.steps);
    }
    this.tickWarned(delta);
    if (this.runner) this.tickCutscene(this.runner, delta);
    else if (this.controller.getIntent(performance.now()).pressed.has('pause')) {
      this.controller.consume('pause');
      return this.openPause();
    }
    if (!this.done && !this.runner) this.runTime += delta / 1000; // cutscenes don't count against best times
    this.checkZones();
    this.checkPickups();
    this.checkSecrets();
    this.checkThings();
    // Checked every frame against the clock: a timer here ran on smoothed frame time and could fire early, leaving the world paused for good.
    if (this.frozenUntil && this.time.now >= this.frozenUntil) {
      this.frozenUntil = 0;
      this.physics.world.resume();
      // Abilities run on real time: frozen hits would otherwise stretch slow-mo, so mashing made it last longer.
      for (const a of this.party.abilities) a?.tick((this.time.now - this.frozenAt) / 1000);
    }
    const s = this.active;
    this.worldT += (delta / 1000) * this.slow;
    const worldDt = Math.min(delta / 1000, 0.05) * this.slow;
    if (this.gale && !this.gale.done) Object.assign(tuning, this.gale.step(worldDt));
    this.iso?.weather(worldDt,tuning);
    if (this.iso) this.feel(delta / 1000), this.ambience?.update(this.playerFeet, { snowy: !!this.iso.snow, ...this.iso.weather.air(), wind: this.sky.rain === 'blizzard' ? 'storm' : this.sky.wind, indoors: this.iso.placeOf(this.playerFeet) >= 0 }, delta / 1000, this.mood.hush);
    const velocity = this.iso ? this.travelled : s.body.velocity;
    if (this.iso) this.iso.place({ x: s.body.center.x, y: s.body.bottom }, this.party.active.body, worldDt);
    this.onIce(worldDt);
    if (this.iso?.snow) {
      this.iso.snow.walk(s, this.playerFeet, 1, true);
      for (const d of this.brains) if (!d.out) this.iso.snow.walk(d, d.feet);
      this.iso.snow.update(worldDt);
    }
    const actor = this.iso?.sprite ?? s;
    // y-sort by feet. In slow-mo he's lifted over the darkening, so he stays in full colour;
    // the dogs are lifted the same way (DogAI.update) and sorted with him, so a dog in front of him draws in front.
    // shortcut: that also draws them over tree tops and roofs while it lasts; sort them under Above if it shows.
    if (!this.iso) actor.setDepth(this.slowmo ? DEPTH.effects - 2.5 + actor.y * 1e-5 : DEPTH.actors + actor.y);
    // Invincibility frames show as flicker.
    actor.setAlpha(this.party.health[this.party.activeIndex].invulnerable && Math.floor(this.time.now / 60) % 2 ? 0.3 : 1);
    const { sprite } = this.party.active;
    // Placeholders show facing with a dot; real art shows it with the animation.
    this.facingDot.setVisible(!sprite).setPosition(actor.x + this.facing.x * 5, actor.y - 14 + this.facing.y * 5).setDepth(actor.depth + 0.5);
    if (sprite) {
      const speed = velocity.length();
      const { row, flip } = sheetDir(this.dir);
      const run = `${sprite}/run-${row}`;
      const running = speed > 5 && this.sprinting && this.anims.exists(run);
      const key = running ? run : `${sprite}/${speed > 5 ? 'walk' : 'idle'}-${row}`;
      const sw = this.swing, hit = sw?.def.anim && this.anims.get(`${sprite}/${sw.def.anim}-${row}`);
      // A pose from the bigger attack sheet: the swing's animation, else a deflect, else the guard. k: how far into it (0–1).
      const pose = sw?.def.anim ? { anim: sw.def.anim, k: sw.t / (sw.def.windup + sw.def.active + sw.def.recovery) }
        : this.deflectT > 0 ? { anim: 'deflect', k: 1 - this.deflectT / DEFLECT_ANIM }
        : this.guardT !== undefined ? { anim: 'guard', k: this.guardT / GUARD_UP } : undefined;
      const att = this.party.active.attackSprite, big = pose && att && this.anims.get(`${att.key}/${pose.anim}-${row}`);
      this.bakedSwing = !!(sw && big);
      actor.setVisible(!big);
      this.attackView.setVisible(!!big);
      if (pose && big && att) {
        // The bigger sheet over his spot, its feet on his. Past the end it holds the last frame (the raised guard).
        const n = big.frames.length;
        const feet = (k: string) => (this.cache.json.get(`${k}-anims`) as AnimsFile).feet ?? 0;
        // A swing with a release frame lands that frame as its windup ends: the stick snaps just as the ball leaves.
        const d = sw?.def, r = pose.anim === d?.anim ? d?.release : undefined;
        const i = r === undefined || !sw || !d ? Math.floor(pose.k * n)
          : sw.t < d.windup ? Math.floor((sw.t / d.windup) * r) : r + Math.floor(((sw.t - d.windup) / (d.active + d.recovery)) * (n - r));
        this.attackView.setTexture(att.key, big.frames[Math.min(n - 1, i)].textureFrame);
        this.attackView.setOrigin(0.5, (att.size - feet(att.key) + (this.iso ? 0 : feet(sprite))) / att.size);
        this.attackView.setPosition(actor.x, actor.y).setFlipX(flip).setDepth(actor.depth).setAlpha(actor.alpha);
      } else if (sw && hit) {
        // The attack animation runs once over the swing, frame picked by how far into it we are.
        const total = sw.def.windup + sw.def.active + sw.def.recovery, n = hit.frames.length;
        actor.anims.stop();
        actor.setFlipX(flip).setFrame(hit.frames[Math.min(n - 1, Math.floor((sw.t / total) * n))].textureFrame);
      } else actor.setFlipX(flip).play(key, true);
      // Playback follows speed, so feet don't slide while speeding up or slowing down. Full rate at sprint speed for the
      // run and at walk speed for the walk (a character without a run plays its walk faster while sprinting).
      const full = this.moveParams(this.party.active, running).maxSpeed;
      this.tread(actor, speed > 5 && !big && !(sw && hit) ? key : '');
      actor.anims.timeScale = speed > 5 ? Phaser.Math.Clamp((speed / full) * tuning.animSpeed, 0.3, 2) : 1;
    }
    this.rig.update(this.iso ? worldToScreenDir(velocity) : velocity, this.moveParams(this.party.active, this.sprinting).maxSpeed, delta / 1000);
    this.drawStamina(actor, delta / 1000);
    this.drawSwing(actor);
    this.drawDrone();
    this.drawShots();
    this.drawMinigun(actor);
    this.drawPuzzles(this.playerFeet);
    this.drawSlowmo(actor);
    this.drawShaders(actor);
    if (this.iso) {
      const grass=this.iso.grass;
      if(grass && s.active) {
        const sw=this.swing;
        const sweep=sw?.def.saber && swingPhase(sw.def,sw.t)==='active' ? sw.def : undefined;
        const fast=this.sprinting && velocity.lengthSq()>25;
        grass.disturb(this.playerFeet,this.party.active.body.w+(fast?5:0),fast?1.45:.84,sweep,this.facing);
      }
      for (const dog of this.brains) {
        dog.update(this.time.now, this.iso.debug);
        if(grass && !dog.out) grass.disturb(dog.feet,10,dog.state==='chase'?1.25:.7);
      }
      grass?.step(worldDt,tuning);
      if (!s.active) actor.setVisible(false);
      return;
    }

    if (this.windView.visible) this.drawWind();
    this.trees.update(this.worldT, (delta / 1000) * this.slow, tuning, s);
    this.leaves.update(this.worldT, worldDt, tuning);
    this.hanging.update(this.worldT, worldDt, tuning);
    this.look.update(Math.min(delta / 1000, 0.05), tuning.light);
    this.fog.update(this.worldT, tuning, s);
    this.waterfalls.update(this.worldT);
    this.dogs.face(this.active.x, this.active.y - 8);
    for (const d of this.brains) d.update(this.time.now, this.physics.world.drawDebug);
    if (this.grass) {
      const start = performance.now();
      const forces = [footForce(s.x, s.y, this.party.active.body.w)];
      const changed = this.grass.update(this.cameras.main.worldView, this.worldT, (delta / 1000) * this.slow, tuning, forces);
      const ms = performance.now() - start;
      if (this.readout && this.game.getFrame() % 30 === 0)
        this.readout.textContent = `${STRESS_BLADES} blades · ${this.grass.pushed} pushed · ${changed} re-posed in ${ms.toFixed(2)} ms · ${this.game.loop.actualFps.toFixed(0)} fps`;
    }
  }

  /** What the sound makes of the dogs around: the animals go quiet, the music gains its layers. */
  private feel(dt: number) {
    const s = this.playerFeet, d = { hunted: Infinity, prowling: Infinity, waiting: (this.arrivals?.ahead(s) ?? Infinity) / TILE }, place = this.iso!.placeOf(s), dogs: Vec[] = [];
    for (const dog of this.brains) {
      if (dog.out) continue;
      const f = dog.feet, far = Math.hypot(f.x - s.x, f.y - s.y) / TILE, how = HUNTING.has(dog.state) ? 'hunted' : 'prowling';
      if (far < BIRDS_SEE) dogs.push(f);
      if (far < d[how] && this.iso!.placeOf(f) === place) d[how] = far;
    }
    if (this.runner) d.prowling = d.waiting = Infinity; // a cutscene sets its own mood
    this.mood.step(dt, d);
    if (this.iso instanceof PainterlyView) this.iso.wildlife(Math.min(dt, 0.05) * this.slow, { hush: this.mood.hush, running: this.sprinting, dogs }, !!this.ambience?.nature);
    const { tense, fight, hush } = this.mood, talk = !!this.speech || !!this.warned, hall = this.iso!.hall(s);
    mixSound(this, dt, { tense, fight, talk, slow: tuning.slowmo < 1 ? Math.max(0, (1 - this.slow) / (1 - tuning.slowmo)) : 0, echo: hall && Math.min(0.5, 0.1 + hall / 40) });
    if (this.theme.step(dt, !talk && !this.runner && tense < 0.05 && hush < 0.5)) whisper(this);
  }

  /** A step is heard on the frame where the foot comes down. `key`: the walk or run that shows, if any. */
  private tread(actor: Phaser.GameObjects.Sprite, key: string) {
    const f = this.foot, frame = actor.anims.currentFrame;
    if (!this.iso || !key || !frame) return void (f.key = '');
    const at = frame.index - 1;
    if (f.key === key && footDown(actor.anims.getTotalFrames(), f.at, at)) sfx(this, this.iso.snow?.lies(this.playerFeet) ? 'step-snow' : stepOn(this.iso.grid, this.playerFeet), undefined, this.sprinting ? 1.35 : 1);
    (f.key = key), (f.at = at);
  }

  private get visualVelocity() {
    return this.iso ? worldToScreenDir(this.travelled) : this.active.body.velocity;
  }

  /**
   * Slow-mo on screen: the world darkens to a warm dusk under the lightning so it blazes, the screen edges glow orange, and
   * SpeedFx puts the lightning, trail and afterimages on Christian. All of it follows how far the world has slowed.
   * The bolts at the screen edges are the HUD's.
   */
  private drawSlowmo(s: Phaser.GameObjects.Sprite) {
    // The world's speed snaps back at once, but the look fades out over FADE_OUT ms so the colour doesn't pop.
    const look = this.slowLook, k = this.slowmo && tuning.slowmo < 1
      ? (look.k = Phaser.Math.Clamp((1 - this.slow) / (1 - tuning.slowmo), 0, 1))
      : look.k * Math.max(0, 1 - (this.time.now - look.endedAt) / FADE_OUT);
    // Iso keeps the fighters in terrain depth order during slow-mo. Use a
    // lighter wash so both teams stay readable under it.
    this.shade.setAlpha(this.iso ? 0.52 : 1).setVisible(k > 0);
    this.vignette.setActive(k > 0);
    this.speedFx.update(this.time.now, s, this.visualVelocity, k, { bolts: tuning.speedLightning > 0, gap: tuning.ghostGap, alpha: tuning.ghostAlpha });
    if (!k) return;
    const view = this.cameras.main.worldView, c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(SLOWMO.shade), 1, k);
    this.shade.setPosition(view.x - 8, view.y - 8).setSize(view.width + 16, view.height + 16).setFillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    const ending = (this.party.abilities.find((a) => a?.active)?.left ?? 9) < 1; // last second: pulse fast, a warning
    this.vignette.strength = SLOWMO.edgeGlow * k * (ending ? 0.7 + 0.3 * Math.sin(this.time.now / 25) : 0.85 + 0.15 * Math.sin(this.time.now / 60));
  }

  /** Our shader filters (shader blueprint §7): the shockwave ring and the heat haze behind Christian. Positions are screen px. */
  private drawShaders(s: Phaser.GameObjects.Sprite) {
    if (!this.wave || !this.shimmer) return;
    const cam = this.cameras.main, view = cam.worldView, now = this.time.now;
    const screen = (x: number, y: number) => [(x - view.x) * cam.zoom, (y - view.y) * cam.zoom];
    const w = this.waveFrom, t = (now - w.at) / (tuning.waveMs * (0.5 + 0.5 * w.size));
    this.wave.setActive(tuning.fxShockwave > 0 && t >= 0 && t < 1);
    if (this.wave.active) {
      const { radius, strength } = shockwaveAt(t, tuning.waveRadius * w.size, tuning.waveStrength * w.size);
      [this.wave.x, this.wave.y] = screen(w.x, w.y);
      Object.assign(this.wave, { radius: radius * cam.zoom, strength, thickness: 10 * cam.zoom });
    }
    const v = this.visualVelocity, speed = Math.hypot(v.x, v.y);
    this.shimmer.setActive(tuning.fxShimmer > 0 && this.slowmo && speed > 10);
    if (this.shimmer.active) {
      [this.shimmer.x, this.shimmer.y] = screen(s.x - (v.x / speed) * 14, s.y - 12 - (v.y / speed) * 14); // just behind him
      Object.assign(this.shimmer, { radius: 18 * cam.zoom, strength: tuning.shimmerStrength * Math.min(1, speed / 150), time: now / 1000 });
      const r = s.getBounds(), [x0, y0] = screen(r.x - 1, r.y - 1), [x1, y1] = screen(r.right + 1, r.bottom + 1);
      this.shimmer.keep = [x0, y0, x1, y1]; // his sprite box: the haze goes round him, he doesn't wobble
    }
  }

  /** Placeholder for the wrench: a pale arc sweeping across the front during the active part, fading in recovery. */
  private drawSwing(s: Vec) {
    const g = this.swingFx.clear(), sw = this.swing;
    this.drawSparks(g);
    if (!sw || sw.def.ball) return; // a shot has no arc to draw
    const d = sw.def, into = sw.t - d.windup;
    const f = this.visualFacing;
    const a = Math.atan2(f.y, f.x);
    const sweep = Math.max(0, Math.min(1, into / d.active)), fade = into <= d.active ? 1 : 1 - (into - d.active) / d.recovery;
    if (d.saber && this.bakedSwing) return;
    if (d.saber) return this.drawSaber(g, s, a, sw.step % 2 ? -1 : 1, d, sweep, fade, into > 0);
    if (into < 0) return;
    if (d.streak) {
      // A jab: a short straight streak shooting out in front.
      const from = 4, to = from + (d.radius - from) * sweep, y = s.y - 9;
      g.lineStyle(1, 0xe6faf6, 0.8 * fade).lineBetween(s.x + f.x * from, y + f.y * from, s.x + f.x * to, y + f.y * to);
      return;
    }
    const half = ((d.arc / 2) * Math.PI) / 180;
    g.lineStyle(2, 0xe6faf6, 0.9 * fade).beginPath().arc(s.x, s.y - 6, d.radius - 6, a - half, a - half + 2 * half * sweep).strokePath();
  }

  /** The drones: each a little dark body with a blinking cyan eye and flickering rotors, its shadow under it, and its zaps. */
  private drawDrone() {
    const g = this.droneFx.clear(), now = this.time.now;
    this.zaps = this.zaps.filter((z) => now - z.at < ZAP);
    for (const z of this.zaps) {
      const k = 1 - (now - z.at) / ZAP;
      g.lineStyle(3, DRONE.glow, 0.5 * k).strokePoints(px(z.bolt.main)).lineStyle(1, DRONE.core, k).strokePoints(px(z.bolt.main));
      for (const f of z.bolt.forks) g.lineStyle(1, DRONE.glow, 0.8 * k).strokePoints(px(f));
    }
    for (const layer of this.droneLayers) layer.clear();
    this.drones.forEach((d, i) => {
      if (!this.iso) return this.drawOneDrone(g, d, now);
      const z = surfaceZ(this.iso.grid, d.pos.x, d.pos.y) + DRONE.height;
      const layer = this.droneLayers[i] ??= this.add.graphics();
      this.drawOneDrone(layer.setDepth(this.iso.projectFeet(d.pos, z).depth), d, now);
    });
  }

  private drawOneDrone(g: Phaser.GameObjects.Graphics, d: Drone, now: number) {
    const p = this.iso?.projectFeet(d.pos) ?? d.pos;
    const x = Math.round(p.x), y = Math.round(p.y - DRONE.height + Math.sin(d.t * 6) * 1.5), spin = Math.floor(now / 50) % 2;
    g.fillStyle(0x000000, 0.25).fillEllipse(x, Math.round(p.y), 8, 3);
    g.fillStyle(0x10141c).fillRect(x - 4, y - 1, 9, 4).fillStyle(DRONE.body).fillRect(x - 3, y - 1, 7, 3);
    g.fillStyle(0x10141c).fillRect(x - 5, y - 2, 1, 2).fillRect(x + 5, y - 2, 1, 2); // rotor arms
    g.fillStyle(0xc8d4e0, 0.8).fillRect(x - 7 + spin, y - 3, 4, 1).fillRect(x + 4 - spin, y - 3, 4, 1); // rotors blur
    g.fillStyle(Math.floor(now / 300) % 3 ? DRONE.glow : DRONE.core).fillRect(x, y, 1, 1); // its eye
  }

  /**
   * Marcus' blade: held ready at the start of the arc in the windup, then it sweeps across (`dir` -1 the other way),
   * leaving a fading trail of ghost blades, and fades out in recovery. A dark hilt in his hand, a white core, a blue glow.
   */
  private drawSaber(g: Phaser.GameObjects.Graphics, s: Vec, a: number, dir: number, d: Swing, k: number, fade: number, swung: boolean) {
    const half = ((d.arc / 2) * Math.PI) / 180, hand = { x: s.x + Math.cos(a) * 3, y: s.y - 9 + Math.sin(a) * 2 }, len = d.radius - 5;
    const at = (t: number) => a + dir * (-half + 2 * half * t);
    const blade = (ang: number, alpha: number, core = true) => {
      const c = Math.cos(ang), n = Math.sin(ang), x0 = hand.x + c * 2, y0 = hand.y + n * 2, x1 = hand.x + c * len, y1 = hand.y + n * len;
      g.lineStyle(5, SABER.glow, 0.3 * alpha).lineBetween(x0, y0, x1, y1);
      g.lineStyle(3, SABER.glow, alpha).lineBetween(x0, y0, x1, y1);
      g.lineStyle(1, core ? SABER.core : SABER.edge, alpha).lineBetween(x0, y0, x1, y1);
    };
    if (swung) for (let i = 1; i <= 6; i++) blade(at(k * (1 - i / 7)), 0.45 * (1 - i / 7) * fade, false);
    blade(at(k), Math.max(0, fade));
    const ang = at(k);
    g.lineStyle(2, 0x1a1c24, Math.max(0, fade)).lineBetween(hand.x - Math.cos(ang) * 1, hand.y - Math.sin(ang) * 1, hand.x + Math.cos(ang) * 2, hand.y + Math.sin(ang) * 2);
  }

  /** Hit sparks: a burst of short rays where a hit landed, growing and fading over SPARK ms. Big ones for kicks and the wrench. */
  private drawSparks(g: Phaser.GameObjects.Graphics) {
    // Ice chips fly out, slow down and fall a little as they fade.
    this.chips = this.chips.filter((c) => this.time.now - c.at < c.life);
    for (const c of this.chips) {
      const t = (this.time.now - c.at) / 1000, k = t / (c.life / 1000), d = t * (1 - k / 2);
      g.fillStyle(c.c, 1 - k * k).fillRect(Math.round(c.x + c.vx * d), Math.round(c.y + c.vy * d + 40 * t * t), 1, 1);
    }
    // Jonas' stick snapping through: a short pale arc at his stick for two frames as the ball leaves.
    const sw = this.swing;
    if (sw?.def.ball && sw.t >= sw.def.windup && sw.t < sw.def.windup + 0.04) {
      const at = this.stick(), a0 = Math.atan2(this.visualFacing.y, this.visualFacing.x);
      for (let i = -3; i <= 3; i++) {
        const a = a0 + i * 0.35;
        g.fillStyle(Math.abs(i) < 2 ? ICE.core : ICE.glow, 0.9).fillRect(Math.round(at.x - this.facing.x * 3 + Math.cos(a) * 5), Math.round(at.y - this.facing.y * 2 + Math.sin(a) * 4), 1, 1);
      }
    }
    this.sparks = this.sparks.filter((p) => this.time.now - p.at < SPARK);
    for (const p of this.sparks) {
      const k = (this.time.now - p.at) / SPARK, r = (p.big ? 3 : 2) + k * (p.big ? 6 : 4), rays = p.big ? 8 : 6;
      g.fillStyle(0xfff6dc, 1 - k).fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + (p.big ? 0 : 0.4);
        g.fillStyle(i % 2 ? 0xf2a846 : 0xfff6dc, 1 - k).fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r * 0.7), 1, 1);
      }
    }
  }

  /** One arrow per tile in view, pointing where the wind blows there: length is its strength, orange where a gust is passing. */
  private drawWind() {
    const g = this.windView.clear();
    const view = this.cameras.main.worldView;
    const t = this.time.now / 1000;
    for (let y = Math.floor(view.y / TILE) * TILE + TILE / 2; y < view.bottom; y += TILE)
      for (let x = Math.floor(view.x / TILE) * TILE + TILE / 2; x < view.right; x += TILE) {
        const w = windAt(x, y, t, tuning);
        g.lineStyle(1, gust(x, y, t, tuning) > 0.3 ? 0xf2a846 : 0x8edcf2).lineBetween(x, y, x + w.x * 12, y + w.y * 12);
        g.fillStyle(0x241520).fillRect(x - 0.5, y - 0.5, 1, 1);
      }
  }

  /** A thin bar under the active character's feet, hidden while full. Red while winded, flashing while exhausted. */
  private drawStamina(s: Vec, dt: number) {
    const st = this.party.stamina[this.party.activeIndex];
    const g = this.staminaBar.clear();
    this.drawSweat(g, s, st.exhausted, dt);
    if (st.exhausted && !this.spent) sfx(this, 'breath');
    this.spent = st.exhausted;
    if (st.value >= 1 || this.slowmo) return; // slow-mo sprints for free: no bar
    const w = 14, x = Math.round(s.x - w / 2), y = Math.round(s.y + 2);
    const flashOff = st.exhausted && Math.floor(this.time.now / 150) % 2 === 1;
    g.fillStyle(flashOff ? 0x7a2a36 : 0x241520).fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle(st.winded ? 0xb4443a : 0xf2a846).fillRect(x, y, Math.round(w * st.value), 2);
  }

  /** Sweat drops popping off the head while exhausted: 1×2 px, light water blues from the palette. */
  private drawSweat(g: Phaser.GameObjects.Graphics, s: Vec, exhausted: boolean, dt: number) {
    if (exhausted && this.time.now >= this.nextSweat) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.sweat.push({ x: s.x + side * 5, y: s.y - 26, vx: side * (10 + Math.random() * 10), vy: -30, age: 0 });
      this.nextSweat = this.time.now + 250;
    }
    this.sweat = this.sweat.filter((d) => (d.age += dt) < 0.45);
    for (const d of this.sweat) {
      d.vy += 160 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      g.fillStyle(0x8edcf2).fillRect(Math.round(d.x), Math.round(d.y), 1, 2);
      g.fillStyle(0xe6faf6).fillRect(Math.round(d.x), Math.round(d.y), 1, 1);
    }
  }

}
