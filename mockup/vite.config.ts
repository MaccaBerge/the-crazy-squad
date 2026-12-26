// Builds the mockup of the new eraser and level size out of the editor's own drawing code. `npx vite build --config mockup/vite.config.ts`
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';
const root = resolve(__dirname, '..'), pub = resolve(root, 'public');
const walk = (d: string): string[] => readdirSync(join(pub, d)).flatMap((f) => (statSync(join(pub, d, f)).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
export default defineConfig({
  root: __dirname, base: './', publicDir: false,
  build: { outDir: resolve(__dirname, 'dist'), emptyOutDir: true, assetsInlineLimit: 1e8, modulePreload: false, chunkSizeWarningLimit: 9999 },
  plugins: [{
    // Pictures travel inside the page: a published page may not read back a picture it loaded from a file.
    name: 'inline-art', enforce: 'pre',
    resolveId: (id) => (id === 'virtual:files' ? '\0files' : undefined),
    load(id) {
      if (id !== '\0files') return;
      const files = [...walk('assets/iso'), ...walk('assets/dogs'), 'assets/sprites/marcus.png'].filter((f) => f.endsWith('.png'));
      return `export const FILES=${JSON.stringify(Object.fromEntries(files.map((f) => [f, `data:image/png;base64,${readFileSync(join(pub, f)).toString('base64')}`])))};export const ANIMS=${readFileSync(join(pub, 'assets/sprites/marcus.anims.json'), 'utf8')};`;
    },
    transform(code, id) {
      if (!id.endsWith('src/editor/art.ts')) return;
      return `import{FILES,ANIMS}from'virtual:files';` + code.replace('loadFrom(import.meta.env.BASE_URL + path)', 'loadFrom((FILES as Record<string,string>)[path])').replace(/fetch\(`[^`]*marcus\.anims\.json`\)\.then\(\(r\) => r\.json\(\) as Promise<AnimsFile>\)/, 'Promise.resolve(ANIMS as unknown as AnimsFile)');
    },
  }],
});
