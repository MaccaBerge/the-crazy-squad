// Sound (game flow blueprint §8): effects by what they're for, and one music track at a time, at the volumes in Settings.
// Drop a file named after a sound into src/audio/sounds/ (ui-move.ogg, hit.wav, …) and it plays; missing ones stay silent.
// One there goes before ours in effects/. Several takes of one (hit-1.ogg, hit-2.ogg, …) take turns, so it never sounds like a machine.
import type * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { settings } from '../save/storage';
import { type Track } from '../world/levelSound';
import { FITS, untilFit } from './theme';

/** Every effect the game plays, and when. */
export const SFX = {
  'ui-move': 'menu cursor moves',
  'ui-pick': 'menu item picked',
  swap: 'a squad member swaps in',
  swing: 'an attack swing starts',
  blade: "Marcus' blade swings",
  guard: 'Marcus raises his guard',
  breath: 'someone has run out of stamina',
  hit: 'an attack lands on a dog',
  hurt: 'the active squad member is hit',
  bark: 'a dog spots you',
  paws: 'a dog close by walks or runs',
  poof: 'a dog is out of the fight',
  checkpoint: 'a checkpoint is reached',
  pickup: 'a treat is picked up',
  complete: 'the level is complete',
  slowmo: "Christian's slow-mo starts",
  'slowmo-end': 'it ends',
  ready: 'an ability can be used again',
  drone: "Marcus' drone takes off",
  zap: "Marcus' drone zaps a dog",
  block: "a shot breaks on Marcus' guard",
  deflect: "Marcus sends a shot back",
  shot: 'a dog fires a shot',
  ice: 'Jonas shoots an ice ball',
  freeze: "Jonas' deep freeze bursts",
  minigun: "Kristian's mini-gun spins up, and rattles while it fires",
  work: 'a squad member starts a puzzle action (hack, repair, freeze)',
  crack: 'a cracked wall is hit',
  crumble: 'a cracked wall falls',
  secret: 'a secret is found',
  chest: 'a treat chest opens',
  'bird-robin': 'a robin in the level sings',
  'bird-blackbird': 'a blackbird sings',
  'bird-crow': 'a crow calls, or warns',
  'bird-owl': 'an owl hoots',
  'bird-alarm': 'a small bird has seen a dog',
  wings: 'a bird takes off',
  solved: 'a puzzle is solved and its door opens',
  'step-grass': 'a foot comes down, on grass',
  'step-leaves': 'on the floor of the forest',
  'step-earth': 'on earth, a path or sand',
  'step-stone': 'on rock or stairs',
  'step-wood': 'on a bridge or a floor',
  'step-wet': 'on wet ground',
  'step-snow': 'in snow',
} as const;
export type Sfx = keyof typeof SFX;

/** Sound files in src/audio/sounds/, by name without extension. The music and the nature loops have folders of their own, below. */
const named = (files: Record<string, unknown>) => Object.entries(files as Record<string, string>).map(([path, url]) => [path.match(/([^/]+)\.\w+$/)![1], url] as const);
const effectOf = (file: string) => file.replace(/-\d+$/, '') as Sfx; // hit-2 is a take of hit
const theirs = named(import.meta.glob('./sounds/*.{ogg,mp3,wav,m4a}', { eager: true, query: '?url', import: 'default' })), swapped = new Set(theirs.map(([file]) => effectOf(file)));
const ours = named(import.meta.glob('./sounds/effects/*.ogg', { eager: true, query: '?url', import: 'default' }));
const FILES = Object.fromEntries([...ours.filter(([file]) => !swapped.has(effectOf(file))), ...theirs]);

export function preloadSounds(scene: Phaser.Scene) {
  limit(scene.sound as Phaser.Sound.WebAudioSoundManager);
  for (const [key, url] of Object.entries(FILES)) scene.load.audio(key, url);
}

const TOP = -3; // dB
/** The last thing before the speakers: a fight with everything at once is held back instead of crackling. */
function limit({ context: ctx, masterVolumeNode: all }: Phaser.Sound.WebAudioSoundManager) {
  if (!ctx) return; // no Web Audio
  const held = new DynamicsCompressorNode(ctx, { threshold: TOP, knee: 0, ratio: 20, attack: 0.002, release: 0.12 });
  all.disconnect();
  // A browser's compressor makes everything louder by 0.6 of what it takes at most (Web Audio, "computing the makeup gain"). This takes that back.
  all.connect(held).connect(new GainNode(ctx, { gain: 10 ** ((TOP * (1 - 1 / 20) * 0.6) / 20) })).connect(ctx.destination);
}

