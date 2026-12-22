// Sound (game flow blueprint §8): effects by what they're for, and one music track at a time, at the volumes in Settings.
// Drop a file named after a sound into src/audio/sounds/ (ui-move.ogg, hit.wav, …) and it plays; missing ones stay silent.
import type * as Phaser from 'phaser';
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
} as const;
export type Sfx = keyof typeof SFX;

/** Sound files in src/audio/sounds/, by name without extension. The music and the nature loops have folders of their own, below. */
export const FILES = Object.fromEntries(
  Object.entries(import.meta.glob('./sounds/*.{ogg,mp3,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.slice('./sounds/'.length).replace(/\.\w+$/, ''), url]),
);

export function preloadSounds(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(FILES)) scene.load.audio(key, url);
}

/** Volumes are stored as 0–10 steps. */
const level = (steps: number) => steps / 10;

export function sfx(scene: Phaser.Scene, key: Sfx) {
  if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: level(settings.sfx) });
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

/** Under the effects and the voices of the level. */
const UNDER = 0.6;
let music: Phaser.Sound.BaseSound | undefined, wanted: string | undefined;

/** Plays `key` on loop, replacing whatever played; the same track already playing just carries on. No key: silence. */
export function playMusic(scene: Phaser.Scene, key?: string) {
  if (music && music.key === key && music.isPlaying) return;
  music?.destroy();
  (music = undefined), (wanted = key);
  if (key) fetchSound(scene, key, MUSIC_FILES[key], () => {
    if (wanted !== key || music) return; // something else was asked for while it loaded
    music = scene.sound.add(key, { loop: true, volume: level(settings.music) * UNDER });
    music.play();
  });
}

/** After the music volume changes in Settings. */
export function updateMusicVolume() {
  (music as Phaser.Sound.WebAudioSound | undefined)?.setVolume(level(settings.music) * UNDER);
}
