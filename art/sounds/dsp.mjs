// The building blocks of our own sounds: noise, filters, instruments and an echo. Everything is made in a ring, so what
// rings on past the end comes in again at the start and a loop has no seam. Seeded, so a build gives the same sound.

export const RATE = 44100, TAU = Math.PI * 2;

export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const ring = (seconds) => new Float32Array(Math.round(seconds * RATE));

/** Adds `part` to a ring, starting `at` seconds in. */
export function add(to, part, at, gain = 1) {
  const n = to.length, from = Math.round(at * RATE);
  for (let i = 0; i < part.length; i++) to[(((from + i) % n) + n) % n] += part[i] * gain;
}

/** A filter that can move: low, band and high at once (Andrew Simper's state variable filter). */
export function filter(kind, q = 0.707) {
  let a = 0, b = 0;
  const k = 1 / q;
  return (x, hz) => {
    const g = Math.tan(Math.PI * Math.min(Math.max(hz, 10), RATE * 0.45) / RATE), a1 = 1 / (1 + g * (g + k)), v3 = x - b, band = a1 * a + g * a1 * v3, low = b + g * band;
    (a = 2 * band - a), (b = 2 * low - b);
    return kind === 'low' ? low : kind === 'band' ? k * band : x - k * band - low;
  };
}
/** Noise that falls off towards the high notes, like most of nature (Paul Kellet's pink). */
export function pink(rnd) {
  let a = 0, b = 0, c = 0;
  return () => {
    const w = rnd() * 2 - 1;
    a = 0.99765 * a + w * 0.099046, b = 0.963 * b + w * 0.2965164, c = 0.57 * c + w * 1.0526913;
    return (a + b + c + w * 0.1848) * 0.22;
  };
}
/** Fills a ring from `make(t)`, which may remember things: the end is faded into the start. */
export function seamless(seconds, make, fade = 1.5) {
  const n = Math.round(seconds * RATE), f = Math.round(fade * RATE), out = new Float32Array(n), lead = new Float32Array(f);
  for (let i = 0; i < f; i++) lead[i] = make(i / RATE - fade);
  for (let i = 0; i < n; i++) out[i] = make(i / RATE);
  for (let i = 0; i < f; i++) { const k = (i / f) * Math.PI / 2, j = n - f + i; out[j] = out[j] * Math.cos(k) + lead[i] * Math.sin(k); }
  return out;
}
/** Slow, uneven swelling between 0 and 1 that comes round with the loop. */
export function swell(seconds, seed, cycles = [1, 2, 3, 5]) {
  const rnd = random(seed), parts = cycles.map((c) => [c, rnd() * TAU, 1 / Math.sqrt(c)]), all = parts.reduce((s, p) => s + p[2], 0);
  return (t) => 0.5 + 0.5 * parts.reduce((s, [c, p, a]) => s + a * Math.sin((TAU * c * t) / seconds + p), 0) / all;
}

