// The short sounds: steps, blows and barks. Most start from a recording in recordings/ (CC0, src/audio/sounds/CREDITS.md).
// Each comes in several takes, so the game never plays the same one twice in a row.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { add, bell, drum, filter, random, RATE, ring, tick } from './dsp.mjs';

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
};
