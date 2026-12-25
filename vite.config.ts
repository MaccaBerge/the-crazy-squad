import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { release } from './scripts/notes.mjs';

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
        req.setEncoding('utf8').on('data', (part) => { body += part; if (body.length > 12e6) req.destroy(); });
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

/**
 * The game imports every level file (src/levels.ts), so writing one would reload each open page, the editor that wrote it
 * too. This drops only the stale copy: the next page load gets the new level.
 */
function quietLevels(): Plugin {
  return {
    name: 'quiet-levels',
    enforce: 'post',
    hotUpdate({ file, modules }) {
      if (!/\/public\/assets\/(levels|library)\/.+\.json$/.test(file)) return;
      for (const m of modules) for (const stale of [m, ...m.importers]) this.environment.moduleGraph.invalidateModule(stale);
      return [];
    },
  };
}

/** Dev server only: the version and the release notes, which desktop/pack.mjs puts beside a build. */
function releaseNotes(): Plugin {
  return {
    name: 'release-notes',
    apply: 'serve',
    configureServer(server) {
      for (const what of ['build', 'notes'] as const) server.middlewares.use(`/${what}.json`, (_req, res) => { try { res.setHeader('Content-Type', 'application/json'), res.end(JSON.stringify(release()[what])); } catch (e) { res.statusCode = 500, res.end((e as Error).message); } });
    },
  };
}

export default defineConfig({
  // Dev server only: the shared project from `npm run service`, for trying the editor with it.
  server: { proxy: { '/__project': { target: 'http://localhost:5190', rewrite: (path) => path.replace('/__project', '') } } },
  plugins: [saveLevels(), quietLevels(), releaseNotes()],
  build: { rollupOptions: { input: { game: resolve(import.meta.dirname, 'index.html'), editor: resolve(import.meta.dirname, 'editor.html') } } },
});
