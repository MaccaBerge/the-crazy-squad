// Water, wind, fire and animals, made from noise. No recordings, so nobody else's rights.
import { add, filter, level, pink, random, RATE, ring, room, seamless, swell, TAU } from './dsp.mjs';

/** One small bubble closing: a tone that rises as it dies. Water is thousands of these. */
function bubble(f, d, rise) {
  const out = ring(d * 5);
  let turn = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE; turn += (TAU * f * (1 + rise * t / d)) / RATE; out[i] = Math.sin(turn) * Math.exp(-t / d) * Math.min(1, t / 0.0015); }
  return out;
}
function bubbles(to, rnd, perSecond, [low, high], loud) {
  const s = to.length / RATE;
  for (let i = 0; i < s * perSecond; i++) { const f = low * (high / low) ** rnd(); add(to, bubble(f, 0.006 + 12 / f * (0.5 + rnd()), 0.1 + rnd() * 0.5), rnd() * s, loud * rnd() ** 2 * Math.sqrt(low / f)); }
}
/** Noise through one or more moving bands: [kind, hertz(t), loudness(t), q]. */
function air(seconds, seed, bands) {
  const src = pink(random(seed)), fs = bands.map(([kind, , , q]) => filter(kind, q));
  return seamless(seconds, (t) => { const x = src(); return bands.reduce((s, [, f, a], i) => s + fs[i](x, f(t)) * a(t), 0); });
}

function river() {
  const s = 20, one = (seed) => {
    const go = swell(s, seed, [2, 3, 5, 9]), out = air(s, seed + 1, [['band', () => 420, (t) => 0.5 + 0.25 * go(t), 0.6], ['band', (t) => 1100 + 500 * go(t), (t) => 0.22 + 0.2 * go(t), 0.8], ['high', () => 3500, () => 0.05, 0.7]]);
    const rnd = random(seed + 2);
    bubbles(out, rnd, 70, [350, 1600], 0.5), bubbles(out, rnd, 9, [180, 420], 0.5);
    return out;
  };
  return level([one(11), one(21)], -22);
}
function falls() {
  const s = 14, one = (seed) => { const go = swell(s, seed, [3, 5, 8, 13]); return air(s, seed + 1, [['low', () => 260, (t) => 0.5 + 0.15 * go(t), 0.7], ['band', () => 900, () => 0.9, 0.5], ['high', () => 2200, (t) => 0.38 + 0.1 * go(t), 0.6]]); };
  return level([one(31), one(41)], -24);
}
function wind() {
  const s = 32, gust = swell(s, 5, [1, 2, 3, 5]), one = (seed) => {
    const own = swell(s, seed, [2, 5, 7, 11]), g = (t) => 0.75 * gust(t) + 0.25 * own(t);
    return air(s, seed + 1, [['band', (t) => 260 + 520 * g(t), (t) => 0.25 + 1.3 * g(t) ** 2, 1.1], ['band', (t) => 620 + 900 * g(t), (t) => 0.35 * g(t) ** 3, 5], ['high', () => 2400, (t) => 0.3 * g(t) ** 2, 0.7]]); // the last: leaves
  };
  return level([one(51), one(61)], -23);
}
function fire() {
  const s = 24, rnd = random(71), burn = swell(s, 72, [3, 4, 7, 11]);
  const out = air(s, 73, [['low', () => 200, (t) => 0.22 + 0.2 * burn(t), 0.7], ['band', () => 480, (t) => 0.16 + 0.14 * burn(t), 0.7], ['high', () => 3000, () => 0.06, 0.7]]);
  const snap = (f, d) => { const b = filter('band', 1.5), o = ring(d * 6); for (let i = 0; i < o.length; i++) o[i] = b(rnd() * 2 - 1, f) * Math.exp(-i / RATE / d); return o; };
  // Crackles come in little runs, with a big pop now and then.
  for (let i = 0; i < 75; i++) { const t = rnd() * s, run = 1 + Math.floor(rnd() ** 2 * 9); for (let k = 0; k < run; k++) add(out, snap(1200 + rnd() * 4200, 0.0015 + rnd() * 0.004), t + k * (0.02 + rnd() * 0.07), 0.35 + rnd() * 1.1); }
  for (let i = 0; i < 9; i++) add(out, snap(500 + rnd() * 900, 0.012 + rnd() * 0.012), rnd() * s, 1.8);
  return level([out], -27);
}
function rain() {
  const s = 16, one = (seed) => {
    const go = swell(s, seed, [3, 5, 7]), rnd = random(seed + 2), out = air(s, seed + 1, [['high', () => 1700, (t) => 0.5 + 0.12 * go(t), 0.6], ['band', () => 700, () => 0.3, 0.6]]);
    const drop = (f) => { const b = filter('band', 3), o = ring(0.02); for (let i = 0; i < o.length; i++) o[i] = b(rnd() * 2 - 1, f) * Math.exp(-i / RATE / 0.003); return o; };
    for (let i = 0; i < s * 160; i++) add(out, drop(1500 + rnd() * 5000), rnd() * s, rnd() ** 3 * 1.6);
    bubbles(out, rnd, 25, [900, 2600], 0.25);
    return out;
  };
  return level([one(81), one(91)], -26);
}

