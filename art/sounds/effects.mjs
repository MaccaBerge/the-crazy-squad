// The short sounds: steps, blows and barks. Most start from a recording in recordings/ (CC0, src/audio/sounds/CREDITS.md).
// Each comes in several takes, so the game never plays the same one twice in a row.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { add, bell, drum, filter, hz, random, RATE, ring, tick } from './dsp.mjs';
import { whistle } from './nature.mjs';

const recording = (name) => {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', fileURLToPath(new URL(`recordings/${name}.mp3`, import.meta.url)), '-f', 'f32le', '-ac', '1', '-ar', RATE, '-']);
  return new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
};
const pass = (kind, hz, x) => { const f = filter(kind); return x.map((v) => f(v, hz)); };
const mix = (seconds, ...parts) => { const out = ring(seconds); for (const [part, gain, at = 0] of parts) add(out, part.subarray(0, Math.max(0, out.length - Math.round(at * RATE))), at, gain); return out; };
/** Starts where it is first heard, ends softly, and is as loud as it can be: how loud it plays is the game's business. */
function finish(x, seconds) {
  const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), from = Math.max(0, x.findIndex((v) => Math.abs(v) > top * 0.03) - 40), out = x.slice(from, from + Math.round(seconds * RATE)), end = Math.round(out.length * 0.35);
  return out.map((v, i) => (v / top) * 0.85 * Math.min(1, i / 40, (out.length - i) / end));
}
const takes = (n, make) => Array.from({ length: n }, (_, i) => make(i, random(301 + i)));
const step = (what, i) => recording(`footstep_${what}_00${i}`);

/** Dry leaves giving way: a handful of tiny cracks. */
function rustle(rnd) {
  const out = ring(0.3);
  for (let i = 0; i < 26; i++) add(out, tick(1800 + rnd() * 5200, 0.012 + rnd() * 0.03, rnd).subarray(0, 1200), rnd() ** 1.5 * 0.2, 0.15 + rnd() * 0.5);
  return out;
}
/** Mud and water under a shoe: a few bubbles that close. */
function squelch(rnd) {
  const out = ring(0.3);
  for (let i = 0; i < 9; i++) {
    const f = 380 + rnd() * 1100, d = 0.012 + rnd() * 0.02, drop = ring(d * 4);
    let turn = 0;
    for (let k = 0; k < drop.length; k++) { const t = k / RATE; turn += (Math.PI * 2 * f * (1 + (0.4 * t) / d)) / RATE; drop[k] = Math.sin(turn) * Math.exp(-t / d) * Math.min(1, t / 0.002); }
    add(out, drop, 0.01 + rnd() * 0.13, 0.2 + rnd() * 0.5);
  }
  return out;
}
/** Something quick through the air. */
function whoosh(rnd, i) {
  const f = filter('band', 1.4), d = 0.2 + i * 0.02, out = ring(d);
  for (let k = 0; k < out.length; k++) { const p = k / out.length; out[k] = f(rnd() * 2 - 1, 500 + (1900 + i * 250) * Math.sin(Math.PI * p ** 0.7)) * Math.sin(Math.PI * p ** 0.8) ** 2; }
  return out;
}

/** A few bells one after another: [note, seconds in]. */
const chime = (seconds, notes, shine = 0.3) => mix(seconds, ...notes.map(([n, at]) => [bell(hz(n), Math.min(1.6, seconds - at), shine), 0.6, at]));
/** Air that sweeps from one pitch to another. */
function sweep(rnd, seconds, from, to) {
  const f = filter('band', 2.2), out = ring(seconds);
  for (let k = 0; k < out.length; k++) { const p = k / out.length; out[k] = f(rnd() * 2 - 1, from * (to / from) ** p) * Math.sin(Math.PI * p ** 0.6) ** 1.5; }
  return out;
}
/** Out of breath: out, in, out. */
function breath(rnd) {
  const out = ring(1.15);
  for (const [at, d, pitch, loud] of [[0, 0.32, 900, 1], [0.42, 0.24, 1700, 0.5], [0.72, 0.4, 800, 0.8]]) { const a = filter('band', 1.6); add(out, ring(d).map((_, k) => a(rnd() * 2 - 1, pitch) * Math.sin((Math.PI * k) / (d * RATE)) ** 1.3), at, loud); }
  return out;
}

