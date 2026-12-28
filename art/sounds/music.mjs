// The music, written here as notes: 'D4:1 -:.5 F#4:1.5' is a note, a rest and a note, in beats. Each piece comes round to
// its own start, so it loops without a gap.
import { add, bass, bell, drum, flute, hz, kalimba, level, pad, pluck, random, ring, room, tick } from './dsp.mjs';

const CHORDS = { D: 'D3 A3 D4 F#4', 'A/C#': 'C#3 A3 C#4 E4', Bm: 'B2 F#3 B3 D4', G: 'G2 D3 G3 B3', 'F#m': 'F#2 C#3 F#3 A3', A: 'A2 E3 A3 C#4', Em: 'E2 B2 G3 B3', Em9: 'E2 B2 G3 F#4', D6: 'D3 A3 B3 F#4', Am9: 'A2 E3 G3 B3', C: 'C3 G3 C4 E4', Cmaj: 'C3 G3 B3 E4',
  'G^': 'G2 D3 B3 F#4', 'A/G': 'G2 E3 A3 C#4', Dm: 'D2 A2 D3 F3', Bb: 'Bb1 F2 Bb2 D3', F: 'F2 C3 F3 A3', Gm: 'G2 D3 G3 Bb3', A7: 'A1 E2 C#3 G3', Cm: 'C3 G3 C4 Eb4', Ab: 'Ab2 Eb3 Ab3 C4', Fm: 'F2 C3 Ab3 C4', G7: 'G2 D3 F3 B3' };
const chord = (name) => CHORDS[name].split(' ').map(hz);

/** A piece in the making: `bars` of `beats`, at a tempo. */
function piece(tempo, beats, bars, seed) {
  const beat = 60 / tempo, s = beats * bars * beat, rnd = random(seed), dry = [ring(s), ring(s)], wet = [ring(s), ring(s)];
  /** Puts a note `at` beats in. `pan` -1 to 1, `echo` 0 to 1. A little unevenness, as from a hand. */
  const put = (part, at, loud, pan = 0, echo = 0.3, loose = 0.008) => {
    const t = at * beat + (rnd() - 0.5) * loose, g = loud * (0.92 + rnd() * 0.16);
    [0, 1].forEach((c) => { const k = g * Math.cos((c ? 1 - pan : 1 + pan) * Math.PI / 4); add(dry[c], part, t, k), add(wet[c], part, t, k * echo); });
  };
  const tune = (from, notes, play) => { let at = from; for (const n of notes.trim().split(/\s+/)) { const [name, d] = n.split(':'); if (name !== '-') play(hz(name), +d * beat, at); at += +d; } };
  const done = (db, size = 1.3, damp = 3500) => { const echo = room(wet, size, damp); return level(dry.map((d, c) => d.map((x, i) => x + echo[c][i])), db); };
  return { beat, beats, rnd, put, tune, done };
}

/** The chords of each piece, a bar each. What lies over it when dogs are near goes by them too. */
const half = 'G^ G^ A/G A/G Em Em D D  G^ G^ A/G A/G Bm Bm D D', run = 'Dm Dm Bb Bb Gm Gm A7 A7';
const SONG = Object.fromEntries(Object.entries({
  valley: 'D A/C# Bm G D F#m G A  D A/C# Bm G Em G D A  Bm G D A Bm G Em A  D A/C# Bm G Em G D D',
  woods: 'Em9 Em9 Am9 Em9 Cmaj Am9 Em9 Em9  Em9 D6 Cmaj Em9 Am9 D6 Em9 Em9  Cmaj G Am9 Em9 Cmaj D6 Em9 Em9',
  night: 'Bm G D A Bm G Em F#m  G A Bm D G A Bm Bm  Em G Bm F#m',
  snow: `${half}  Em Em Bm Bm C C D D  ${half}`,
  sneak: 'Cm Cm Ab G7 Cm Cm Fm G7  Cm Ab Fm G7 Cm Ab G7 Cm  Fm Fm Cm Cm Ab Ab G7 G7  Cm Cm Ab G7 Cm Fm G7 Cm',
  hunt: `${run} Dm Dm F F Bb Gm A7 A7 ${run} Bb F Gm Dm Bb F A7 A7 ${run}`,
}).map(([name, chords]) => [name, chords.split(/\s+/)]));

