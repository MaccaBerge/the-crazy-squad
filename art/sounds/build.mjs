// `npm run sounds`: makes the music, the nature sounds and the effects in src/audio/sounds/. Needs ffmpeg. Name some to make
// only those: `npm run sounds -- river hunt`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RATE } from './dsp.mjs';
import { EFFECTS } from './effects.mjs';
import { LAYERS, MUSIC } from './music.mjs';
import { NATURE } from './nature.mjs';

const out = fileURLToPath(new URL('../../src/audio/sounds/', import.meta.url)), only = process.argv.slice(2);

function save(file, channels, quality) {
  const n = channels[0].length, pcm = new Float32Array(n * channels.length);
  channels.forEach((c, k) => { for (let i = 0; i < n; i++) pcm[i * channels.length + k] = c[i]; });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', RATE, '-ac', channels.length, '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', quality, file], { input: Buffer.from(pcm.buffer) });
  console.log(`${file.slice(out.length)}  ${(n / RATE).toFixed(1)} s  ${Math.round(statSync(file).size / 1024)} KB`);
}
mkdirSync(out + 'effects', { recursive: true });
for (const [name, make] of Object.entries(EFFECTS)) if (!only.length || only.includes(name)) make().forEach((take, i) => save(`${out}effects/${name}-${i + 1}.ogg`, [take], 3));
for (const [folder, made, quality] of [['nature', NATURE, 2], ['music', MUSIC, 2], ['layers', LAYERS, 2]]) {
  mkdirSync(out + folder, { recursive: true });
  for (const [name, make] of Object.entries(made)) if (!only.length || only.includes(name)) save(`${out}${folder}/${name}.ogg`, make(), quality);
}
