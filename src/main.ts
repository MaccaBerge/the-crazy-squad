import { profileValley } from './valleyPerf';
import { DensityScene } from "./scenes/DensityScene";
import * as Phaser from 'phaser';
import { CabinScene } from './scenes/CabinScene';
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
import { tuningPanel, tuningSection } from './tuning';
import { ICE, SHOT } from './combat/shots';
import { BLADE } from './combat/blade';
import { MINIGUN } from './abilities/minigun';
import { DRONE } from './abilities/drone';
import { wholeTextures } from './fx/wholeTextures';
import { startNumbers } from './numbers';
import { fitView, viewSize } from './view';
import { useMine, useTrial } from './library/mine';

const density = ["density", "terrain"].includes(new URLSearchParams(location.search).get("map") ?? "");
const [width, height, zoom] = density ? [768, 512, 1] : viewSize();

// The level that is open in the editor may have art that only this computer has yet.
if (new URLSearchParams(location.search).get("level") === "draft") await useMine(), useTrial();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width,
  height,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#2d5a27',
  scale: { mode: density ? Phaser.Scale.FIT : Phaser.Scale.NONE, zoom, autoCenter: Phaser.Scale.CENTER_BOTH },
  callbacks: { postBoot: wholeTextures },
  physics: { default: 'arcade' },
  scene: density ? [DensityScene] : [PreloadScene, TitleScene, LevelSelectScene, LevelScene, HudScene, CabinScene, PauseScene, DownScene, SettingsScene, CreditsScene, CompleteScene], // the first one starts
});
const perf = new URLSearchParams(location.search).get('perf');
if (perf && new URLSearchParams(location.search).get('map') === 'iso') {
  profileValley(game,perf);
}
startNumbers();
// The level editor plays its draft in a frame, and lets it wait while something is written over it.
if (window.parent !== window) addEventListener('message', (e) => { if (e.source === window.parent && e.origin === location.origin && typeof e.data?.hold === 'boolean') e.data.hold ? game.loop.sleep() : game.loop.wake(); });
if (!density) addEventListener('resize', () => fitView(game));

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

// The squad's own numbers, to tune in play (characters blueprint §3).
tuningSection(panel, 'Marcus: blade', BLADE, { deflect: [0.05, 0.4, 0.01], rearm: [0, 1, 0.05], spinHold: [0.1, 1, 0.05], spinCooldown: [0, 5, 0.1], dashCooldown: [0, 3, 0.1] });
tuningSection(panel, 'Marcus: guard', SHOT, { guardSlow: [0.1, 1, 0.05], blockShot: [0, 0.5, 0.01], blockBite: [0, 0.5, 0.01], speed: [40, 300, 5], every: [0.3, 6, 0.1] });
tuningSection(panel, 'Marcus: drones', DRONE, { damage: [1, 30, 1], every: [0.1, 2, 0.05], hunt: [40, 250, 5], speed: [40, 300, 5] });
tuningSection(panel, 'Kristian: mini-gun', MINIGUN, { spinUp: [0, 1, 0.05], rate: [2, 30, 1], damage: [1, 15, 1], spread: [0, 30, 1], speed: [100, 600, 10], range: [40, 300, 5], push: [0, 150, 5], walk: [0.1, 1, 0.05], turn: [1, 20, 0.5] });
tuningSection(panel, 'Jonas: ice', ICE, { speed: [80, 400, 5], damage: [1, 40, 1], life: [0.2, 2, 0.05], bounces: [0, 6, 1], keep: [0.3, 1, 0.05], out: [1, 8, 1], aim: [0, 300, 10], chill: [0, 4, 0.1], slow: [0.1, 1, 0.05], bigSpeed: [60, 400, 5], bigRange: [40, 300, 5], burst: [8, 80, 1], freeze: [0.5, 8, 0.25] });