/** Volumes are stored as 0–10 steps. */
const level = (steps: number) => steps / 10;

/** The takes of each effect, by its name. */
export const TAKES = new Map<Sfx, string[]>();
for (const file of Object.keys(FILES)) TAKES.set(effectOf(file), [...(TAKES.get(effectOf(file)) ?? []), file]);
const last = new Map<Sfx, { take: string; at: number }>();
const APART = 35; // ms: a pack that barks at one moment is one bark after another, not one that is four times as loud
/** How loud each is beside the others; 1 if it isn't here. Steps are many, so they are soft. */
const LOUD: Partial<Record<Sfx, number>> = { 'step-grass': 0.2, 'step-leaves': 0.22, 'step-earth': 0.26, 'step-stone': 0.2, 'step-wood': 0.3, 'step-wet': 0.26, 'step-snow': 0.24, swing: 0.3, hit: 0.7, hurt: 0.8, bark: 0.65, swap: 0.4, ice: 0.4, freeze: 0.6, block: 0.5, deflect: 0.6, shot: 0.55, blade: 0.35, guard: 0.25, breath: 0.3, paws: 0.14, poof: 0.4, slowmo: 0.6, 'slowmo-end': 0.35, ready: 0.18, drone: 0.35, zap: 0.35, minigun: 0.35, work: 0.45, crack: 0.5, crumble: 0.7, pickup: 0.45, checkpoint: 0.45, solved: 0.5, secret: 0.5, chest: 0.6, complete: 0.6, 'bird-robin': 0.28, 'bird-blackbird': 0.32, 'bird-crow': 0.3, 'bird-owl': 0.35, 'bird-alarm': 0.4, wings: 0.3, 'ui-move': 0.3, 'ui-pick': 0.4 };
/** What must be heard: for so many seconds the music and nature make room. */
const FIRST: Partial<Record<Sfx, number>> = { hurt: 0.35, bark: 0.45, deflect: 0.4, freeze: 0.6, crumble: 0.6, slowmo: 0.8, checkpoint: 0.9, solved: 1, chest: 1.2, secret: 1.5, complete: 2.5 };

/** `at`: where on the picture it comes from, in the px of the scene; it is softer further off and sits on its own side. */
export function sfx(scene: Phaser.Scene, key: Sfx, at?: Vec, share = 1) {
  const all = TAKES.get(key), before = last.get(key), now = performance.now();
  if (!all || !settings.sfx || (before && now - before.at < APART)) return;
  const others = all.length > 1 ? all.filter((t) => t !== before?.take) : all, take = others[Math.floor(Math.random() * others.length)];
  if (!scene.cache.audio.exists(take)) return;
  last.set(key, { take, at: now });
  let volume = level(settings.sfx) * (LOUD[key] ?? 1) * share * (0.88 + Math.random() * 0.12), pan = 0;
  if (at) {
    const { centerX, centerY, width } = scene.cameras.main.worldView, x = (at.x - centerX) / width, y = (at.y - centerY) / width;
    (volume *= Math.max(0.15, 1 - Math.hypot(x, y))), (pan = Math.max(-0.7, Math.min(0.7, x * 1.4)));
  }
  first = Math.max(first, FIRST[key] ?? 0);
  const sound = scene.sound.add(take, { volume, pan, rate: all.length > 1 ? 0.94 + Math.random() * 0.12 : 1 });
  sound.once('complete', () => sound.destroy());
  if (hall && hall.gain.gain.value > 0.02) (sound as unknown as { pannerNode: StereoPannerNode | null }).pannerNode?.connect(hall.walls);
  sound.play();
}