/** One whistled syllable, from one pitch to another by way of a bend, with a fast warble if wanted. */
export function whistle(from, to, d, { bend = 0, warble = 0, speed = 28 } = {}) {
  const out = ring(d);
  let turn = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE, k = t / d; turn += (TAU * (from + (to - from) * k + bend * Math.sin(Math.PI * k) + warble * Math.sin(TAU * speed * t))) / RATE; out[i] = (Math.sin(turn) + 0.08 * Math.sin(2 * turn)) * Math.sin(Math.PI * k ** 0.6) ** 1.2; }
  return out;
}
/** Puts calls round the listener, in a wood that answers. */
function wood(seconds, calls, wet) {
  const dry = [ring(seconds), ring(seconds)], far = [ring(seconds), ring(seconds)];
  for (const [part, at, pan, loud, away] of calls) [0, 1].forEach((c) => { const g = loud * Math.cos((c ? 1 - pan : 1 + pan) * Math.PI / 4); add(dry[c], part, at, g * (1 - away)), add(far[c], part, at, g * away); });
  const echo = room(far.map((f, c) => f.map((x, i) => x + dry[c][i] * 0.35)), 1.5, 5000);
  return dry.map((d, c) => d.map((x, i) => x + echo[c][i] * wet));
}
function birds() {
  const s = 44, rnd = random(101), calls = [], put = (at, pan, loud, away, parts) => { let t = at; for (const [part, gap] of parts) calls.push([part, t, pan, loud, away]), (t += part.length / RATE + gap); };
  for (let i = 0; i < 6; i++) { // a great tit: two notes, over and over
    const f = 3900 + rnd() * 500, n = 2 + Math.floor(rnd() * 3);
    put(rnd() * s, rnd() * 2 - 1, 0.5, 0.3 + rnd() * 0.5, Array.from({ length: n * 2 }, (_, k) => [whistle(k % 2 ? f * 0.76 : f, k % 2 ? f * 0.74 : f * 0.98, 0.13), 0.05]));
  }
  for (let i = 0; i < 5; i++) { // a willow warbler: a falling run
    const f = 4600 + rnd() * 500, n = 9 + Math.floor(rnd() * 5);
    put(rnd() * s, rnd() * 2 - 1, 0.42, 0.4 + rnd() * 0.4, Array.from({ length: n }, (_, k) => { const g = f * (1 - 0.045 * k); return [whistle(g * 1.12, g * 0.92, 0.07 + k * 0.006, { bend: 150 }), 0.035 + k * 0.004]; }));
  }
  for (let i = 0; i < 5; i++) { // a blackbird: slow, low phrases
    put(rnd() * s, rnd() * 2 - 1, 0.6, 0.45 + rnd() * 0.4, Array.from({ length: 4 + Math.floor(rnd() * 3) }, () => { const f = 1700 + rnd() * 1100; return [whistle(f, f * (0.85 + rnd() * 0.35), 0.12 + rnd() * 0.2, { bend: (rnd() - 0.5) * 500, warble: rnd() < 0.3 ? 90 : 0 }), 0.03 + rnd() * 0.07]; }));
  }
  for (let i = 0; i < 9; i++) put(rnd() * s, rnd() * 2 - 1, 0.25, 0.5, Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => [whistle(5200, 6400, 0.045, { bend: 500 }), 0.12]));
  return level(wood(s, calls, 0.5), -30);
}
function crickets() {
  const s = 20, rnd = random(111), calls = [];
  // Each sits in its place and keeps its own time, a whole number of chirps to the loop.
  for (let i = 0; i < 7; i++) {
    const f = 3900 + rnd() * 900, n = 14 + Math.floor(rnd() * 16), off = rnd() * s, pan = rnd() * 2 - 1, loud = 0.12 + rnd() * 0.3, pulses = 3 + Math.floor(rnd() * 2), away = 0.3 + rnd() * 0.5;
    for (let k = 0; k < n; k++) { if (rnd() < 0.12) continue; for (let p = 0; p < pulses; p++) calls.push([whistle(f, f * 0.99, 0.016), off + (k * s) / n + p * 0.032, pan, loud * (0.7 + 0.3 * p / pulses), away]); }
  }
  // The even hum of all the ones further off.
  const hum = random(112), b = [filter('band', 14), filter('band', 14)], field = b.map((f) => seamless(s, (t) => f(hum() * 2 - 1, 4300) * (0.6 + 0.4 * Math.sin(TAU * 17 * t))));
  return level(wood(s, calls, 0.35).map((c, i) => c.map((x, k) => x + field[i][k] * 0.05)), -33);
}