/** Daylight: a picked guitar, and a flute that comes and goes. */
function valley() {
  const p = piece(80, 4, 32, 1), chords = SONG.valley;
  chords.forEach((name, bar) => {
    const c = chord(name), at = bar * 4, up = [0, 2, 1, 3, 2, 1, 3, 2];
    up.forEach((n, i) => p.put(pluck(c[n], 2.6, p.rnd, 0.62), at + i / 2, i ? 0.42 : 0.6, -0.25, 0.25));
    for (const f of c.slice(1)) p.put(pad(f, 4.4 * p.beat, 0.7), at, 0.13, 0.2, 0.5);
    p.put(bass(c[0] / (c[0] > 125 ? 2 : 1), 3 * p.beat), at, 0.32, 0, 0.05);
  });
  const sing = (from, notes) => p.tune(from, notes, (f, d, at) => p.put(flute(f, d, p.rnd), at, 0.3, 0.25, 0.6, 0.02));
  sing(32, 'F#5:1.5 E5:.5 D5:1 A4:1  C#5:1.5 D5:.5 E5:2  D5:1.5 C#5:.5 B4:1 F#4:1  B4:3 -:1  E5:1.5 D5:.5 B4:2  D5:1 B4:1 G4:2  A4:4  -:4');
  sing(96, 'F#5:1.5 E5:.5 D5:1 A4:1  C#5:1.5 D5:.5 E5:2  F#5:1 A5:1 F#5:1 D5:1  E5:1 D5:1 B4:2  B4:1.5 D5:.5 E5:2  D5:1 B4:1 A4:2  D5:4  -:4');
  const pick = (from, notes) => p.tune(from, notes, (f, d, at) => p.put(pluck(f, 2.4, p.rnd, 0.35, 1.4), at, 0.5, 0.4, 0.5));
  pick(64, 'D5:1 F#5:1 B5:2  A5:.5 B5:.5 A5:1 D5:2  F#5:1 E5:1 D5:1 A4:1  C#5:1 E5:3  D5:1 F#5:1 B5:2  A5:1 G5:1 D5:2  G5:1 F#5:1 E5:1 B4:1  C#5:1 E5:1 A5:2');
  return p.done(-20);
}
/** Under old trees: a low bed, a thumb piano, and something far off. */
function woods() {
  const p = piece(66, 4, 24, 2), chords = SONG.woods;
  chords.forEach((name, bar) => { for (const f of chord(name)) p.put(pad(f, 5 * p.beat, 0.9), bar * 4, 0.24, bar % 2 ? 0.3 : -0.3, 0.5); if (bar % 2 === 0) p.put(drum(48, 1.4, p.rnd, 0.08), bar * 4, 0.42, 0, 0.6); });
  const walk = (from, notes) => p.tune(from, notes, (f, d, at) => p.put(kalimba(f, 1.8), at, 0.5, Math.sin(at) * 0.5, 0.7));
  const first = 'E4:.5 B4:.5 G4:1 F#4:.5 E4:1.5  -:2 D4:.5 E4:1.5  A4:.5 E5:.5 B4:1 G4:2  -:4', second = 'G4:.5 B4:.5 E5:1 D5:.5 B4:1.5  -:1 A4:.5 G4:.5 E4:2  F#4:.5 G4:.5 B4:1 F#4:2  -:4';
  walk(0, first), walk(16, second), walk(48, second), walk(64, first), walk(80, 'E5:1 D5:.5 B4:.5 G4:2  A4:1 F#4:1 D4:2  E4:4  -:4');
  p.tune(32, 'B4:3 A4:1  F#4:4  G4:2 E4:2  B3:4  -:32  E5:3 D5:1  B4:4', (f, d, at) => p.put(flute(f, d, p.rnd), at, 0.2, -0.4, 1.2, 0.03));
  return p.done(-21, 1.7, 2600);
}
// What lies over `woods` when it matters: the same beat, and a length that comes round with it, so they can start at any moment.
/** Dogs are near and don't know yet: a heart, a low string that trembles. On E and B, which fit under every chord there. */
function woodsTense() {
  const p = piece(66, 4, 8, 12);
  for (let bar = 0; bar < 8; bar++) {
    const at = bar * 4;
    for (const b of [0, 2]) p.put(drum(46, 0.5, p.rnd, 0.06), at + b, 0.8, 0, 0.3, 0.004), p.put(drum(42, 0.45, p.rnd, 0.04), at + b + 0.4, 0.5, 0, 0.3, 0.004);
    for (let i = 0; i < 32; i++) p.put(pluck(hz(bar % 4 === 3 ? 'B2' : 'E3'), 0.35, p.rnd, 0.85, 0.3), at + i / 8, 0.16 + 0.12 * Math.sin((Math.PI * i) / 32), i % 2 ? 0.45 : -0.45, 0.4, 0.006);
    p.put(pad(hz('E2'), 5 * p.beat, 0.6), at, 0.3, 0, 0.4);
    if (bar % 2) p.put(pad(hz(bar % 4 === 3 ? 'B4' : 'E5'), 4 * p.beat, 1.2), at, 0.1, 0.4, 1.2);
    for (const b of [1, 3]) p.put(tick(4200, 0.05, p.rnd), at + b, 0.1, -0.5, 0.5);
  }
  return p.done(-26, 1.5, 2600);
}
/** The fight: drums and strings at twice the pace, along the chords of `woods`. */
function woodsFight() {
  const p = piece(66, 4, 24, 13), chords = SONG.woods;
  chords.forEach((name, bar) => {
    const c = chord(name), at = bar * 4, low = c[0] * (c[0] < 45 ? 2 : 1) / (c[0] > 125 ? 2 : 1);
    for (let i = 0; i < 16; i++) p.put(pluck(c[[0, 1, 2, 1, 3, 1, 2, 1][i % 8]], 0.5, p.rnd, 0.35, 0.3), at + i / 4, i % 4 ? 0.42 : 0.7, i % 2 ? 0.35 : -0.35, 0.2, 0.004);
    for (const b of [0, 0.75, 1.25, 2, 2.75]) p.put(drum(56, 0.45, p.rnd, 0.35), at + b, b % 2 ? 0.6 : 0.95, 0, 0.18, 0.003);
    for (const b of [0.5, 1.5, 2.5, 3.5]) p.put(drum(140, 0.22, p.rnd, 1.2), at + b, 0.36, 0.1, 0.35, 0.003);
    for (let i = 0; i < 16; i++) p.put(tick(7600, 0.035, p.rnd), at + i / 4, i % 2 ? 0.2 : 0.1, 0.35, 0.1, 0.003);
    for (const b of [0, 1.25, 2]) p.put(bass(low, 0.7 * p.beat), at + b, 0.5, 0, 0.03);
    if (bar % 4 === 3) for (let i = 0; i < 6; i++) p.put(drum(115 - i * 9, 0.28, p.rnd, 0.5), at + 3.25 + i / 8, 0.35 + i * 0.08, ((i % 3) - 1) * 0.5, 0.3, 0.003);
    for (const f of c.slice(1)) p.put(pad(f * 2, 4.3 * p.beat, 0.4), at, 0.12, 0, 0.4);
  });
  return p.done(-22, 0.9, 4000);
}
/** Lamps in the dark: a music box over a slow bed. */
function night() {
  const p = piece(58, 4, 20, 3), chords = SONG.night;
  chords.forEach((name, bar) => { const c = chord(name); for (const f of c) p.put(pad(f, 5 * p.beat, 0.8), bar * 4, 0.26, 0, 0.5); p.put(bass(c[0] / 2 < 40 ? c[0] : c[0] / 2, 3.6 * p.beat), bar * 4, 0.26, 0, 0.1); });
  const box = (from, notes, loud = 0.36) => p.tune(from, notes, (f, d, at) => p.put(bell(f, 2.6, 0.22), at, loud, Math.sin(at * 1.7) * 0.4, 0.8));
  const theme = 'F#5:1 D5:.5 E5:.5 F#5:1 B5:1  A5:1.5 G5:.5 D5:2  F#5:1 E5:.5 D5:.5 A4:2  E5:3 -:1  F#5:1 D5:.5 E5:.5 F#5:1 D6:1  B5:1.5 A5:.5 G5:2  G5:1 F#5:.5 E5:.5 B4:2  C#5:3 -:1';
  box(0, theme), box(32, 'B5:.5 D6:.5 B5:1 G5:2  A5:.5 C#6:.5 A5:1 E5:2  F#5:1 D5:1 B4:2  -:4  B5:.5 D6:.5 B5:1 G5:2  A5:1 E5:1 C#5:2  D5:4  -:4'), box(64, 'G5:1 E5:1 B4:2  -:2 D5:1 B4:1  F#5:4  -:4', 0.28);
  return p.done(-22, 1.8, 3200);
}
/** Cold and bright: bells in three. */
function snow() {
  const p = piece(92, 3, 40, 4), chords = SONG.snow;
  chords.forEach((name, bar) => {
    const c = chord(name), at = bar * 3;
    [3, 2, 1, 2, 3, 2].forEach((n, i) => p.put(bell(c[n] * 2, 1.5, 0.12), at + i / 2, i ? 0.15 : 0.24, i % 2 ? 0.5 : -0.5, 0.7));
    if (bar % 2 === 0) { for (const f of c) p.put(pad(f, 6.8 * p.beat, 0.6), at, 0.16, 0, 0.5); p.put(bass(c[0], 4 * p.beat), at, 0.2, 0, 0.1); }
    if (bar >= 16) p.put(tick(7000, 0.09, p.rnd), at + 1, 0.12, 0.3, 0.5), p.put(tick(7000, 0.09, p.rnd), at + 2, 0.09, 0.3, 0.5);
  });
  const ring1 = (from, notes) => p.tune(from, notes, (f, d, at) => p.put(bell(f, 2.8, 0.35), at, 0.36, 0.1, 0.8));
  ring1(12, 'D6:2 B5:1  G5:3  F#5:2 A5:1  D5:3'), ring1(24, 'B5:2 D6:1  F#6:3  E6:2 C#6:1  A5:3  D6:2 B5:1  F#5:3  A5:3  -:3');
  p.tune(48, 'E5:2 G5:1  B5:3  A5:2 F#5:1  D5:3  E5:2 G5:1  C6:3  B5:2 A5:1  F#5:3', (f, d, at) => p.put(flute(f, d, p.rnd), at, 0.26, 0.2, 0.8, 0.02));
  ring1(72, 'B5:2 D6:1  F#6:3  E6:2 C#6:1  A5:3  G5:2 B5:1  E6:3  D6:3  -:3  B5:2 D6:1  F#6:3  E6:2 A6:1  E6:3  D6:2 B5:1  F#5:3  A5:3  -:3');
  return p.done(-22, 1.6, 5000);
}
/** Past the dogs: short strings on tiptoe. */
function sneak() {
  const p = piece(104, 4, 32, 5), chords = SONG.sneak;
  const short = (f, at, loud, pan) => p.put(pluck(f, 0.5, p.rnd, 0.75, 0.22), at, loud, pan, 0.35);
  chords.forEach((name, bar) => {
    const c = chord(name), at = bar * 4;
    short(c[0] / (c[0] > 90 ? 2 : 1), at, 1, -0.1), short(c[1] / 2, at + 2, 0.8, -0.1), short(c[0] / (c[0] > 90 ? 2 : 1), at + 3.5, 0.6, -0.1);
    for (const b of [1, 3]) for (const f of c.slice(1)) short(f, at + b, 0.3, 0.35);
    if (bar >= 8) for (let i = 0; i < 8; i++) p.put(tick(i % 4 === 2 ? 2600 : 5200, 0.05, p.rnd), at + i / 2, i % 4 === 2 ? 0.4 : 0.13, -0.4, 0.3);
    if (bar >= 16 && bar < 24) for (const f of c.slice(1)) p.put(pad(f, 4.4 * p.beat, 0.9), at, 0.14, 0, 0.5);
  });
  const play = (from, notes, on = (f, d) => pluck(f, 0.9, p.rnd, 0.4, 0.5), loud = 0.62) => p.tune(from, notes, (f, d, at) => p.put(on(f, d), at, loud, 0.15, 0.5));
  const theme = 'C5:.5 Eb5:.5 D5:.5 C5:.5 G4:1 -:1  -:1 G4:.5 Ab4:.5 G4:1 -:1  C5:.5 Eb5:.5 Ab5:1 G5:.5 Eb5:.5 C5:1  B4:1 D5:1 G4:1 -:1';
  play(16, theme), play(32, theme), play(48, 'C5:.5 D5:.5 Eb5:1 C5:1 -:1  Ab4:.5 C5:.5 Eb5:1 Ab5:1 -:1  G5:.5 F5:.5 D5:.5 B4:.5 G4:1 -:1  C5:1 -:3');
  play(64, 'F5:3 Eb5:1  C5:4  Eb5:3 D5:1  G4:4  Ab4:2 C5:2  Eb5:4  D5:2 B4:2  G4:4', (f, d) => flute(f, d, p.rnd), 0.26);
  play(96, theme), play(112, 'C5:.5 Eb5:.5 G5:1 Eb5:1 -:1  F5:.5 Eb5:.5 C5:1 Ab4:1 -:1  B4:.5 D5:.5 F5:.5 D5:.5 G5:1 -:1  C5:1 G4:1 C4:1 -:1');
  return p.done(-21, 1, 3500);
}
/** The dogs are loose: drums, and strings that don't stop. */
function hunt() {
  const p = piece(132, 4, 40, 6), chords = SONG.hunt;
  chords.forEach((name, bar) => {
    const c = chord(name), at = bar * 4, calm = bar < 4;
    for (let i = 0; i < 8; i++) p.put(pluck(c[[0, 0, 2, 0, 3, 0, 2, 1][i]] * (c[0] < 70 ? 2 : 1), 0.6, p.rnd, 0.4, 0.35), at + i / 2, i % 4 ? 0.5 : 0.75, i % 2 ? 0.3 : -0.3, 0.2, 0.004);
    p.put(bass(c[0] * (c[0] < 45 ? 2 : 1) / (c[0] > 90 ? 2 : 1), 1.4 * p.beat), at, 0.5, 0, 0.03), p.put(bass(c[0] * (c[0] < 45 ? 2 : 1) / (c[0] > 90 ? 2 : 1), 0.9 * p.beat), at + 2.5, 0.42, 0, 0.03);
    for (const b of calm ? [0] : [0, 1.5, 2.5]) p.put(drum(58, 0.5, p.rnd, 0.35), at + b, b ? 0.65 : 0.95, 0, 0.18, 0.003);
    if (!calm) { for (const b of [1, 3]) p.put(drum(150, 0.22, p.rnd, 1.3), at + b, 0.42, 0.1, 0.35, 0.003); for (let i = 0; i < 8; i++) p.put(tick(8000, 0.04, p.rnd), at + i / 2, i % 2 ? 0.26 : 0.12, 0.35, 0.1, 0.003); }
    if (bar % 8 === 7) for (let i = 0; i < 6; i++) p.put(drum(110 - i * 8, 0.3, p.rnd, 0.5), at + 2.5 + i / 4, 0.4 + i * 0.07, (i % 3 - 1) * 0.5, 0.3, 0.003);
    if (bar >= 8) for (const f of c.slice(1)) p.put(pad(f * 2, 4.2 * p.beat, 0.4), at, 0.13, 0, 0.4);
  });
  const lead = (from, notes) => p.tune(from, notes, (f, d, at) => { p.put(pluck(f, 1.4, p.rnd, 0.1, 0.8), at, 0.55, 0.2, 0.4, 0.004), p.put(pad(f, d + 0.25, 0.1), at, 0.3, -0.2, 0.4, 0.004); });
  lead(32, 'D5:1.5 E5:.5 F5:1 A5:1  G5:.5 F5:.5 E5:1 D5:2  C5:1.5 D5:.5 F5:1 A5:1  G5:3 -:1  F5:1.5 E5:.5 D5:1 Bb4:1  D5:1 Bb4:1 G4:2  A4:1 C#5:1 E5:1 G5:1  A5:3 -:1');
  lead(96, 'F5:2 D5:2  C5:2 A4:2  Bb4:1 D5:1 G5:2  F5:1 E5:1 D5:2  F5:2 Bb5:2  A5:2 F5:2  E5:1 G5:1 A5:1 C#6:1  A5:3 -:1');
  return p.done(-23, 0.9, 4000);
}

