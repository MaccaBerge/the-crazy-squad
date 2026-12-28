// The sounds round the squad in an isometric level: water, fires, wind, rain, birds and crickets, louder as you come closer.
// What is heard where is decided in world/levelSound.ts; this plays it.

import * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { settings } from '../save/storage';
import { TILE } from '../world/constants';
import type { IsoLevel } from '../world/isoTestLevel';
import { DEFAULT_SOUND, LOOPS, Soundscape, type Air, type LevelSound, type Loop, type Source } from '../world/levelSound';
import { fetchSound, LOOP_FILES, roomLeft } from './sound';

/** How loud each is at its loudest, so they sit under the music and the fighting. */
const MIX: Record<Loop, number> = { river: 0.45, falls: 0.6, wind: 0.5, fire: 0.8, rain: 0.55, birds: 0.4, crickets: 0.4, hum: 0.3, creak: 0.45, drip: 0.5 };
const EASE = 2.5; // how fast a sound comes and goes, per second
const CLEAR = 18000, DULL = 650; // Hz: how much of a sound comes through close by, and from far off or through a wall
const DUCK = 0.35; // what is left while the game is paused

export class Ambience {
  private readonly scape: Soundscape;
  private readonly playing = new Map<Loop, { sound?: Phaser.Sound.WebAudioSound; veil?: BiquadFilterNode; now: number }>();
  private readonly sound: LevelSound;

  constructor(private readonly scene: Phaser.Scene, level: IsoLevel) {
    this.sound = { ...(level.sound ?? DEFAULT_SOUND) };
    this.scape = new Soundscape(level.yard ?? level.grid, level.falls, [...(level.lights ?? []).filter((l) => l.kind === 'campfire').map((l) => ({ x: l.tx, y: l.ty })), ...(level.rooms ?? []).flatMap((r) => r.furniture.filter((t) => t.kind === 'fireplace'))], level.sounds ?? []);
    const { PAUSE, SHUTDOWN } = Phaser.Scenes.Events, duck = () => this.volumes(DUCK);
    scene.events.on(PAUSE, duck);
    scene.events.once(SHUTDOWN, () => { scene.events.off(PAUSE, duck); for (const p of this.playing.values()) p.sound?.destroy(); this.playing.clear(); });
  }

  /** The level editor can change this while the level runs. */
  tune(sound: LevelSound) { Object.assign(this.sound, sound); }

  /** Something was broken, opened or pushed: what is heard from it now. */
  replace(of: number, now?: Source) { this.scape.replace(of, now); }

  /** `at`: the squad's feet, in world px. `hush`: how quiet the animals have gone, 0 to 1 (mood.ts). */
  update(at: Vec, air: Air, dt: number, hush = 0) {
    const heard = this.scape.heard({ x: at.x / TILE, y: at.y / TILE }, air, this.sound.nature);
    for (const loop of LOOPS) {
      const { loud: open, pan, clear } = heard[loop], loud = loop === 'birds' || loop === 'crickets' ? open * (1 - hush) : open;
      let p = this.playing.get(loop);
      if (!p) {
        if (!loud) continue;
        this.playing.set(loop, (p = { now: 0 }));
        const mine = p, key = `loop:${loop}`;
        fetchSound(this.scene, key, LOOP_FILES[loop], () => {
          // Starts anywhere in the loop, so a level doesn't open with the same bird every time.
          mine.sound = this.scene.sound.add(key, { loop: true, volume: 0 }) as Phaser.Sound.WebAudioSound;
          mine.veil = veiled(mine.sound);
          mine.sound.play({ seek: Math.random() * mine.sound.duration });
        });
      }
      p.now += (loud - p.now) * Math.min(1, dt * EASE);
      if (!loud && p.now < 0.004) p.now = 0;
      if (!p.sound) continue;
      if (loud && p.veil) p.veil.frequency.value += (DULL * (CLEAR / DULL) ** clear - p.veil.frequency.value) * Math.min(1, dt * EASE);
      if (loud) p.sound.setPan(p.sound.pan + (pan - p.sound.pan) * Math.min(1, dt * EASE)); // while it fades it stays on its side
      if (p.now && p.sound.isPaused) p.sound.resume();
      else if (!p.now && p.sound.isPlaying) p.sound.pause();
    }
    this.volumes(roomLeft());
  }

  private volumes(share: number) {
    for (const [loop, { sound, now }] of this.playing) sound?.setVolume(now * MIX[loop] * share * settings.sfx / 10);
  }
}

/** Puts a filter in a sound's way out: from afar one hears the rush of a stream, and its drops only beside it. Phaser has no way to ask for one. */
function veiled(sound: Phaser.Sound.WebAudioSound): BiquadFilterNode | undefined {
  const { volumeNode, spatialNode, manager } = sound as unknown as { volumeNode: GainNode; spatialNode: PannerNode | null; manager: Phaser.Sound.WebAudioSoundManager };
  if (!spatialNode) return;
  const veil = new BiquadFilterNode(manager.context, { type: 'lowpass', frequency: DULL, Q: 0.4 });
  volumeNode.disconnect();
  volumeNode.connect(veil).connect(spatialNode);
  return veil;
}
