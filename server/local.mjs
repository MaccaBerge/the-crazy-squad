// The service on this computer, for tests and for trying the editor: npm run service. Any GitHub token counts as the admin's here,
// so it listens to this computer only.

import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { joinPage } from './joinPage.ts';
import { Project } from './project.ts';

export function database(file = ':memory:') {
  const db = new DatabaseSync(file);
  let deep = false;
  return {
    run: (sql, ...values) => db.prepare(sql).all(...values),
    together(work) {
      if (deep) return work();
      db.exec('BEGIN'), (deep = true);
      try { const v = work(); db.exec('COMMIT'); return v; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { deep = false; }
    },
  };
}

export const ADMIN = 1, APP = 2;
/** A GitHub where `admin-token…` is the admin, and any other token someone else. */
export const pretendGitHub = async (url, { headers }) => Response.json(String(url).includes('installations') ? { installations: [{ app_id: APP }] } : { id: headers.Authorization.startsWith('Bearer admin-token') ? ADMIN : 99, name: 'Marcus', login: 'marcus' });
export const localProject = (more = {}) => new Project(database(more.file), { adminId: ADMIN, githubApp: APP, fetch: pretendGitHub, ...more });

if (process.argv[1] === import.meta.filename) {
  const project = localProject({ file: process.env.PROJECT_FILE }), port = Number(process.env.PORT ?? 5190);
  createServer(async (req, res) => {
    const parts = [];
    for await (const p of req) parts.push(p);
    const url = `http://localhost:${port}${req.url}`, ask = new Request(url, { method: req.method, headers: req.headers.authorization ? { Authorization: req.headers.authorization } : {}, ...(parts.length ? { body: Buffer.concat(parts) } : {}) });
    const answer = req.method === 'GET' && new URL(url).pathname === '/join' ? await joinPage() : await project.handle(ask);
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
  }).listen(port, '127.0.0.1', () => console.log(`The shared project is at http://localhost:${port}`));
}
