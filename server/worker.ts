// The service on Cloudflare: one Durable Object holds the whole project, so changes are taken one at a time.

import { DurableObject } from 'cloudflare:workers';
import { joinPage } from './joinPage.ts';
import { Project } from './project.ts';

interface Env { PROJECT: { getByName(name: string): { fetch(req: Request): Promise<Response> } }; ADMIN_GITHUB_ID: string; GITHUB_APP_ID: string }

/** Cloudflare takes and gives bytes as an ArrayBuffer. */
const bytes = (row: Record<string, any>) => { for (const k in row) if (row[k] instanceof ArrayBuffer) row[k] = new Uint8Array(row[k]); return row; };

export class SharedProject extends DurableObject<Env> {
  private readonly project: Project;
  constructor(ctx: DurableObject['ctx'], env: Env) {
    super(ctx, env);
    const { sql } = ctx.storage;
    this.project = new Project({ run: (q, ...v) => sql.exec(q, ...v.map((x) => (x instanceof Uint8Array ? x.slice().buffer : x))).toArray().map(bytes), together: (work) => ctx.storage.transactionSync(work) }, { adminId: Number(env.ADMIN_GITHUB_ID), githubApp: Number(env.GITHUB_APP_ID) });
  }
  fetch(req: Request) { return this.project.handle(req); }
}

export default {
  fetch(req: Request, env: Env) {
    const { pathname } = new URL(req.url);
    return req.method === 'GET' && pathname === '/join' ? joinPage() : env.PROJECT.getByName('crazy-squad').fetch(req);
  },
};
