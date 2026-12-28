// Sound (game flow blueprint §8): effects by what they're for, and one music track at a time, at the volumes in Settings.
// Drop a file named after a sound into src/audio/sounds/ (ui-move.ogg, hit.wav, …) and it plays; missing ones stay silent.
// Several takes of one (hit-1.ogg, hit-2.ogg, …) take turns, so it never sounds like a machine.
import type * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { settings } from '../save/storage';

/** Every effect the game plays, and when. */
export const SFX = {
  'ui-move': 'menu cursor moves',
  'ui-pick': 'menu item picked',
  swap: 'a squad member swaps in',
  swing: 'an attack swing starts',
  hit: 'an attack lands on a dog',
  hurt: 'the active squad member is hit',
  bark: 'a dog spots you',
  checkpoint: 'a checkpoint is reached',
  pickup: 'a treat is picked up',
  complete: 'the level is complete',
  slowmo: "Christian's slow-mo starts",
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
export const FILES = Object.fromEntries(
  Object.entries(import.meta.glob('./sounds/{,effects/}*.{ogg,mp3,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.match(/([^/]+)\.\w+$/)![1], url]),
);

export function preloadSounds(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(FILES)) scene.load.audio(key, url);
}

/** Volumes are stored as 0–10 steps. */
const level = (steps: number) => steps / 10;

/** The takes of each effect, by its name. */
export const TAKES = new Map<Sfx, string[]>();
for (const file of Object.keys(FILES)) { const key = file.replace(/-\d+$/, '') as Sfx; TAKES.set(key, [...(TAKES.get(key) ?? []), file]); }
const last = new Map<Sfx, string>();
/** How loud each is beside the others; 1 if it isn't here. Steps are many, so they are soft. */
const LOUD: Partial<Record<Sfx, number>> = { 'step-grass': 0.2, 'step-leaves': 0.22, 'step-earth': 0.26, 'step-stone': 0.2, 'step-wood': 0.3, 'step-wet': 0.26, 'step-snow': 0.24, swing: 0.3, hit: 0.7, hurt: 0.8, bark: 0.65, swap: 0.4, ice: 0.4, freeze: 0.6, block: 0.5, deflect: 0.6, shot: 0.55 };

/** `at`: where on the picture it comes from, in the px of the scene; it is softer further off and sits on its own side. */
export function sfx(scene: Phaser.Scene, key: Sfx, at?: Vec, share = 1) {
  const all = TAKES.get(key);
  if (!all || !settings.sfx) return;
  const others = all.length > 1 ? all.filter((t) => t !== last.get(key)) : all, take = others[Math.floor(Math.random() * others.length)];
  if (!scene.cache.audio.exists(take)) return;
  last.set(key, take);
  let volume = level(settings.sfx) * (LOUD[key] ?? 1) * share * (0.88 + Math.random() * 0.12), pan = 0;
  if (at) {
    const { centerX, centerY, width } = scene.cameras.main.worldView, x = (at.x - centerX) / width, y = (at.y - centerY) / width;
    (volume *= Math.max(0.15, 1 - Math.hypot(x, y))), (pan = Math.max(-0.7, Math.min(0.7, x * 1.4)));
  }
  scene.sound.play(take, { volume, pan, rate: all.length > 1 ? 0.94 + Math.random() * 0.12 : 1 });
}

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
const UNDER = 0.6;
const PARTS = ['tense', 'fight'] as const;
type Part = (typeof PARTS)[number];
/** The music goes round Phaser's sounds, straight to its context: the layers of a piece have to keep time to the sample. */
interface Playing { key: string; ctx: AudioContext; all: GainNode; began: number; base?: GainNode; parts: Partial<Record<Part, GainNode>>; sources: AudioBufferSourceNode[] }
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
    const m: Playing = (music = { key, ctx, all: new GainNode(ctx, { gain: level(settings.music) * UNDER }), began: ctx.currentTime + 0.05, parts: {}, sources: [] });
    m.all.connect(destination);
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
/** How much of each layer is heard, 0 to 1. Every frame: only what changed reaches the sound. */
export function musicMood(tense: number, fight: number) {
  if (Math.abs(tense - mood.tense) + Math.abs(fight - mood.fight) < 0.004) return;
  (mood.tense = tense), (mood.fight = fight);
  if (!music) return;
  const now = music.ctx.currentTime;
  for (const part of PARTS) music.parts[part]?.gain.setTargetAtTime(mood[part], now, 0.05);
  music.base?.gain.setTargetAtTime(1 - fight * STEP_BACK, now, 0.05);
}

/** After the music volume changes in Settings. */
export function updateMusicVolume() {
  music?.all.gain.setTargetAtTime(level(settings.music) * UNDER, music.ctx.currentTime, 0.02);
}