/** A machine that is on: a low, even note with a slow beat in it. */
function hum() {
  const s = 12, one = (seed, off) => { // whole numbers of turns to the loop, so it has no seam
    const go = swell(s, seed, [1, 2, 3]), tones = [[100, 0.5], [150, 0.16], [200, 0.3], [300, 0.1], [400, 0.05]].flatMap(([f, a]) => [[f, a], [f + (off + 2) / s, a * 0.6]]), src = pink(random(seed)), low = filter('band', 1.2);
    return seamless(s, (t) => tones.reduce((x, [f, a]) => x + a * Math.sin(TAU * f * t), 0) * (0.75 + 0.25 * go(t)) + low(src(), 700) * 0.12);
  };
  return level([one(121, 0), one(122, 1)], -28);
}
/** Old wood that gives a little: short runs of ticks that slide in pitch, with a long rest between. */
function creak() {
  const s = 26, rnd = random(131), calls = [];
  for (let i = 0; i < 9; i++) {
    const at = (i + rnd() * 0.7) * (s / 9), d = 0.35 + rnd() * 0.8, f = 260 + rnd() * 260, up = rnd() < 0.5 ? 1.35 : 0.75, part = ring(d + 0.1), body = filter('band', 7), high = filter('band', 5);
    let turn = 0;
    for (let n = 0; n < part.length; n++) { const t = n / RATE, k = Math.min(1, t / d), was = Math.floor(turn); turn += (34 + 60 * k * (up > 1 ? 1 : 0.4) + 14 * Math.sin(k * 9 + i)) / RATE; const tick = Math.floor(turn) > was ? 9 + rnd() * 5 : 0; part[n] = (body(tick, f * (1 + (up - 1) * k)) + 0.5 * high(tick, f * 3.1 * (1 + (up - 1) * k))) * Math.sin(Math.PI * Math.min(1, k)) ** 0.7; }
    calls.push([part, at, rnd() - 0.5, 0.5 + rnd() * 0.5, 0.25]);
  }
  return level(wood(s, calls, 0.25), -30);
}
/** Drops that fall into a little water, one at a time, in a place that answers. */
function drip() {
  const s = 18, rnd = random(141), calls = [];
  for (let i = 0; i < 15; i++) { const f = 650 + rnd() * 900, at = (i + rnd() * 0.8) * (s / 15), pan = rnd() - 0.5, loud = 0.4 + rnd() * 0.6; calls.push([bubble(f, 0.03 + rnd() * 0.02, 0.35), at, pan, loud, 0.35]); if (rnd() < 0.5) calls.push([bubble(f * 1.7, 0.012, 0.2), at + 0.07 + rnd() * 0.05, pan, loud * 0.4, 0.4]); }
  return level(wood(s, calls, 0.6), -32);
}

export const NATURE = { river, falls, wind, fire, rain, birds, crickets, hum, creak, drip };