// ---------- the walls around ----------
let hall: { walls: ConvolverNode; gain: GainNode } | undefined;
/** How much walls throw back of every effect, 0 to 1. The echo is made here, the first time there is one. */
function echo(scene: Phaser.Scene, much: number) {
  if (!hall) {
    const { context: ctx, destination } = scene.sound as Phaser.Sound.WebAudioSoundManager;
    if (!much || !ctx) return;
    const n = Math.round(ctx.sampleRate * 1.4), buffer = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: ctx.sampleRate });
    for (const c of [0, 1]) { const out = buffer.getChannelData(c); let low = 0; for (let i = Math.round(ctx.sampleRate * 0.012); i < n; i++) (low += (Math.random() * 2 - 1 - low) * (0.5 - (0.38 * i) / n)), (out[i] = low * (1 - i / n) ** 3.5); }
    hall = { walls: new ConvolverNode(ctx, { buffer }), gain: new GainNode(ctx, { gain: 0 }) };
    hall.walls.connect(hall.gain).connect(destination);
  }
  const { gain } = hall.gain;
  if (Math.abs(gain.value - much) > 0.005) gain.setTargetAtTime(much, hall.gain.context.currentTime, 0.15);
}

// ---------- making room ----------
const ROOM = 0.45, TALK = 0.6; // what is left of the music and nature beside something important, and while someone speaks
let first = 0, room = 1; // s still to make room, and how loud the rest is now
/** How loud everything but the effects may be now, 0 to 1. */
export const roomLeft = () => room;

const pack = (files: Record<string, unknown>) => Object.fromEntries(Object.entries(files as Record<string, string>).map(([path, url]) => [path.match(/([^/]+)\.ogg$/)![1], url]));
/** The music and the nature loops, made by `npm run sounds`. Each is fetched when it is first needed, so the game starts as fast as before. */
export const MUSIC_FILES = pack(import.meta.glob('./sounds/music/*.ogg', { eager: true, query: '?url', import: 'default' })) as Partial<Record<string, string>>;
export const LOOP_FILES = pack(import.meta.glob('./sounds/nature/*.ogg', { eager: true, query: '?url', import: 'default' })) as Partial<Record<string, string>>;

/** Calls `ready` once a sound is there, now or after fetching it. Never, if the scene ends first or there is no such file. */
export function fetchSound(scene: Phaser.Scene, key: string, url: string | undefined, ready: () => void) {
  if (scene.cache.audio.exists(key)) return ready();
  if (!url) return;
  scene.load.once(`filecomplete-audio-${key}`, ready);
  scene.load.audio(key, url);
  scene.load.start();
}

/** What is faded in over a piece as the mood changes: `<piece>-tense` and `<piece>-fight`, if it has them (LAYERS in art/sounds/music.mjs). */
export const LAYER_FILES = pack(import.meta.glob('./sounds/layers/*.ogg', { eager: true, query: '?url', import: 'default' })) as Partial<Record<string, string>>;

/** Under the effects and the voices of the level. */
export const UNDER = 0.6;
const PARTS = ['tense', 'fight'] as const;
type Part = (typeof PARTS)[number];
/** The music goes round Phaser's sounds, straight to its context: the layers of a piece have to keep time to the sample. */
interface Playing { key: string; ctx: AudioContext; all: GainNode; began: number; veil: BiquadFilterNode; base?: GainNode; parts: Partial<Record<Part | 'theme', GainNode>>; sources: AudioBufferSourceNode[] }
let music: Playing | undefined, wanted: string | undefined;
const mood: Record<Part, number> = { tense: 0, fight: 0 };

/** One file of a piece, round and round, in time with what already plays of it. */
function layer(m: Playing, buffer: AudioBuffer, gain: number) {
  const out = new GainNode(m.ctx, { gain }), source = new AudioBufferSourceNode(m.ctx, { buffer, loop: true });
  source.connect(out).connect(m.all);
  const now = m.ctx.currentTime + 0.05;
  source.start(now, (now - m.began) % buffer.duration);
  m.sources.push(source);
  return out;
}

