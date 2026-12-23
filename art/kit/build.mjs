// Packs the checker into one file that runs anywhere there is Node, and puts the palette beside it: npm run kit
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '../..'), out = resolve(root, 'public/art-kit');
/** The checker as text. */
export async function packed() {
  const r = await build({
    root, configFile: false, publicDir: false, logLevel: 'silent',
    build: { ssr: resolve(root, 'art/kit/check-art.mjs'), write: false, minify: false, target: 'node20', rollupOptions: { output: { format: 'es', banner: '// Made by "npm run kit" in the game\'s code. Change it there, not here.' } } },
  });
  return (Array.isArray(r) ? r[0] : r).output[0].code;
}
export async function paletteText() {
  const squad = JSON.parse(await readFile(resolve(root, 'src/world/painterly/squad-64.json'), 'utf8'));
  return Object.values(squad).flat().map((c) => c.slice(1).toUpperCase()).join('\n') + '\n';
}
if (process.argv[1] === import.meta.filename) {
  await writeFile(resolve(out, 'check-art.mjs'), await packed());
  await writeFile(resolve(out, 'squad-64.hex'), await paletteText());
}