/** Syllables one after another: [sound, s of rest after it, how loud]. */
const phrase = (parts) => { let at = 0; const put = parts.map(([part, rest, loud = 1]) => { const p = [part, loud, at]; at += part.length / RATE + rest; return p; }); return mix(at, ...put); };
const some = (n, make) => Array.from({ length: n }, (_, k) => make(k));
/** A crow: a hoarse voice, bent down at the end. */
function caw(rnd, d) {
  const out = ring(d), bands = [[1150, 5, 1], [1750, 6, 0.7], [2900, 5, 0.25]].map(([f, q, a]) => [filter('band', q), f, a]), pitch = 480 + rnd() * 60;
  let turn = 0;
  for (let k = 0; k < out.length; k++) {
    const p = k / out.length, was = turn;
    turn = (turn + (pitch * (1 + 0.16 * Math.sin(Math.PI * Math.min(1, p * 1.4)) - 0.12 * p) * (1 + 0.1 * (rnd() - 0.5))) / RATE) % 1;
    const src = (turn < was ? 7 : 0) + (rnd() * 2 - 1) * 0.7;
    out[k] = bands.reduce((s, [f, hz, a]) => s + f(src, hz * (1 - 0.12 * p)) * a, 0) * Math.sin(Math.PI * p ** 0.55) ** 0.8;
  }
  return out;
}
/** Wings that beat, quicker and softer as the bird gets away. */
function wings(rnd) {
  const out = ring(0.75), f = filter('band', 0.9);
  for (let k = 0; k < out.length; k++) { const t = k / RATE; out[k] = f(rnd() * 2 - 1, 900 + 900 * t) * Math.max(0, Math.sin(Math.PI * 2 * (11 * t + 3 * t * t))) ** 2.5 * Math.exp(-t * 3.2); }
  return out;
}

