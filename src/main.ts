import * as Phaser from 'phaser';
import { HudScene } from './scenes/HudScene';
import { LevelScene, tuning } from './scenes/LevelScene';
import { CompleteScene } from './scenes/CompleteScene';
import { CreditsScene } from './scenes/CreditsScene';
import { DownScene } from './scenes/DownScene';
import { PauseScene } from './scenes/PauseScene';
import { PreloadScene } from './scenes/PreloadScene';
import { SettingsScene } from './scenes/SettingsScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { TitleScene } from './scenes/TitleScene';
import { WEATHER } from './nature/weather';
import { tuningPanel } from './tuning';

// Each game pixel covers a whole number of screen pixels (in-between sizes draw pixels unevenly wide).
// The shorter side shows at least VIEW px of the world, the longer side more, so any screen shape fills.
const VIEW = 240;
const viewSize = (): [number, number, number] => {
  const dpr = devicePixelRatio, s = Math.max(1, Math.floor((Math.min(innerWidth, innerHeight) * dpr) / VIEW));
  return [Math.floor((innerWidth * dpr) / s), Math.floor((innerHeight * dpr) / s), s / dpr];
};
const [width, height, zoom] = viewSize();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width,
  height,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#2d5a27',
  scale: { mode: Phaser.Scale.NONE, zoom, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade' },
  scene: [PreloadScene, TitleScene, LevelSelectScene, LevelScene, HudScene, PauseScene, DownScene, SettingsScene, CreditsScene, CompleteScene], // the first one starts
});
addEventListener('resize', () => {
  const [w, h, z] = viewSize();
  game.scale.setGameSize(w, h);
  game.scale.setZoom(z);
});

const { panel, sync } = tuningPanel(tuning, {
  walkSpeed: [20, 300, 5],
  accel: [100, 6000, 100],
  decel: [100, 6000, 100],
  cameraLerp: [0.02, 1, 0.01],
  lookahead: [0, 48, 1],
  swapCooldown: [0, 10, 0.5],
  iframes: [0, 2, 0.05],
  hitstop: [0, 200, 5],
  heavyHitstop: [0, 200, 5],
  packSpace: [0, 60, 1],
  packPush: [0, 5, 0.1],
  packRing: [0, 40, 1],
  warnRange: [0, 400, 10],
  swapSafe: [0, 1, 0.05],
  sprintSpeed: [20, 300, 5],
  drainTime: [0.5, 10, 0.25],
  regenTime: [0.5, 10, 0.25],
  regenDelay: [0, 3, 0.1],
  recoverAt: [0, 1, 0.05],
  exhaustTime: [0, 5, 0.1],
  exhaustSlow: [0.2, 1, 0.05],
  animSpeed: [0.25, 3, 0.05],
  slowmo: [0.05, 1, 0.05],
  slowmoSpeed: [1, 3, 0.1],
  slowmoAttack: [1, 3, 0.1],
  lunge: [0, 2, 0.1],
  speedLightning: [0, 1, 1],
  ghostGap: [1, 20, 1],
  aimHelp: [0, 1, 1],
  aimCone: [0, 90, 5],
  aimRange: [0, 40, 1],
  aimPull: [0, 30, 1],
  ghostAlpha: [0.05, 1, 0.05],
  fxShockwave: [0, 1, 1],
  waveRadius: [40, 320, 10],
  waveStrength: [0, 12, 1],
  waveMs: [100, 1500, 50],
  fxShimmer: [0, 1, 1],
  shimmerStrength: [0, 4, 1],
  boltGrow: [20, 1000, 20],
  boltLinger: [20, 1000, 20],
  boltEvery: [20, 500, 10],
  windBase: [0, 1, 0.05],
  windGust: [0, 1, 0.05],
  gustEvery: [1, 20, 0.5],
  windDir: [0, 359, 5],
  windVeer: [0, 90, 5],
});

// Weather preset switch: loads a preset's values into the wind sliders.
const preset = document.createElement('select');
preset.append(new Option('weather preset…', ''), ...Object.keys(WEATHER).map((name) => new Option(name)));
preset.onchange = () => {
  if (preset.value) Object.assign(tuning, WEATHER[preset.value as keyof typeof WEATHER]);
  sync();
  preset.blur();
};
panel.append(preset);