/** Plays `key` on loop, replacing whatever played; the same track already playing just carries on. No key: silence. */
export function playMusic(scene: Phaser.Scene, key?: string) {
  if (music && music.key === key) return layers(scene, music); // a scene that ended may have stopped fetching them
  if (music) {
    const { all, ctx, sources } = music;
    all.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    for (const s of sources) s.stop(ctx.currentTime + 0.8);
  }
  (music = undefined), (wanted = key);
  const { context: ctx, destination } = scene.sound as Phaser.Sound.WebAudioSoundManager;
  if (!key || !ctx) return; // no Web Audio: no music
  fetchSound(scene, key, MUSIC_FILES[key], () => {
    if (wanted !== key || music) return; // something else was asked for while it loaded
    const m: Playing = (music = { key, ctx, all: new GainNode(ctx, { gain: level(settings.music) * UNDER }), began: ctx.currentTime + 0.05, veil: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: CLEAR, Q: 0.3 }), parts: {}, sources: [] });
    slowed = 0;
    m.all.connect(m.veil).connect(destination);
    m.base = layer(m, scene.cache.audio.get(key), 1 - mood.fight * STEP_BACK);
    layers(scene, m);
  });
}
function layers(scene: Phaser.Scene, m: Playing) {
  for (const part of PARTS) {
    const file = `${m.key}-${part}`;
    if (!m.parts[part]) fetchSound(scene, file, LAYER_FILES[file], () => { if (music === m) m.parts[part] ??= layer(m, scene.cache.audio.get(file), mood[part]); });
  }
}

const STEP_BACK = 0.45; // how much of the piece itself makes room for the fight
const CLEAR = 18000, SLOW = 700; // Hz: how much of the music comes through, usually and in slow-mo
/** How things stand, all from 0 to 1. `slow`: how far time has slowed. `echo`: how much the walls throw back. */
export interface Scenery { tense: number; fight: number; talk: boolean; slow: number; echo: number }
let slowed = 0;
/** Every frame of a level: only what changed reaches the sound. */
export function mixSound(scene: Phaser.Scene, dt: number, { tense, fight, talk, slow, echo: much }: Scenery) {
  echo(scene, much);
  first = Math.max(0, first - dt);
  const to = first ? ROOM : talk ? TALK : 1, was = room;
  room = Math.abs(to - room) < 0.005 ? to : room + (to - room) * (1 - Math.exp(-dt / (to < room ? 0.04 : 0.35)));
  if (!music) return;
  const { ctx, all, base, veil, parts } = music, now = ctx.currentTime;
  if (room !== was) all.gain.setTargetAtTime(level(settings.music) * UNDER * room, now, 0.02);
  if (Math.abs(slow - slowed) > 0.01) (slowed = slow), veil.frequency.setTargetAtTime(CLEAR * (SLOW / CLEAR) ** slow, now, 0.05);
  if (Math.abs(tense - mood.tense) + Math.abs(fight - mood.fight) < 0.004) return;
  (mood.tense = tense), (mood.fight = fight);
  for (const part of PARTS) parts[part]?.gain.setTargetAtTime(mood[part], now, 0.05);
  parts.theme?.gain.setTargetAtTime(1 - tense, now, 0.3);
  base?.gain.setTargetAtTime(1 - fight * STEP_BACK, now, 0.05);
}
/** The level stands still (a menu is over it): no drums under it, and nothing that waits for a sound to end. */
export function restSound(scene: Phaser.Scene) {
  first = 0;
  mixSound(scene, 9, { tense: 0, fight: 0, talk: false, slow: 0, echo: 0 });
}

/** The hidden theme, once, at the next place in the piece where it fits. */
export function whisper(scene: Phaser.Scene) {
  const m = music, fit = m && FITS[m.key as Track];
  if (m && fit) fetchSound(scene, 'theme', LAYER_FILES.theme, () => {
    if (music !== m) return;
    const { ctx } = m, whole = m.sources[0].buffer!.duration, when = ctx.currentTime + 0.1, gain = new GainNode(ctx, { gain: 1 - mood.tense });
    const source = new AudioBufferSourceNode(ctx, { buffer: scene.cache.audio.get('theme'), playbackRate: 2 ** (fit.move / 12) });
    source.connect(gain).connect(m.all);
    source.start(when + untilFit(fit, (when - m.began) % whole, whole));
    source.onended = () => { gain.disconnect(); if (m.parts.theme === gain) delete m.parts.theme; };
    m.parts.theme = gain;
    m.sources.push(source);
  });
}

/** After the music volume changes in Settings. */
export function updateMusicVolume() {
  music?.all.gain.setTargetAtTime(level(settings.music) * UNDER * room, music.ctx.currentTime, 0.02);
}