export const EFFECTS = {
  'step-grass': () => takes(5, (i) => finish(step('grass', i), 0.34)),
  'step-leaves': () => takes(5, (i, rnd) => finish(mix(0.4, [step('grass', i), 0.6], [step('carpet', i), 0.5], [rustle(rnd), 0.55, 0.015]), 0.36)),
  'step-earth': () => takes(5, (i) => finish(mix(0.3, [pass('low', 2600, step('carpet', i)), 1], [pass('low', 3500, step('grass', i)), 0.18]), 0.22)),
  'step-stone': () => takes(5, (i) => finish(step('concrete', i), 0.16)),
  'step-wood': () => takes(5, (i) => finish(step('wood', i), 0.28)),
  'step-wet': () => takes(5, (i, rnd) => finish(mix(0.35, [pass('low', 1800, step('carpet', i)), 0.8], [squelch(rnd), 0.55]), 0.3)),
  'step-snow': () => takes(5, (i) => finish(step('snow', i), 0.4)),
  swing: () => takes(3, (i, rnd) => finish(whoosh(rnd, i), 0.24)),
  hit: () => takes(5, (i) => finish(recording(`impactPunch_medium_00${i}`), 0.4)),
  hurt: () => takes(3, (i) => finish(recording(`impactSoft_heavy_00${i}`), 0.45)),
  bark: () => takes(4, (i) => { const [a, b] = ['barking_01', 'barking_02'].map(recording); return finish(i < 2 ? [a, b][i] : i === 2 ? mix(0.75, [a, 1], [b, 0.9, 0.34]) : mix(0.75, [b, 1], [b, 0.8, 0.32]), 0.75); }),
  swap: () => takes(2, (i) => finish(recording(`cloth${i + 1}`), 0.35)),
  ice: () => takes(3, (i) => finish(recording(`impactGlass_light_00${i}`), 0.4)),
  freeze: () => takes(2, (i) => finish(recording(`impactGlass_heavy_00${i}`), 0.9)),
  block: () => takes(3, (i) => finish(recording(`impactMetal_light_00${i}`), 0.35)),
  deflect: () => takes(2, (i) => finish(mix(0.7, [recording(`impactMetal_light_00${i}`), 0.7], [bell(1760 + i * 220, 0.7, 0.5), 0.6]), 0.7)),
  shot: () => takes(2, (i, rnd) => finish(mix(0.3, [drum(95 + i * 12, 0.28, rnd, 1.2), 1], [tick(2200, 0.05, rnd), 0.5]), 0.26)),
  blade: () => takes(3, (i, rnd) => finish(mix(0.4, [whoosh(rnd, i), 0.8], [recording(i % 2 ? 'knifeSlice2' : 'knifeSlice'), 0.35]), 0.32)),
  guard: () => takes(1, () => finish(recording('drawKnife1'), 0.35)),
  breath: () => takes(2, (_, rnd) => finish(breath(rnd), 1.15)),
  paws: () => takes(4, (i) => finish(pass('high', 700, step('carpet', i)), 0.09)),
  poof: () => takes(2, (i, rnd) => finish(mix(0.4, [sweep(rnd, 0.35, 900 + i * 200, 250), 1], [pass('low', 500, recording(`impactSoft_heavy_00${i}`)), 0.4]), 0.36)),
  slowmo: () => takes(1, (_, rnd) => finish(mix(1.1, [sweep(rnd, 0.9, 3200, 130), 1], [drum(44, 1, rnd, 0.05), 0.5, 0.05]), 1.1)),
  'slowmo-end': () => takes(1, (_, rnd) => finish(sweep(rnd, 0.4, 200, 3000), 0.4)),
  drone: () => takes(1, () => finish(recording('spaceEngineSmall_000'), 0.9)),
  zap: () => takes(3, (i) => finish(recording(`laserSmall_00${i}`), 0.25)),
  minigun: () => takes(4, (i, rnd) => finish(mix(0.2, ...[0, 0.05, 0.1].flatMap((at) => [[drum(120 + i * 6, 0.07, rnd, 1.6), 1, at], [tick(3000, 0.02, rnd), 0.6, at]])), 0.17)),
  work: () => takes(2, (i) => finish(recording(i ? 'metalLatch' : 'metalClick'), 0.4)),
  crack: () => takes(3, (i) => finish(recording(`impactMining_00${i}`), 0.4)),
  crumble: () => takes(2, (i) => finish(pass('low', 2400, recording(`explosionCrunch_00${i}`)), 0.9)),
  pickup: () => takes(2, (i) => finish(recording(`pluck_00${i + 1}`), 0.3)),
  ready: () => takes(1, () => finish(chime(0.6, [['B5', 0], ['E6', 0.07]], 0.15), 0.6)),
  checkpoint: () => takes(1, () => finish(mix(1.2, [recording('confirmation_002'), 0.4], [chime(1.2, [['E5', 0], ['B5', 0.12]]), 0.7]), 1.2)),
  // Birds, made like those of the nature loop (nature.mjs), but one at a time and close by.
  'bird-robin': () => takes(4, (_, rnd) => finish(phrase(some(9 + Math.floor(rnd() * 5), (k) => { const f = 3000 + rnd() * 2600; return [whistle(f, f * (0.8 + rnd() * 0.45), 0.05 + rnd() * 0.1, { bend: (rnd() - 0.5) * 900, warble: rnd() < 0.35 ? 220 : 0, speed: 38 }), 0.015 + rnd() * 0.05 + (k % 5 === 4 ? 0.12 : 0), 0.5 + rnd() * 0.5]; })), 1.7)),
  'bird-blackbird': () => takes(4, (_, rnd) => finish(phrase([...some(4 + Math.floor(rnd() * 2), () => { const f = 1600 + rnd() * 1000; return [whistle(f, f * (0.85 + rnd() * 0.35), 0.14 + rnd() * 0.18, { bend: (rnd() - 0.5) * 450, warble: rnd() < 0.25 ? 80 : 0 }), 0.03 + rnd() * 0.06]; }), ...some(4, () => { const f = 3800 + rnd() * 1800; return [whistle(f, f * 0.85, 0.04), 0.015, 0.25]; })]), 1.8)),
  'bird-crow': () => takes(3, (i, rnd) => finish(phrase(some(2 + (i % 2), () => [caw(rnd, 0.24 + rnd() * 0.06), 0.13 + rnd() * 0.05])), 1.2)),
  'bird-owl': () => takes(2, (i, rnd) => finish(phrase([[whistle(430, 400, 0.45, { bend: 25 }), 0.5], [whistle(395, 390, 0.12), 0.06, 0.6], [whistle(440, 385 - i * 10, 0.85, { bend: 20, warble: 14, speed: 9 + rnd() * 2 }), 0.02]]), 2)),
  'bird-alarm': () => takes(3, (_, rnd) => finish(phrase(some(6 + Math.floor(rnd() * 4), (k) => [whistle(3300 + rnd() * 250 + k * 40, 2700, 0.045, { bend: 500 }), 0.05 + 0.008 * k])), 1)),
  wings: () => takes(3, (_, rnd) => finish(wings(rnd), 0.7)),
  solved: () => takes(1, () => finish(mix(1.4, [recording('confirmation_003'), 0.4], [chime(1.4, [['G5', 0], ['B5', 0.1], ['E6', 0.2]]), 0.7]), 1.4)),
  secret: () => takes(1, () => finish(chime(1.8, [['E5', 0], ['F#5', 0.11], ['B5', 0.22], ['D6', 0.33], ['F#6', 0.44]]), 1.8)),
  chest: () => takes(1, () => finish(mix(1.6, [recording('doorOpen_1'), 0.6], [recording('handleCoins'), 0.6, 0.3], [chime(1.2, [['D6', 0], ['A6', 0.1]]), 0.35, 0.4]), 1.6)),
  complete: () => takes(1, () => finish(chime(2.6, [['D5', 0], ['F#5', 0.16], ['A5', 0.32], ['D6', 0.5], ['A5', 0.5], ['F#6', 0.74]]), 2.6)),
  'ui-move': () => takes(1, () => finish(recording('tick_001'), 0.08)),
  'ui-pick': () => takes(1, () => finish(recording('select_001'), 0.15)),
};
