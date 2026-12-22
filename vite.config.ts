import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Dev server only: lets the level editor (editor.html) save a finished level into public/assets/levels. */
function saveLevels(): Plugin {
  return {
    name: 'save-levels',
    apply: 'serve',
    configureServer(server) {
      const folder = resolve(server.config.publicDir, 'assets/levels');
      server.middlewares.use('/__levels', (req, res) => {
        const answer = (status: number, text = '') => { res.statusCode = status; res.end(text); };
        const name = (req.url ?? '').replace(/^\//, ''), { origin, host } = req.headers;
        if (req.method !== 'PUT') return answer(405);
        if (!origin || new URL(origin).host !== host) return answer(403, 'Only the editor on this server can save levels.');
        if (!/^[a-z0-9][a-z0-9-]*\.json$/.test(name)) return answer(400, 'That level name can\'t be used as a file name.');
        let body = '';
        req.setEncoding('utf8').on('data', (part) => { body += part; if (body.length > 1e6) req.destroy(); });
        req.on('end', async () => {
          try {
            JSON.parse(body);
            await mkdir(folder, { recursive: true });
            await writeFile(resolve(folder, name), body);
            answer(204);
          } catch (e) {
            answer(500, (e as Error).message);
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [saveLevels()],
  build: { rollupOptions: { input: { game: resolve(import.meta.dirname, 'index.html'), editor: resolve(import.meta.dirname, 'editor.html') } } },
});