// ---------- instruments: each gives one note ----------
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#4' in hertz. */
export function hz(note) {
  const [, n, sharp, octave] = note.match(/^([A-G])([#b]?)(-?\d)$/);
  return 440 * 2 ** ((NAMES[n] + (sharp === '#' ? 1 : sharp === 'b' ? -1 : 0) + (octave - 4) * 12 - 9) / 12);
}
const note = (seconds, f) => { const out = ring(seconds); for (let i = 0; i < out.length; i++) out[i] = f(i / RATE, i); return out; };
const ease = (t, d, end = 0.02) => Math.min(1, (d - t) / end);

/** A plucked string (Karplus and Strong). `soft` 0 to 1: a finger instead of a pick. */
export function pluck(f, d, rnd, soft = 0.5, ringing = 1) {
  const period = RATE / f - 0.5, n = Math.floor(period), frac = period - n, line = new Float32Array(n + 1), tone = filter('low');
  for (let i = 0; i <= n; i++) line[i] = tone(rnd() * 2 - 1, 900 + (1 - soft) * 6000 + f);
  const mean = line.reduce((s, x) => s + x, 0) / (n + 1);
  for (let i = 0; i <= n; i++) line[i] -= mean;
  let at = 0, last = 0;
  const keep = 0.5 ** (1 / (f * ringing * 0.9));
  return note(d, (t) => {
    const next = (at + 1) % (n + 1), x = line[next] * (1 - frac) + line[at] * frac;
    const y = (x + last) * 0.5 * keep;
    last = x, line[at] = y, at = next;
    return y * Math.min(1, t / 0.002) * ease(t, d, 0.08);
  });
}
/** A choir-like bed. Slow in, slow out. */
export function pad(f, d, dark = 0.5) {
  const parts = [-0.0032, 0.0011, 0.0036].flatMap((off, v) => [1, 2, 3, 4, 5].map((h) => [f * h * (1 + off), h ** (-1.3 - dark), v * 2.1 + h * 1.7]));
  const edge = Math.min(1.4, d * 0.4);
  return note(d, (t) => {
    const e = Math.min(1, t / edge, (d - t) / edge);
    let s = 0;
    for (const [w, a, p] of parts) s += a * Math.sin(TAU * w * t + p);
    return s * 0.2 * e * e * (3 - 2 * e);
  });
}
/** A wooden flute with some breath in it. */
export function flute(f, d, rnd) {
  const air = filter('band', 3);
  let turn = 0;
  return note(d + 0.12, (t) => {
    const e = Math.min(1, t / 0.07) * Math.min(1, Math.max(0, d + 0.12 - t) / 0.14), wide = Math.min(1, Math.max(0, t - 0.25) / 0.5);
    turn += (TAU * f * (1 + 0.0045 * wide * Math.sin(TAU * 4.9 * t))) / RATE;
    return e * (Math.sin(turn) + 0.22 * Math.sin(2 * turn) + 0.1 * Math.sin(3 * turn) + air(rnd() * 2 - 1, f * 2) * (0.05 + 0.25 * Math.exp(-t * 18))) * 0.6;
  });
}
/** Small metal: a music box (`shine` low) or a bell (`shine` high). */
export function bell(f, d, shine = 0.3) {
  return note(d, (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 2.2) + shine * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 6) + shine * 0.6 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 13)) * Math.min(1, t / 0.002) * ease(t, d, 0.1) * 0.7);
}
/** A thumb piano. */
export const kalimba = (f, d) => note(d, (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 3.4) + 0.3 * Math.sin(TAU * f * 5.8 * t) * Math.exp(-t * 28) + 0.12 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 7)) * Math.min(1, t / 0.003) * ease(t, d, 0.08) * 0.8);
export const bass = (f, d) => note(d, (t) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t) + 0.12 * Math.sin(TAU * 3 * f * t)) * Math.min(1, t / 0.012) * Math.exp(-t * 1.1) * ease(t, d, 0.06) * 0.7);
export function drum(f, d, rnd, skin = 0.25) {
  const thud = filter('low');
  let turn = 0;
  return note(d, (t) => { turn += (TAU * f * (1 + 1.6 * Math.exp(-t * 32))) / RATE; return (Math.sin(turn) * Math.exp(-t * (5 / d)) + skin * thud(rnd() * 2 - 1, 1800) * Math.exp(-t * 45)) * ease(t, d); });
}
export function tick(f, d, rnd) { const c = filter('band', 2.5); return note(d, (t) => c(rnd() * 2 - 1, f) * Math.exp(-t * (6 / d)) * Math.min(1, t / 0.001)); }

/** A room round a stereo ring: eight echoes that feed each other. It has been ringing for a loop already when it starts. */
export function room([left, right], size = 1, damp = 3500) {
  const n = left.length, lengths = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((l) => Math.round(l * size * 1.4));
  const lines = lengths.map((l) => new Float32Array(l)), at = lengths.map(() => 0), lows = lengths.map(() => 0), k = 1 - Math.exp((-TAU * damp) / RATE);
  const out = [new Float32Array(n), new Float32Array(n)], x = new Float32Array(8);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < 8; j++) { lows[j] += k * (lines[j][at[j]] - lows[j]); x[j] = lows[j]; sum += x[j]; }
    for (let j = 0; j < 8; j++) { lines[j][at[j]] = (x[j] - sum / 4) * 0.83 + (j % 2 ? right[i] : left[i]) * 0.35; at[j] = (at[j] + 1) % lengths[j]; }
    if (pass) (out[0][i] = x[0] + x[2] - x[4] + x[6]), (out[1][i] = x[1] - x[3] + x[5] + x[7]);
  }
  return out;
}

/** Brings a sound to a loudness (in dB, deep rumble left out as the ear does) and rounds off the few peaks over it. */
export function level(channels, db) {
  let sum = 0;
  for (const c of channels) { const ear = filter('high', 0.6); for (const x of c) sum += ear(x, 220) ** 2; }
  const gain = 10 ** (db / 20) / Math.sqrt(sum / channels.length / channels[0].length);
  return channels.map((c) => c.map((x) => { const y = x * gain, a = Math.abs(y); return a < 0.6 ? y : Math.sign(y) * (0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); }));
}