export const MUSIC = { valley, woods, night, snow, sneak, hunt };
/** Five notes that can lie in any piece: src/audio/theme.ts says where, and brings them to its key. In E minor here. */
function theme() {
  const p = piece(60, 1, 8, 14), notes = 'E5:1 G5:.5 F#5:1.5 B4:3';
  p.tune(0.1, notes, (f, d, at) => { p.put(flute(f, d + 0.1, p.rnd), at, 0.4, 0.2, 1, 0.01), p.put(bell(f * 2, 2, 0.1), at, 0.12, -0.2, 1.2, 0.01); });
  return p.done(-22, 1.8, 3000);
}
/** The other pieces: how they go, the two notes that lie under every chord (the home of the piece and its fifth), and what plays in the fight. */
const OVER = {
  valley: { tempo: 80, beats: 4, home: 'D3', fifth: 'A2', voice: (f, rnd) => pluck(f, 0.5, rnd, 0.35, 0.3), quick: 4, skin: 1 },
  night: { tempo: 58, beats: 4, home: 'B2', fifth: 'F#2', voice: (f, rnd) => pluck(f, 0.6, rnd, 0.45, 0.4), quick: 4, skin: 1.2 },
  snow: { tempo: 92, beats: 3, home: 'D3', fifth: 'A2', voice: (f, rnd) => pluck(f, 0.45, rnd, 0.3, 0.3), quick: 4, skin: 0.8, shine: true },
  sneak: { tempo: 104, beats: 4, home: 'C3', fifth: 'G2', voice: (f, rnd) => pluck(f, 0.35, rnd, 0.6, 0.2), quick: 2, skin: 1 },
  hunt: { tempo: 132, beats: 4, home: 'D3', fifth: 'A2', voice: (f, rnd) => pluck(f, 0.4, rnd, 0.3, 0.3), quick: 2, skin: 1.4 },
};
/** A heart and a low string that trembles, as for `woods`. */
function tense(name) {
  const { tempo, beats, home, fifth } = OVER[name], bars = SONG[name].length % 8 ? 4 : 8, p = piece(tempo, beats, bars, 20), shakes = tempo > 100 ? 4 : 8, slow = tempo > 100 ? 2 : 1;
  for (let bar = 0; bar < bars; bar++) {
    const at = bar * beats, note = hz(bar % 4 === 3 ? fifth : home);
    for (let b = 0; b < beats; b += beats === 3 ? 3 : 2 * slow) p.put(drum(46, 0.5, p.rnd, 0.06), at + b, 0.8, 0, 0.3, 0.004), p.put(drum(42, 0.45, p.rnd, 0.04), at + b + 0.4 * slow, 0.5, 0, 0.3, 0.004);
    for (let i = 0; i < beats * shakes; i++) p.put(pluck(note, 0.35, p.rnd, 0.85, 0.3), at + i / shakes, 0.16 + 0.12 * Math.sin((Math.PI * i) / (beats * shakes)), i % 2 ? 0.45 : -0.45, 0.4, 0.006);
    p.put(pad(note / (note > 90 ? 2 : 1), (beats + 1) * p.beat, 0.6), at, 0.3, 0, 0.4);
    if (bar % 2) p.put(pad(note * 4, beats * p.beat, 1.2), at, 0.08, 0.4, 1.2);
  }
  return p.done(-26, 1.5, 2600);
}
/** Drums and strings along the chords of the piece. */
function fight(name) {
  const { tempo, beats, voice, quick, skin, shine } = OVER[name], chords = SONG[name], p = piece(tempo, beats, chords.length, 30), three = beats === 3, n = beats * quick;
  chords.forEach((chordName, bar) => {
    const c = chord(chordName), at = bar * beats, low = c[0] * (c[0] < 45 ? 2 : 1) / (c[0] > 90 ? 2 : 1), up = c[0] < 80 ? 2 : 1;
    for (let i = 0; i < n; i++) p.put(voice(c[[0, 1, 2, 1, 3, 1, 2, 1][i % (three ? 6 : 8)]] * up, p.rnd), at + i / quick, i % quick ? 0.42 : 0.7, i % 2 ? 0.35 : -0.35, 0.2, 0.004);
    for (const b of three ? [0, 0.75, 1.5, 2] : quick === 2 ? [0, 1.5, 2, 3.5] : [0, 0.75, 1.25, 2, 2.75]) p.put(drum(56, 0.45, p.rnd, 0.35), at + b, b % 1 ? 0.6 : 0.95, 0, 0.18, 0.003);
    for (const b of three ? [1, 2.5] : quick === 2 ? [1, 3] : [0.5, 1.5, 2.5, 3.5]) p.put(drum(140, 0.22, p.rnd, skin), at + b, 0.36, 0.1, 0.35, 0.003);
    for (let i = 0; i < n; i++) p.put(tick(shine ? 9000 : 7600, 0.035, p.rnd), at + i / quick, i % 2 ? 0.2 : 0.1, 0.35, 0.1, 0.003);
    if (shine) p.put(bell(c[3] * 2, 0.8, 0.4), at, 0.16, 0.4, 0.5);
    for (const b of three ? [0, 1.5] : [0, 1.5, 2.5]) p.put(bass(low, 0.8 * p.beat), at + b, 0.5, 0, 0.03);
    if (bar % 4 === 3) for (let i = 0; i < 6; i++) p.put(drum(115 - i * 9, 0.28, p.rnd, 0.5), at + beats - 0.75 + i / 8, 0.35 + i * 0.08, ((i % 3) - 1) * 0.5, 0.3, 0.003);
    for (const f of c.slice(1)) p.put(pad(f * (f < 200 ? 2 : 1), (beats + 0.3) * p.beat, 0.4), at, 0.12, 0, 0.4);
  });
  return p.done(-22, 0.9, 4000);
}
/** `<piece>-tense` and `<piece>-fight`: faded in over a piece while the game is so (src/audio/mood.ts). */
export const LAYERS = { 'woods-tense': woodsTense, 'woods-fight': woodsFight, ...Object.fromEntries(Object.keys(OVER).flatMap((k) => [[`${k}-tense`, () => tense(k)], [`${k}-fight`, () => fight(k)]])), theme };
